// @vitest-environment jsdom
// The GM's timer on the players' Scene (scene-build SB19; #1687; page 97, 97-P26, 97-P27, 97-P30), on the whole player's
// screen against the stand-in database. Invented names only. What it checks, in plain words:
//   1. it comes live when the GM starts it, with its clock and its runes, and has no button: a player can't pause, stop or
//      close it; the GM's pause, go on and stop show here;
//   2. over, "Time is up!" closes for this person alone, sends nothing, and stays closed after a reload; the next timer is
//      shown;
//   3. nothing but a change of the timer reads it again: no tick of the Scene, and no pause of a vote, another group's
//      neither (the requests of a tap);
//   4. offline the clock goes on, and a pause made meanwhile shows once the device is back;
//   5. in the GM's view of a player it is there too, and the GM's close is the GM's own mark;
//   6. a read that fails shows no tile and is tried again.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { runCommand, type Command, type CurrentUser } from '../core/commands.ts';
import { forgetFileLinks } from '../core/files.ts';
import { goOnTimer, pauseTimer, startTimer, stopTimer } from '../modules/expedition/timers.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN, P1_CHARACTER } from '../testing/layoutP1Character.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});

const registry = createAppRegistry();
const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;

let world: FakeWorld;
let gm: string;
let sam: string;
let campaign: string;

beforeEach(async () => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  await addP1Character(world, { gm, sam, fenPack });
  campaign = world.tables.campaigns[0]!.id as string;
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** Something the GM does on another device, while this one stays Sam's (or the GM's own). */
async function byGm<I, T, O>(command: Command<I, T, O>, input: I) {
  const here = world.db.auth.getSession();
  const back = (await here).data.session!.user.id;
  world.signInAs(gm);
  const done = await runCommand(registry, world.db, { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser, command, input);
  world.signInAs(back);
  expect(done).toMatchObject({ ok: true });
}
const start = (minutes = 5) => byGm(startTimer, { campaignId: campaign, minutes });
const row = () => world.tables.campaign_timers[0]!;
/** Its time is up, by the database's clock. */
const over = () => Object.assign(row(), { ends_at: new Date(Date.now() - 1000).toISOString() });

/** Sam's own Scene, or the GM's view of it. */
async function openScene(who: 'sam' | 'gmView' = 'sam') {
  world.signInAs(who === 'sam' ? sam : gm);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  if (who === 'gmView') {
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: `View ${P1_CHARACTER}’s sheet` }));
  }
  await screen.findByRole('region', { name: 'Vitals' });
  await openTab(user, 'Scene');
  await waitFor(() => expect(document.querySelector('.players-page')).toBeTruthy());
  return user;
}
const tile = async () => within(await screen.findByRole('region', { name: 'Timer' }));
const noTile = () => waitFor(() => expect(screen.queryByRole('region', { name: 'Timer' })).toBeNull());
const UP = { name: 'Time is up!' };
/** Past the wait after a log line, so that a late read is counted too. */
const settle = () => act(() => new Promise((r) => setTimeout(r, 500)));
/** How often this device has read the timer since. */
function timerReads() {
  const rpc = vi.spyOn(world.db, 'rpc');
  return () => rpc.mock.calls.filter(([name]) => String(name) === 'campaign_timer_now').length;
}

describe('the running timer (1; 97-P26, 97-P30)', () => {
  it('comes live, with its clock and its runes, and nothing to tap', async () => {
    await openScene();
    await noTile();
    await start();
    const timer = await tile();
    expect(timer.getByRole('timer').textContent).toMatch(/^(5:00|4:5\d)$/);
    expect(document.querySelectorAll('.vote-tile .rune')).toHaveLength(24);
    expect(timer.queryAllByRole('button')).toEqual([]);
  });

  it('shows the GM’s pause, go on and stop', async () => {
    await start();
    await openScene();
    const timer = await tile();
    await byGm(pauseTimer, { campaignId: campaign, vote: null });
    expect(await timer.findByText('Paused')).toBeTruthy();
    await byGm(goOnTimer, { campaignId: campaign, vote: null });
    await waitFor(() => expect(timer.queryByText('Paused')).toBeNull());
    await byGm(stopTimer, { campaignId: campaign });
    await noTile();
    expect(screen.queryByRole('group', UP)).toBeNull();
  });
});

describe('the time is up (2; 97-P27)', () => {
  it('closes for this person alone, sends nothing, and holds after a reload', async () => {
    await start();
    over();
    const before = structuredClone(world.tables.campaign_timers);
    const user = await openScene();
    const line = within(await screen.findByRole('group', UP));
    const sent = vi.spyOn(world.db, 'rpc');
    await user.click(line.getByRole('button', { name: 'Close: Time is up!' }));
    expect(screen.queryByRole('group', UP)).toBeNull();
    expect(document.activeElement).not.toBe(document.body);
    expect(sent.mock.calls).toEqual([]);
    expect(world.tables.campaign_timers).toEqual(before);
    cleanup();
    window.history.replaceState(null, '', '/');
    await openScene();
    await settle();
    expect(screen.queryByRole('group', UP)).toBeNull();
    // The next timer is another one.
    await start(1);
    expect((await tile()).getByRole('timer').textContent).toMatch(/^(1:00|0:5\d)$/);
  });

  it('comes by itself at 0:00', async () => {
    await start();
    Object.assign(row(), { ends_at: new Date(Date.now() + 1500).toISOString() });
    await openScene();
    expect(await screen.findByRole('group', UP, { timeout: 4000 })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Timer' })).toBeNull();
  });
});

describe('what reads it (3)', () => {
  // Purpose (the players' Scene has no request to spare on a tap): the party's clock moves and a vote of another group is
  // paused; neither changes the timer, so neither reads it. A change of the timer reads it once.
  it('a change of the timer alone, once', async () => {
    await start();
    await openScene();
    await tile();
    await settle();
    const reads = timerReads();
    world.signInAs(gm);
    await world.db.rpc('start_session', { campaign });
    world.tables.scene_votes.push({ id: 'vote-2', campaign_id: campaign, group_number: 2, called_by: gm, state: 'open', result: null, undone: false, ends_at: new Date(Date.now() + 90_000).toISOString(), paused_seconds: null, length_seconds: 180 });
    world.signInAs(sam);
    await byGm(pauseTimer, { campaignId: campaign, vote: { id: 'vote-2', campaignId: campaign } });
    await settle();
    expect(world.tables.scene_votes[0]!.paused_seconds).not.toBeNull();
    expect(reads()).toBe(0);
    await byGm(pauseTimer, { campaignId: campaign, vote: null });
    await settle();
    expect(reads()).toBe(1);
    expect((await tile()).getByText('Paused')).toBeTruthy();
  });
});

describe('offline and back (4)', () => {
  it('the count goes on, and the pause made meanwhile shows on the return', async () => {
    await start();
    await openScene();
    const timer = await tile();
    const shown = () => timer.getByRole('timer').textContent;
    const from = shown();
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    act(() => void window.dispatchEvent(new Event('offline')));
    // Nothing reaches the device.
    const rpc = vi.spyOn(world.db, 'channel');
    Object.assign(row(), { paused_seconds: 200, ends_at: null });
    await act(() => new Promise((r) => setTimeout(r, 1200)));
    expect(shown()).not.toBe(from);
    expect(timer.queryByText('Paused')).toBeNull();
    online.mockReturnValue(true);
    act(() => void window.dispatchEvent(new Event('online')));
    expect(await timer.findByText('Paused')).toBeTruthy();
    expect(shown()).toBe('3:20');
    rpc.mockRestore();
  });
});

describe('the GM’s view of a player (5)', () => {
  it('shows it, and the GM’s close leaves the player’s own line', async () => {
    await start();
    over();
    const user = await openScene('gmView');
    await user.click(within(await screen.findByRole('group', UP)).getByRole('button', { name: 'Close: Time is up!' }));
    expect(screen.queryByRole('group', UP)).toBeNull();
    cleanup();
    window.history.replaceState(null, '', '/');
    await openScene();
    expect(await screen.findByRole('group', UP)).toBeTruthy();
  });
});

describe('no answer (6)', () => {
  it('shows no tile, and reads again by itself', async () => {
    await start();
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
    let failing = true;
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
      if (name !== 'campaign_timer_now' || !failing) return rpc(name, args);
      const none = Promise.resolve({ data: null, error: { message: 'Failed to fetch' } });
      return Object.assign(none, { setHeader: () => none });
    }) as never);
    await openScene();
    await settle();
    expect(screen.queryByRole('region', { name: 'Timer' })).toBeNull();
    failing = false;
    expect(await screen.findByRole('region', { name: 'Timer' }, { timeout: 6000 })).toBeTruthy();
  });
});
