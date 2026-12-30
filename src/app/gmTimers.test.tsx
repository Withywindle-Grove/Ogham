// @vitest-environment jsdom
// The GM's timers (scene-build SB19; #1687; page 97, 97-G48 to 97-G52), on the GM's whole campaign screen against the
// stand-in database: a place on an expedition. Invented names only. What it checks, in plain words:
//   1. ⋯ holds Timers; the sheet has the timer's minutes, Start timer and the vote's minutes, and no other row;
//   2. at 1 and at 60 minutes the button that would pass it stays tappable and says why; so does Start while one runs;
//   3. Start closes the sheet and the tile shows the time; pause, go on and ✕ write to the database; the length is kept
//      for the next start, and a vote's length is sent once, the last one tapped;
//   4. over, "Time is up!" closes for the GM alone and stays closed after a reload; the row stays;
//   5. a running vote has a pause and no ✕; its result is one line, closed on this device; with the party split each
//      names its group; at 0:00 this device asks for the end;
//   6. a refused tap goes back and says why; a sheet with no answer offers Try again;
//   7. the notices keep SB2's order.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { forgetPackPlaces, setPlace } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});

const registry = createAppRegistry();
let world: FakeWorld;
let gm: string;
let campaign: string;

beforeEach(async () => {
  world = createFakeDb();
  forgetCampaignSetting();
  forgetPackPlaces();
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  gm = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gm);
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  world.addMember(campaign, sam, 'player', world.addCharacter(campaign, 'Wren', { ownerId: sam, approval: 'approved' }));
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 4, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', { exploration: { modes: [{ id: 'creep', name: 'Creeping', step: { value: 1, unit: 'turn' }, distanceRoll: '1d8 * 10', procedure: [], checks: [], movement: {} }] } });
  const shed = { id: 'customs-shed', name: 'The Customs Shed', key: '3', type: 'location', description: 'A low shed of tarred planks.' };
  entry('location', shed.id, shed.name, shed);
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  world.signInAs(gm);
  for (const [name, args] of [['start_session', { campaign }], ['start_expedition', { campaign, mode_id: 'creep' }]] as const) {
    expect((await world.db.rpc(name, args as never)).error).toBeNull();
  }
  const user = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
  expect(await runCommand(registry, world.db, user, setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-fen', packEntryId: shed.id, name: shed.name, data: shed } })).toMatchObject({ ok: true });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

async function openScene() {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await waitFor(() => expect(document.querySelector('.scene-page')).toBeTruthy());
  return user;
}
type User = Awaited<ReturnType<typeof openScene>>;

async function openTimers(user: User) {
  await user.click(await screen.findByRole('button', { name: 'Time options' }));
  await user.click(await screen.findByRole('button', { name: 'Timers' }));
  const sheet = within(await screen.findByRole('dialog', { name: 'Timers' }));
  await sheet.findByRole('button', { name: 'Start timer' });
  return sheet;
}
const stepper = (sheet: ReturnType<typeof within>, of: 'timer' | 'vote') => within(sheet.getByRole('group', { name: `${of} minutes` }));
const press = async (user: User, sheet: ReturnType<typeof within>, of: 'timer' | 'vote', which: 'less' | 'more', times = 1) => {
  const [less, more] = stepper(sheet, of).getAllByRole('button');
  for (let i = 0; i < times; i += 1) await user.click(which === 'less' ? less! : more!);
};
const shown = (sheet: ReturnType<typeof within>, of: 'timer' | 'vote') => stepper(sheet, of).getByText(/ min$/).textContent;
const row = () => world.tables.campaign_timers[0]!;
const notice = async (name: string) => within(await screen.findByRole('group', { name }));
const notices = () => [...document.querySelectorAll('.players-notices > *')].map((el) => el.getAttribute('aria-label'));
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const settle = () => act(() => new Promise((r) => setTimeout(r, 500)));
const addTimer = (over: object = {}) =>
  world.tables.campaign_timers.push({ id: 'timer-1', campaign_id: campaign, minutes: 5, ends_at: ago(-161_000), paused_seconds: null, vote_minutes: 3, created_at: ago(9_000), updated_at: ago(9_000), ...over });
const addVote = (id: string, over: object = {}) =>
  world.tables.scene_votes.push({ id, campaign_id: campaign, group_number: 1, called_by: gm, state: 'open', result: null, undone: false, ends_at: ago(-161_000), paused_seconds: null, length_seconds: 180, created_at: ago(9_000), ...over });
/** The database refuses this function, with these words. */
function refuse(name: string, message: string) {
  const rpc = world.db.rpc.bind(world.db) as (called: string, args: unknown) => unknown;
  return vi.spyOn(world.db, 'rpc').mockImplementation(((called: string, args: unknown) => {
    if (called !== name) return rpc(called, args);
    const answer = Promise.resolve({ data: null, error: { message, code: 'P0001' } });
    return Object.assign(answer, { setHeader: () => answer });
  }) as never);
}

describe('the Timers sheet (1, 2; 97-G48, 97-G49)', () => {
  // Purpose (acceptance: "no row for a timer that does not exist"): the two controls and Start, and nothing else.
  it('opens from ⋯ with the timer’s minutes, Start timer and the vote’s, and no other row', async () => {
    const user = await openScene();
    const sheet = await openTimers(user);
    expect([shown(sheet, 'timer'), shown(sheet, 'vote')]).toEqual(['5 min', '3 min']);
    expect(sheet.getAllByRole('group').map((g) => g.getAttribute('aria-label'))).toEqual(['timer minutes', 'vote minutes']);
    expect(sheet.getAllByRole('button')).toHaveLength(6);
    expect(sheet.queryByRole('heading')).toBeNull();
  });

  // Purpose (acceptance: at an end the button stays tappable and says why): nothing changes and nothing is sent.
  it('says why at 1 minute and at 60, on both', async () => {
    addTimer({ minutes: 1, vote_minutes: 60, ends_at: null });
    const user = await openScene();
    const sheet = await openTimers(user);
    const sent = vi.spyOn(world.db, 'rpc');
    for (const [of, which, title, why] of [
      ['timer', 'less', '1 minute at least.', 'A timer lasts from 1 to 60 minutes.'],
      ['vote', 'more', '60 minutes at most.', 'A vote lasts from 1 to 60 minutes.'],
    ] as const) {
      await press(user, sheet, of, which);
      expect(await screen.findByText(title)).toBeTruthy();
      expect(screen.getByText(why)).toBeTruthy();
      await user.keyboard('{Escape}');
    }
    expect([shown(sheet, 'timer'), shown(sheet, 'vote')]).toEqual(['1 min', '60 min']);
    expect(sent.mock.calls).toEqual([]);
  });

  it('Start says why while one runs, and while one is paused', async () => {
    addTimer({ ends_at: null, paused_seconds: 90 });
    const user = await openScene();
    const sheet = await openTimers(user);
    await user.click(sheet.getByRole('button', { name: 'Start timer' }));
    expect(await screen.findByText('A timer is running.')).toBeTruthy();
    expect(screen.getByText('Stop it first.')).toBeTruthy();
    expect(row().paused_seconds).toBe(90);
  });

  // Purpose: a quick hand on + is one write of the last length, and it is there when the sheet opens again.
  it('sends the last vote length tapped', async () => {
    const user = await openScene();
    const sheet = await openTimers(user);
    await press(user, sheet, 'vote', 'more', 3);
    expect(shown(sheet, 'vote')).toBe('6 min');
    await waitFor(() => expect(row()?.vote_minutes).toBe(6));
    await settle();
    expect(shown(sheet, 'vote')).toBe('6 min');
  });
});

describe('the timer on the GM’s Scene (3, 4; 97-G50, 97-G51)', () => {
  it('starts, pauses, goes on and stops, each in the database', async () => {
    const user = await openScene();
    const sheet = await openTimers(user);
    await press(user, sheet, 'timer', 'more', 2);
    await user.click(sheet.getByRole('button', { name: 'Start timer' }));
    expect(screen.queryByRole('dialog', { name: 'Timers' })).toBeNull();
    const timer = await notice('Timer');
    expect(timer.getByRole('timer').textContent).toMatch(/^(7:00|6:5\d)$/);
    await waitFor(() => expect(row()).toMatchObject({ minutes: 7, paused_seconds: null }));
    await user.click(timer.getByRole('button', { name: 'Pause the timer' }));
    expect(timer.getByText('Paused')).toBeTruthy();
    await waitFor(() => expect(row().paused_seconds).not.toBeNull());
    await user.click(timer.getByRole('button', { name: 'Go on with the timer' }));
    expect(timer.queryByText('Paused')).toBeNull();
    await waitFor(() => expect(row().paused_seconds).toBeNull());
    await user.click(timer.getByRole('button', { name: 'Stop the timer' }));
    expect(screen.queryByRole('group', { name: 'Timer' })).toBeNull();
    await waitFor(() => expect(row()).toMatchObject({ ends_at: null, paused_seconds: null }));
    // The focus was on ✕, which went with its tile.
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
    // Kept for the next start.
    expect(shown(await openTimers(user), 'timer')).toBe('7 min');
  });

  it('over, closes for the GM alone, and stays closed after a reload', async () => {
    addTimer({ ends_at: ago(5_000) });
    const user = await openScene();
    await user.click((await notice('Time is up!')).getByRole('button', { name: 'Close: Time is up!' }));
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Time is up!' })).toBeNull());
    expect(row().ends_at).not.toBeNull();
    cleanup();
    window.history.replaceState(null, '', '/');
    await openScene();
    await settle();
    expect(screen.queryByRole('group', { name: 'Time is up!' })).toBeNull();
  });
});

describe('a vote on the GM’s Scene (5; 97-G52)', () => {
  it('can be paused and not ended', async () => {
    addVote('vote-1');
    const user = await openScene();
    const vote = await notice('Vote');
    expect(vote.getByRole('timer').textContent).toMatch(/^2:\d\d$/);
    expect(vote.getAllByRole('button')).toHaveLength(1);
    await user.click(vote.getByRole('button', { name: 'Pause the vote' }));
    await waitFor(() => expect(world.tables.scene_votes[0]!.paused_seconds).not.toBeNull());
    await user.click(vote.getByRole('button', { name: 'Go on with the vote' }));
    await waitFor(() => expect(world.tables.scene_votes[0]!.paused_seconds).toBeNull());
  });

  it('its result is a line closed on this device; a split party’s names the group', async () => {
    addVote('vote-1', { state: 'ended', result: 'yays' });
    addVote('vote-2', { group_number: 2 });
    const user = await openScene();
    const line = await notice('Group 1: The Yays have it!');
    expect(await notice('Vote, Group 2')).toBeTruthy();
    await user.click(line.getByRole('button', { name: /^Close: / }));
    await waitFor(() => expect(notices()).toEqual(['Vote, Group 2']));
    cleanup();
    window.history.replaceState(null, '', '/');
    await openScene();
    await settle();
    expect(notices()).toEqual(['Vote, Group 2']);
  });

  it('at 0:00 this device asks for the end, and shows the result', async () => {
    addVote('vote-1', { ends_at: ago(1_000) });
    await openScene();
    await waitFor(() => expect(world.tables.scene_votes[0]!.state).toBe('ended'));
    await waitFor(() => expect(notices()).toHaveLength(1));
    expect(notices()[0]).not.toBe('Vote');
  });
});

describe('a refusal and no answer (6)', () => {
  it('a refused pause goes back and says why', async () => {
    addTimer();
    refuse('pause_timer', 'No timer is running.');
    const user = await openScene();
    const timer = await notice('Timer');
    await user.click(timer.getByRole('button', { name: 'Pause the timer' }));
    expect(await screen.findByText('No timer is running.')).toBeTruthy();
    expect((await notice('Timer')).queryByText('Paused')).toBeNull();
  });

  it('a refused start comes back as a toast, with no tile left', async () => {
    refuse('start_timer', 'A timer is running. Stop it first.');
    const user = await openScene();
    await user.click((await openTimers(user)).getByRole('button', { name: 'Start timer' }));
    expect(await screen.findByText('A timer is running. Stop it first.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Timer' })).toBeNull());
  });

  it('a sheet with no answer says so, and Try again reads it', async () => {
    const spy = refuse('campaign_timer_now', 'Failed to fetch');
    const user = await openScene();
    await user.click(await screen.findByRole('button', { name: 'Time options' }));
    await user.click(await screen.findByRole('button', { name: 'Timers' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Timers' }));
    const again = await sheet.findByRole('button', { name: 'Try again' });
    expect(sheet.queryByRole('button', { name: 'Start timer' })).toBeNull();
    spy.mockRestore();
    await user.click(again);
    expect(await sheet.findByRole('button', { name: 'Start timer' })).toBeTruthy();
  });
});

describe('beside the page (7)', () => {
  it('the vote stands before the timer, whichever came first', async () => {
    addTimer();
    await openScene();
    await notice('Timer');
    addVote('vote-1');
    act(() => void window.dispatchEvent(new Event('focus')));
    await notice('Vote');
    expect(notices()).toEqual(['Vote', 'Timer']);
  });
});
