// @vitest-environment jsdom
// The Party Stash's way back says where it goes (FX3-4, #814; fx3-8; mockup december/77, frame 77-F1). Invented names
// only (hard rule 2). Purposes:
//   On a tablet the Party Stash's way back is the worded back link "‹ Wren of the Lantern Wardens’ pack" (the Pack
//   tab's own back-link part, not a bare arrow), its spoken name is whole ("Back to … pack"), and a tap returns to the
//   pack, where the arrow went.
//   On a phone the same worded link stands at the top left in ≡'s place, and a tap returns to the pack.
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
const PACK = 'Wren of the Lantern Wardens’ pack';

let world: FakeWorld;
let campaign = '';
let gm = '';
let sam = '';
let wren = '';

/** A window this many pixels wide: matchMedia answers min-width and max-width queries for it. */
function windowOf(width: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  window.matchMedia = ((query: string) => {
    const min = /min-width:\s*(\d+)px/.exec(query);
    const max = /max-width:\s*(\d+)px/.exec(query);
    const matches = (!min || width >= Number(min[1])) && (!max || width <= Number(max[1])) && Boolean(min || max);
    return { matches, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false };
  }) as typeof window.matchMedia;
}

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
  // Back to the pretend browser without matchMedia (narrow, not a phone).
  delete (window as { matchMedia?: unknown }).matchMedia;
});

/** Sam opens Wren's Pack, then the Party Stash's own screen from its row. */
async function openStash() {
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, /^Pack/);
  await screen.findByRole('region', { name: PACK });
  await user.click(await screen.findByRole('button', { name: /^Party Stash/ }));
  await screen.findByRole('region', { name: 'Party Stash' });
  return user;
}

describe('the Party Stash’s way back (FX3-4, fx3-8, 77-F1)', () => {
  it('on a tablet reads “‹ <name>’s pack”, is spoken whole, and goes back to the pack', async () => {
    const user = await openStash();
    const back = screen.getByRole('button', { name: `Back to ${PACK}` });
    expect(back.textContent).toBe(`‹ ${PACK}`);
    expect(back.className).toContain('top-row__back');
    await user.click(back);
    expect(await screen.findByRole('region', { name: PACK })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Party Stash' })).toBeNull();
  });

  it('on a phone stands in ≡’s place, worded the same, and goes back to the pack', async () => {
    windowOf(375);
    const user = await openStash();
    const back = screen.getByRole('button', { name: `Back to ${PACK}` });
    expect(back.textContent).toBe(`‹ ${PACK}`);
    expect(back.closest('.top-row__lead')!.querySelector('.drawer-start, [aria-haspopup]')).toBeNull();
    await user.click(back);
    expect(await screen.findByRole('region', { name: PACK })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Party Stash' })).toBeNull();
  });

  // The new page (#1887): the stash is a pop-up with its own ✕, and the page under it keeps the GM's way back.
  it('the GM’s Party Stash keeps “‹ Players” in the same back-link part', async () => {
    window.history.replaceState(null, '', '/?new=pack');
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
