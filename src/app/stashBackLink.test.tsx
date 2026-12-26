// @vitest-environment jsdom
// The way back from the GM's Party Stash (FX3-4, #814; fx3-8; mockup december/77, frame 77-F1). Invented names only (hard
// rule 2). Purpose:
//   The GM's Party Stash (no character) keeps its way back, "‹ Players", in the same back-link part.
import { cleanup, render, screen } from '@testing-library/react';
import { openTab } from '../testing/playerTabs.ts';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const NAME = 'Wren of the Lantern Wardens';

let world: FakeWorld;
let campaign = '';
let gm = '';
let sam = '';
let wren = '';

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  localStorage.removeItem('grimoire.packOpen');
  localStorage.removeItem('grimoire.lastPlace');
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('wren@lantern.example', 'Sam');
  campaign = world.addCampaign('The Ash Barrows', gm);
  wren = world.addCharacter(campaign, NAME, { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  world.tables.inventory_lines.push({
    id: 'line-ewer',
    campaign_id: campaign,
    actor_id: null,
    location_id: `location-stash-${campaign}`,
    library_entry_id: null,
    name: 'Silver ewer',
    category: 'gear',
    weight_coin: 30,
    slots: null,
    stack: 1,
    qty: 1,
    container_line_id: null,
    equipped: false,
    how_got: 'found',
    cost: '',
    notes: '',
    item_data: {},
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
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('the Party Stash’s way back (FX3-4, fx3-8, 77-F1)', () => {
  // The stash is a pop-up with its own ✕ (#1887), and the page under it keeps the GM's way back.
  it('the GM’s Party Stash keeps “‹ Players” in the same back-link part', async () => {
    world.signInAs(gm);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: 'Inventory' }));
    const whose = await screen.findByRole('group', { name: 'Whose pack' });
    await user.click([...whose.querySelectorAll('button')].find((b) => b.textContent === 'Party Stash')!);
    await screen.findByRole('dialog', { name: 'Party Stash' });
    await user.click(screen.getByRole('button', { name: 'Close' }));
    const back = screen.getByRole('button', { name: '‹ Players' });
    expect(back.className).toContain('top-row__back');
  });
});
