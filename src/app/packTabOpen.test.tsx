// @vitest-environment jsdom
// The Pack tab's open (#815, FX3-1; docs/specs/fixes-loop-3.md). The fault: a player's Pack tab sat on "Opening…" for
// over ten seconds. Invented names only (hard rule 2). What it checks, in plain words:
//   1. The Pack tab asks for the setting rules and the campaign's settings at the tap, beside its own store read, not
//      after that read has answered: the tab waits for one round of reads, not two.
//   2. Coming back to the window (focus) with no rule changed keeps the setting rules the device holds, so the next
//      Pack open downloads no library and waits for no rebuild of the rules.
//   3. A rule changed while the window was away (the campaign's settings) is still read on coming back.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let campaign = '';

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { settings: { encumbrance: { mode: 'coin' } } });
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  world.tables.library_entries.push({
    id: 'entry-fen-rules',
    pack_id: 'pack-fen',
    kind: 'rulesSet',
    pack_entry_id: 'fen-rules',
    name: 'Fen rules',
    data: { id: 'fen-rules', name: 'Fen rules', encumbrance: { mode: 'coin', coin: { maxLoadCoin: 1200, tiers: [{ label: 'Light', max: 400, movement: '125' }], overMax: 'Stuck in the mud' } } },
  });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, priority: 1 });
  // Twenty-five things in Wren's pack, as the fault's pack held.
  for (let i = 0; i < 25; i++)
    world.tables.inventory_lines.push({
      id: `line-${i}`, campaign_id: campaign, actor_id: wren, location_id: null, library_entry_id: null, name: `Reed bundle ${i + 1}`, category: 'gear',
      weight_coin: 5, slots: null, stack: 1, qty: 1, container_line_id: null, equipped: false, how_got: 'found', cost: '', notes: '', item_data: {},
      source_pack_id: null, source_entry_id: null, charges_left: null, charges_hidden: false, charges_used: 0, spent_shown: false, last_roll: null,
      pinned: false, at_hand_hidden: false, approval: 'approved', per_units: 1, version: 1, created_at: '2026-10-23T10:00:00Z',
    });
  world.signInAs(sam);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** Each table read and each rpc the app sends from now on, by name (not the stand-in database's own reads inside an rpc). */
function reads() {
  const from = world.db.from.bind(world.db) as (table: string) => unknown;
  const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
  const sent: string[] = [];
  vi.spyOn(world.db, 'from').mockImplementation(((t: string) => {
    if (!(new Error().stack ?? '').includes('fakeDb.ts')) sent.push(t);
    return from(t);
  }) as never);
  vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
    if (!(new Error().stack ?? '').includes('fakeDb.ts')) sent.push(name);
    return rpc(name, args);
  }) as never);
  return sent;
}

const settle = () => act(async () => new Promise((done) => setTimeout(done, 600)));
const tabButton = (name: RegExp) => within(screen.getByRole('navigation', { name: 'Main' })).getByRole('button', { name });

/** Opens the campaign as Sam, on his Player tab, settled. */
async function openAsSam() {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  expect(await screen.findByRole('region', { name: 'Vitals' })).toBeTruthy();
  await waitFor(() => expect(screen.queryByText('Opening…')).toBeNull());
  await settle();
  return user;
}

describe("the Pack tab's open (#815)", () => {
  // Purpose 1.
  it("asks for the campaign's settings at the tap, while its own store read is still out", async () => {
    // The Pack tab's own store read gets no answer. Since the speed batch (SB-4, #882) that read is sent at the
    // campaign's open, beside the Scene's, so it is already out when the tab is tapped.
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
    const sent = reads();
    const spied = world.db.rpc as unknown as { mockImplementation: (f: unknown) => void };
    spied.mockImplementation(((name: string, args: unknown) => {
      sent.push(name);
      return name === 'pack_for_players' ? new Promise(() => undefined) : rpc(name, args);
    }) as never);
    const user = await openAsSam();
    expect(sent).toContain('pack_for_players');
    sent.length = 0;
    await user.click(tabButton(/^Pack\b/));
    await settle();
    expect(screen.getByText('Opening…')).toBeTruthy();
    // The campaign's settings (its encumbrance mode) are asked for at the tap, not after the store's answer.
    expect(sent).toContain('campaigns');
  });

  // Purpose 2.
  it('keeps the setting rules when the window comes back with nothing changed', async () => {
    const user = await openAsSam();
    const sent = reads();
    await act(async () => void window.dispatchEvent(new Event('focus')));
    await settle();
    await user.click(tabButton(/^Pack\b/));
    expect(await screen.findByRole('button', { name: /^Reed bundle 1\b/ })).toBeTruthy();
    await settle();
    // The setting rules are one read since SB-2 (#880): it is not sent again.
    expect(sent).not.toContain('campaign_rules');
    expect(sent).not.toContain('campaign_library');
    expect(sent).not.toContain('campaign_calendars');
  });

  // Purpose 3.
  it('reads the setting rules again when a rule changed while the window was away', async () => {
    await openAsSam();
    const sent = reads();
    const row = world.tables.campaigns.find((c) => c.id === campaign)!;
    Object.assign(row, { settings: { ...(row.settings as Record<string, unknown>), startingLevel: 2 } });
    await act(async () => void window.dispatchEvent(new Event('focus')));
    await settle();
    await waitFor(() => expect(sent).toContain('campaign_rules'));
  });
});
