// @vitest-environment jsdom
// What became of Start downtime's "read after" (RC-10 #988; review fixes B on PR 1009, nit 2) once Start downtime left
// every screen (STL5 #1143, ts-2): the full rest after an expedition is the end card's Full rest (sb-2), for the
// characters who went. Clicked through like a person would, against the stand-in database. Invented rules only.
//   Purpose, as a plain sentence:
//   The end card's Full rest gives the items' powers back to a character who went; one approved after the expedition
//   ended did not go, gets no rest from it, and no screen offers Start downtime to rest the whole party.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { departModes, startExpedition } from '../testing/depart.ts';
import { endExpeditionAt } from '../testing/endExpedition.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.removeItem('grimoire.lastPlace');
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
});

const MORNING = 6 * 3600;
const GLOW = 'Fen lamp: Glow';

/** A carried Fen lamp whose Glow comes back on a rest, on this character, its one use spent. */
function lampFor(campaign: string, actor: string) {
  world.tables.inventory_lines.push({
    id: `line-lamp-${actor}`,
    campaign_id: campaign,
    actor_id: actor,
    location_id: null,
    library_entry_id: null,
    name: 'Fen lamp',
    category: 'gear',
    weight_coin: 10,
    slots: null,
    stack: 1,
    qty: 1,
    container_line_id: null,
    equipped: false,
    how_got: 'found',
    cost: '',
    notes: '',
    item_data: { abilities: [{ name: 'Glow', uses: { count: 1, per: 'rest' } }] },
    source_pack_id: null,
    source_entry_id: null,
    charges_left: null,
    charges_hidden: false,
    charges_used: 0,
    spent_shown: false,
    last_roll: null,
    pinned: false,
    at_hand_hidden: false,
    approval: 'approved',
    per_units: 1,
    version: 1,
    created_at: '2026-10-23T10:00:00Z',
  });
  world.tables.character_play.push({ actor_id: actor, campaign_id: campaign, prepared: [], uses_spent: { [GLOW]: 1 } });
}

describe('the full rest after an expedition, now that Start downtime is gone', () => {
  it('gives the items’ powers back to who went, and offers no Start downtime for a character approved since', async () => {
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    const kit = world.addPerson('kit@lantern.example', 'Kit');
    const campaign = world.addCampaign('The Ash Barrows', gm);
    const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
    world.addMember(campaign, sam, 'player', wren);
    world.tables.packs.push({ id: 'pack-quay', owner_user_id: gm, campaign_id: null, name: 'Quay Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
    world.tables.library_entries.push({
      id: 'entry-quay-rules',
      pack_id: 'pack-quay',
      kind: 'rulesSet',
      pack_entry_id: 'quay-rules',
      name: 'Quay rules',
      data: { id: 'quay-rules', name: 'Quay rules', exploration: { modes: [{ id: 'quay', name: 'Market town', step: { value: 1, unit: 'partOfDay' }, procedure: [], checks: [] }] } },
    });
    world.tables.campaign_packs.push({ id: 'link-quay', campaign_id: campaign, pack_id: 'pack-quay', pack_name: 'Quay Rules', option_choices: {}, overrides: {}, priority: 1 });
    lampFor(campaign, wren);
    world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!.seconds = MORNING;

    world.signInAs(gm);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await screen.findByRole('heading', { name: /^(No session yet|Downtime)$/ });
    await user.click(screen.getByRole('button', { name: 'Start session' }));
    await screen.findByText('Session 1.');
    await user.click((await departModes(user)).getByRole('button', { name: 'Market town' }));
    await startExpedition(user);
    await screen.findByRole('heading', { name: 'Market town, morning' });
    await user.click(screen.getByRole('button', { name: 'Time options' }));
    await user.click(screen.getByRole('button', { name: 'End expedition' }));
    await endExpeditionAt(user);
    await screen.findByText('Expedition ended');

    // Ash joins now: approved and in play, but the scene has not read its characters since.
    const ash = world.addCharacter(campaign, 'Ash', { ownerId: kit, approval: 'approved' });
    world.addMember(campaign, kit, 'player', ash);
    lampFor(campaign, ash);

    await user.click(screen.getByRole('button', { name: 'Time options' }));
    const menu = within(document.querySelector('.more-menu__panel') as HTMLElement);
    expect(menu.queryByRole('button', { name: /Start downtime/ })).toBeNull();
    await user.keyboard('{Escape}');
    const summary = within(screen.getByRole('region', { name: 'Expedition ended' }));
    await user.click(summary.getByRole('button', { name: 'Full rest' }));
    // A night's rest asks who gets their magic back: only Wren went, so only Wren is offered.
    const night = within(await screen.findByRole('dialog', { name: "A night's rest" }));
    expect(night.queryByText('Ash')).toBeNull();
    await user.click(night.getByRole('button', { name: 'Apply rest' }));
    const spent = (actor: string) => world.tables.character_play.find((p) => p.actor_id === actor)!.uses_spent;
    await waitFor(() => expect(spent(wren)).toEqual({}));
    expect(spent(ash)).toEqual({ [GLOW]: 1 });
  });
});
