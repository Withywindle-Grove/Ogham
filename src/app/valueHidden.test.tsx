// @vitest-environment jsdom
// An unidentified item's value stays with the GM (spec player-pack-loop, ticket #619: pp-3, pp-21, pp-29; seam 2), on
// the stand-in database through the real app. The database stores an unidentified line's copy without its value
// (…_pp1_value_off_face.sql; supabase/tests/pp1-value-off-face.test.ts tests that part); these tests check what each
// person's screen shows of it. Invented names only (hard rule 2). Purposes:
//   The holder's item sheet of an unidentified ring shows no value.
//   The GM's own item sheet shows the entry's value among the lines hidden from players ("Value: 40 herons"), and in
//     the view as the player his line says it ("…, 40 herons."; no lead-in since fxl-2).
//   With the ring's entry gone, the GM's sheet shows the value the line keeps for him alone (pp-21).
//   Once the true name is told the holder's sheet shows the value, and the GM's hidden lines no longer list it.
//   The player's sell request carries no suggested price: read with the player's copy of the setting (the face, no
//     value) there is none; the GM's copy suggests one.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand } from '../core/commands.ts';
import { tellItem } from '../modules/inventory/inventory.ts';
import type { Request } from '../modules/requests/requests.ts';
import type { ResolvedEntry } from '../modules/library/stack.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { registry } from './services.ts';
import { tradeViewOf } from './townTrade.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let gm: string;
let sam: string;
let campaign: string;
let wren: string;

const RING = { id: 'heron-ring', name: 'Ring of the Quiet Heron', category: 'ring', appearsAs: 'Tin ring', value: { herons: 40 } };

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  campaign = world.addCampaign('The Ash Barrows', gm);
  wren = world.addCharacter(campaign, 'Wren', { ownerId: sam, approval: 'approved' });
  world.addMember(campaign, sam, 'player', wren);
  world.tables.packs.push({ id: 'pack-mere', owner_user_id: gm, campaign_id: null, name: 'Heron Mere', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  world.tables.library_entries.push(
    { id: 'entry-mere-rules', pack_id: 'pack-mere', kind: 'rulesSet', pack_entry_id: 'mere-rules', name: 'Mere rules', data: { id: 'mere-rules', name: 'Mere rules', itemCategories: [{ id: 'ring', name: 'Rings', singular: 'Ring', unidentified: true }] } },
    { id: 'entry-heron-ring', pack_id: 'pack-mere', kind: 'item', pack_entry_id: 'heron-ring', name: RING.name, data: RING },
  );
  world.tables.campaign_packs.push({ id: 'link-mere', campaign_id: campaign, pack_id: 'pack-mere', pack_name: 'Heron Mere', option_choices: {}, overrides: {}, priority: 1 });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** The ring as the database stores it unidentified: its face, with no value. */
function ringLine() {
  world.tables.inventory_lines.push({
    id: 'line-ring', campaign_id: campaign, actor_id: wren, location_id: null, library_entry_id: 'entry-heron-ring', name: 'Tin ring',
    category: 'ring', weight_coin: 1, slots: null, stack: 1, qty: 1, container_line_id: null, equipped: false, how_got: 'found', cost: '', notes: '',
    item_data: { id: 'heron-ring', category: 'ring' }, source_pack_id: 'pack-mere', source_entry_id: 'heron-ring',
    charges_left: null, charges_hidden: false, charges_used: 0, spent_shown: false, last_roll: null, pinned: false, at_hand_hidden: false,
    approval: 'approved', per_units: 1, version: 1, identified: false, appears_as: 'Tin ring', noticed: '', revealed_fields: [],
    created_at: '2026-11-18T10:00:00Z',
  });
}

/** Sam opens Wren's Pack and the ring's sheet; its region. */
async function sheetAsSam(name: RegExp) {
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await user.click(within(await screen.findByRole('navigation', { name: 'Main' })).getByRole('button', { name: 'Pack' }));
  await user.click(await screen.findByRole('button', { name: name }));
  return screen.getByRole('dialog');
}

/** The GM's own Pack screen for Wren, outside the view (Players › Inventory › Whose pack), and the ring's sheet. */
async function sheetAsGm(name: RegExp) {
  world.signInAs(gm);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await user.click(within(await screen.findByRole('navigation', { name: 'Campaign sections' })).getByRole('button', { name: /^Players/ }));
  await user.click(await screen.findByRole('button', { name: 'Inventory' }));
  await user.click(within(await screen.findByRole('group', { name: 'Whose pack' })).getByRole('button', { name: 'Wren' }));
  await user.click(await screen.findByRole('button', { name: name }));
  return screen.getByRole('dialog');
}

describe('the value of an unidentified ring on its sheet (pp-3, pp-29)', () => {
  it('the holder’s sheet shows no value', async () => {
    ringLine();
    const sheet = await sheetAsSam(/^Tin ring/);
    expect(within(sheet).queryByText(/herons/)).toBeNull();
    expect(within(sheet).queryByText('Value')).toBeNull();
  });

  it('the GM’s own sheet shows the entry’s value among the lines hidden from players', async () => {
    ringLine();
    const sheet = await sheetAsGm(/^Ring of the Quiet Heron/);
    const hidden = within(within(sheet).getByRole('group', { name: 'Hidden from players' }));
    expect(hidden.getByText('Value')).toBeTruthy();
    expect(hidden.getByText('40 herons')).toBeTruthy();
  });

  it('in the view as the player, the GM’s line says the value', async () => {
    ringLine();
    world.signInAs(gm);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await user.click(within(await screen.findByRole('navigation', { name: 'Campaign sections' })).getByRole('button', { name: /^Players/ }));
    await user.click(await screen.findByRole('button', { name: 'Open Wren’s pack' }));
    await screen.findByRole('note');
    await user.click(await screen.findByRole('button', { name: /^Tin ring/ }));
    expect(await screen.findByText('Ring of the Quiet Heron, 40 herons.')).toBeTruthy();
  });

  it('with the entry gone, the GM’s sheet shows the value the line keeps for him alone (pp-21)', async () => {
    ringLine();
    world.tables.library_entries.splice(world.tables.library_entries.findIndex((e) => e.id === 'entry-heron-ring'), 1);
    world.tables.inventory_line_secrets.push({ id: 'line-ring', campaign_id: campaign, charges_total: null, spent: false, value: { herons: 25 } });
    const sheet = await sheetAsGm(/^Tin ring/);
    const hidden = within(within(sheet).getByRole('group', { name: 'Hidden from players' }));
    expect(hidden.getByText('25 herons')).toBeTruthy();
  });

  it('once the name is told the holder’s sheet shows the value, and the GM’s hidden lines no longer list it', async () => {
    ringLine();
    world.signInAs(gm);
    const told = await runCommand(registry, world.db, { id: gm, roles: { [campaign]: 'gm' } }, tellItem, {
      line: { id: 'line-ring', carrier: { campaignId: campaign, actorId: wren, locationId: null, ownerUserId: sam, archived: false }, version: 1 },
      fact: 'name',
    });
    expect(told.ok).toBe(true);
    const sheet = await sheetAsSam(/^Ring of the Quiet Heron/);
    expect(within(sheet).getByText('40 herons')).toBeTruthy();
    cleanup();
    const gmSheet = await sheetAsGm(/^Ring of the Quiet Heron/);
    expect(within(gmSheet).queryByRole('group', { name: 'Hidden from players' })).toBeNull();
  });
});

describe('the player’s sell request carries no suggested price (pp-3)', () => {
  const sell = { id: 'req-1', kind: 'sell', prompt: { serviceId: 'pelt-buyer', shop: 'The Pelt Buyer', itemId: 'heron-ring', item: 'Tin ring', qty: 1, lineId: 'line-ring' } } as unknown as Request;
  const setting = (data: Record<string, unknown>) =>
    ({
      rulesSets: [{ id: 'mere-rules', name: 'Mere rules', settlement: { salePrice: { default: 50 } }, currency: [{ key: 'herons', label: 'herons', valueInBase: 1 }] }],
      items: [{ packId: 'pack-mere', packEntryId: 'heron-ring', kind: 'item', name: 'Tin ring', data } as unknown as ResolvedEntry],
      all: [],
      packs: [],
    }) as unknown as Pick<CampaignSetting, 'rulesSets' | 'items' | 'all' | 'packs'>;

  it('read with the player’s copy (the face, no value) there is none; the GM’s copy suggests one', () => {
    expect(tradeViewOf(sell, setting({ id: 'heron-ring', category: 'ring' }))?.suggested ?? null).toBeNull();
    expect(tradeViewOf(sell, setting(RING))?.suggested).toBe('20 herons');
  });
});
