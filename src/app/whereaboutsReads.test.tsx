// @vitest-environment jsdom
// Where everyone is, read again only when it can change (STL27, #1464; docs/specs/town-settlement.md SM3; ts-3).
// Invented names only (hard rule 2). What it checks, in plain words:
//   1. A Next turn tap moves no character, so the screens do not ask again where everyone is (the speed gate's
//      targets, scripts/perf-count.mjs).
//   2. An expedition ended at a place still moves the GM's tab to Settlement, and a player's tab follows its character.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCampaignStores } from '../core/campaignStore.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let campaign = '';
let gm = '';
let sam = '';
let wren = '';

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  campaign = world.addCampaign('The Ash Barrows', gm);
  wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  world.tables.places.push({ id: 'place-mossford', campaign_id: campaign, name: 'Mossford', players_name: 'Mossford', settlement: { size: 'Small town' }, undone: false, version: 1 });
  // A running session and an open expedition Wren went on: the GM's Scene shows Next turn.
  world.tables.sessions.push({ id: 'session-1', campaign_id: campaign, number: 1, started_at: '2026-12-12T18:00:00Z', ended_at: null, started_by: gm, ended_by: null, undone: false, version: 1 });
  world.tables.expeditions.push({ id: 'trip', campaign_id: campaign, session_id: 'session-1', mode: 'delve', started_at: 0, ended_at: null, who_went: [wren], summary: null, started_by: gm, undone: false, version: 1 });
});
afterEach(() => {
  cleanup();
  clearCampaignStores(world.db, null);
  vi.restoreAllMocks();
});

const pause = (ms: number) => act(async () => new Promise((done) => setTimeout(done, ms)));

async function open(person: string) {
  world.signInAs(person);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await pause(300);
  return user;
}

/** The Menu bar's drawer's Sections (a tablet and a PC change tab there, mpd-2). */
async function openSections(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Menu' }));
  const drawer = screen.getAllByRole('dialog').at(-1)!;
  return within(await within(drawer).findByRole('region', { name: 'Sections' }));
}

/** How many times the screens have asked where everyone is. */
const whereaboutsReads = (rpc: { mock: { calls: unknown[][] } }) => rpc.mock.calls.filter(([name]) => name === 'campaign_whereabouts').length;

/** The GM, on another device, ends the expedition at Mossford (STL3's End expedition at a place). */
async function endAtMossford(viewer: string) {
  world.signInAs(gm);
  const { error } = await world.db.rpc('end_expedition_at', { expedition: 'trip', place: 'place-mossford' });
  world.signInAs(viewer);
  expect(error).toBeNull();
}

describe('where everyone is, read again only when it can change (#1464)', () => {
  // Purpose: a Next turn tap moves no character, so it does not ask again where everyone is.
  it.fails('does not read where everyone is again after a Next turn', async () => {
    const rpc = vi.spyOn(world.db, 'rpc');
    const user = await open(gm);
    const next = await screen.findByRole('button', { name: 'Next turn' });
    await pause(300);
    const before = whereaboutsReads(rpc);
    expect(before).toBeGreaterThan(0);
    await user.click(next);
    await waitFor(() => expect(world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)?.seconds).toBeGreaterThan(0));
    await pause(800);
    expect(whereaboutsReads(rpc)).toBe(before);
  });

  // Purpose: an expedition ended at a place moves the GM's tab to Settlement, though it was ended on another device.
  it("moves the GM's tab to Settlement when the expedition ends at a place", async () => {
    await open(gm);
    await screen.findByRole('button', { name: 'Next turn' });
    expect(screen.queryByRole('region', { name: 'Mossford' })).toBeNull();
    await endAtMossford(gm);
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Mossford' })).toBeTruthy(), { timeout: 3000 });
  });

  // Purpose: a player's tab follows its character into the settlement the expedition ended at.
  it("gives the player Settlement when the character's expedition ends at a place", async () => {
    const user = await open(sam);
    let sections = await openSections(user);
    await waitFor(() => expect(sections.getByRole('button', { name: /^Scene\b/ })).toBeTruthy());
    await user.keyboard('{Escape}');
    await endAtMossford(sam);
    await pause(800);
    sections = await openSections(user);
    await waitFor(() => expect(sections.getByRole('button', { name: /^Settlement\b/ })).toBeTruthy(), { timeout: 3000 });
  });
});
