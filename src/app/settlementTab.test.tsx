// @vitest-environment jsdom
// The Settlement tab (STL5, #1143; docs/specs/town-settlement.md SM3, Testing seam 3; page 87, 87-A1, 87-B1, 87-B2).
// Invented names only (hard rule 2). What it checks, in plain words:
//   1. A player whose character is in a settlement sees Settlement in the Scene's place, never both; a player whose
//      character is not sees the Scene. The phone keeps five tabs at most.
//   2. The GM's tab follows the party: Settlement while the party is in a settlement and no expedition is open; Scene
//      while one is open. The ⋯ opens the other tab and holds the Asynchronous toggle, which acts at once with Undo.
//   3. Start downtime and End downtime are on no screen.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCampaignStores } from '../core/campaignStore.ts';
import type { Whereabouts } from '../modules/expedition/play.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { phoneTabs, playerTabs } from './navTabs.ts';
import { gmPlayTab, partySettlement, settlementOf } from './SettlementTab.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let campaign = '';
let gm = '';
let sam = '';
let wren = '';
let tam = '';
let tess = '';

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  tess = world.addPerson('tess@lantern.example', 'Tess');
  campaign = world.addCampaign('The Ash Barrows', gm);
  wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  tam = world.addCharacter(campaign, 'Tam', { ownerId: tess });
  world.addMember(campaign, sam, 'player', wren);
  world.addMember(campaign, tess, 'player', tam);
  world.tables.places.push({ id: 'place-mossford', campaign_id: campaign, name: 'Mossford', players_name: 'Mossford', settlement: { size: 'Small town' }, undone: false, version: 1 });
});
afterEach(() => {
  cleanup();
  clearCampaignStores(world.db, null);
  vi.restoreAllMocks();
});

/** Puts a character into Mossford, as End expedition at a place leaves it (STL3's row). */
function settle(actorId: string) {
  world.tables.character_settlements.push({
    id: `settled-${actorId}`, campaign_id: campaign, actor_id: actorId, place_id: 'place-mossford', spot: null, arrived_seconds: 0, expedition_id: null,
    left_by: null, undone: false, version: 1, created_by: gm, created_at: '2026-12-12T10:00:00Z', updated_at: '2026-12-12T10:00:00Z',
  });
}

const wait = () => act(async () => new Promise((done) => setTimeout(done, 300)));

async function open(person: string) {
  world.signInAs(person);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await wait();
  return user;
}

const mainTabs = () => within(screen.getByRole('navigation', { name: 'Main' }));
const gmTabs = () => within(screen.getByRole('navigation', { name: 'Campaign sections' }));

describe('which tab a player gets (ts-3)', () => {
  // Purpose: a character in a settlement gives its player the Settlement tab in the Scene's place, never both.
  it('shows Settlement, not Scene, to the player of a character in a settlement', async () => {
    settle(wren);
    const user = await open(sam);
    await waitFor(() => expect(mainTabs().getByRole('button', { name: /^Settlement\b/ })).toBeTruthy());
    expect(mainTabs().queryByRole('button', { name: /^Scene\b/ })).toBeNull();
    await user.click(mainTabs().getByRole('button', { name: /^Settlement\b/ }));
    expect(await screen.findByRole('heading', { name: 'Mossford' })).toBeTruthy();
    // A player reads no place row before it is shown (hard rule 5): no size, and never "GM".
    expect(screen.queryByText(/Small town/)).toBeNull();
  });

  // Purpose: a character not in a settlement keeps the Scene, even while another character is in one.
  it('keeps the Scene for the player of a character in no settlement', async () => {
    settle(tam);
    await open(sam);
    await waitFor(() => expect(mainTabs().getByRole('button', { name: /^Scene\b/ })).toBeTruthy());
    expect(mainTabs().queryByRole('button', { name: /^Settlement\b/ })).toBeNull();
  });

  // Purpose: Settlement takes Scene's slot in each tab list, so the phone's bar holds five at most, a caster's too.
  it('never lists Scene and Settlement together, and keeps the phone at five', () => {
    for (const settlement of [false, true]) {
      for (const tabs of [phoneTabs(0, true, 0, settlement), playerTabs(true, 0, settlement)]) {
        const ids = tabs.map((t) => t.id);
        expect(ids.includes('scene') && ids.includes('settlement')).toBe(false);
        expect(ids.includes(settlement ? 'settlement' : 'scene')).toBe(true);
        expect(tabs.length).toBeLessThanOrEqual(5);
      }
    }
  });

  // Purpose: the settlement a tab shows is the character's own, and the GM's is where most characters are.
  it('picks the character’s settlement, and the party’s by the most characters', () => {
    const at = (actorId: string, placeId: string): Whereabouts => ({ actorId, placeId, placeName: placeId, spot: null, arrivedSeconds: 0 });
    const rows = [at('a', 'reedwick'), at('b', 'mossford'), at('c', 'mossford')];
    expect(settlementOf(rows, 'a')).toEqual({ placeId: 'reedwick', name: 'reedwick' });
    expect(settlementOf(rows, 'z')).toBeNull();
    expect(partySettlement(rows)).toEqual({ placeId: 'mossford', name: 'mossford' });
    expect(partySettlement([])).toBeNull();
    expect(gmPlayTab({ expedition: false, whereabouts: rows })).toBe('settlement');
    expect(gmPlayTab({ expedition: true, whereabouts: rows })).toBe('scene');
    expect(gmPlayTab({ expedition: false, whereabouts: [] })).toBe('scene');
    expect(gmPlayTab(null)).toBe('scene');
  });
});

describe("the GM's tab and its ⋯ (87-B1, 87-B2)", () => {
  // Purpose: with the party in a settlement and no expedition open, the GM's tab is Settlement, its head the name and size.
  it('follows the party to Settlement, and the ⋯ opens the Scene', async () => {
    settle(wren);
    settle(tam);
    const user = await open(gm);
    expect(await screen.findByRole('heading', { name: 'Mossford' })).toBeTruthy();
    expect(screen.getByText('Small town')).toBeTruthy();
    expect(gmTabs().getByRole('button', { name: /^Settlement\b/ })).toBeTruthy();
    expect(gmTabs().queryByRole('button', { name: /^Scene\b/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Account and device options' }));
    await user.click(await screen.findByRole('button', { name: 'View the Scene tab' }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Mossford' })).toBeNull());
    expect(gmTabs().getByRole('button', { name: /^Scene\b/ })).toBeTruthy();
    // And back, from the Scene's ⋯.
    await user.click(screen.getByRole('button', { name: 'Account and device options' }));
    await user.click(await screen.findByRole('button', { name: 'View the Settlement tab' }));
    expect(await screen.findByRole('heading', { name: 'Mossford' })).toBeTruthy();
  });

  // Purpose: while an expedition is open the GM's tab is the Scene, however many characters stay in a settlement.
  it('keeps the Scene while an expedition is open', async () => {
    settle(tam);
    world.tables.expeditions.push({ id: 'trip', campaign_id: campaign, session_id: null, mode: 'delve', started_at: 0, ended_at: null, who_went: [wren], summary: null, started_by: gm, undone: false, version: 1 });
    await open(gm);
    await waitFor(() => expect(gmTabs().getByRole('button', { name: /^Scene\b/ })).toBeTruthy());
    expect(screen.queryByRole('heading', { name: 'Mossford' })).toBeNull();
  });

  // Purpose: the Asynchronous toggle in the ⋯ acts at once, and its Undo puts the campaign's setting back (ts-45).
  it('turns Asynchronous on at once, with Undo', async () => {
    settle(wren);
    const user = await open(gm);
    await screen.findByRole('heading', { name: 'Mossford' });
    await user.click(screen.getByRole('button', { name: 'Account and device options' }));
    const toggle = await screen.findByRole('switch', { name: /Asynchronous/ });
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    await user.click(toggle);
    await waitFor(() => expect(world.tables.campaigns.find((c) => c.id === campaign)?.asynchronous).toBe(true));
    await user.click(await screen.findByRole('button', { name: /Undo/ }));
    // The fake's campaign starts with no value for it (the database's default is false): Undo puts that back.
    await waitFor(() => expect(world.tables.campaigns.find((c) => c.id === campaign)?.asynchronous ?? false).toBe(false));
  });
});

describe('Downtime leaves the screens (ts-2)', () => {
  // Purpose: neither Start downtime nor End downtime is offered, in a campaign stored in Downtime or in adventure time.
  it('offers neither downtime button on the Scene’s ⋯', async () => {
    world.tables.sessions.push({ id: 'session-1', campaign_id: campaign, number: 1, started_at: '2026-12-12T18:00:00Z', ended_at: null, started_by: gm, ended_by: null, undone: false, version: 1 });
    for (const mode of ['downtime', 'adventure']) {
      Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { mode });
      const user = await open(gm);
      await user.click(await screen.findByRole('button', { name: 'Time options' }));
      expect(screen.queryByText('Start downtime')).toBeNull();
      expect(screen.queryByText('End downtime')).toBeNull();
      // Between expeditions the Scene shows the town's top, with Depart, whatever the stored mode.
      expect(screen.getByRole('button', { name: /Depart/ })).toBeTruthy();
      cleanup();
      clearCampaignStores(world.db, null);
    }
  });
});
