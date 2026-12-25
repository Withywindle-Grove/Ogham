// @vitest-environment jsdom
// The vote's reads and sends, over time (scene-build SB15; #1686), on the stand-in database with a clock the test moves.
// Invented names only. What it checks, in plain words:
//   1. at 0:00 the device asks once for the end and has the result; opened after the end, it asks at once;
//   2. asked too early (the clocks differ), or with no answer, it reads again a little later and asks again;
//   3. a tick of the Scene reads the votes again only while one is open, and then a pause shows;
//   4. a tap shows at once, two taps go one after another and the last stands, and a refused one goes back with its words;
//   5. a read that fails is tried again;
//   6. a character who changes group while the vote runs still has its result.
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { callSceneVote } from '../modules/expedition/sceneVotes.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { usePlayersVote } from './usePlayersVote.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});

const registry = createAppRegistry();
let world: FakeWorld;
let campaign: string;
let sam: string;
let tess: string;
let ash: string;
let moss: string;

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse('2026-12-23T18:00:00Z') });
  world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  tess = world.addPerson('tess@lantern.example', 'Tess');
  const ana = world.addPerson('ana@lantern.example', 'Ana');
  campaign = world.addCampaign('The Fen Road', gm);
  ash = world.addCharacter(campaign, 'Ash', { ownerId: sam, approval: 'approved' });
  moss = world.addCharacter(campaign, 'Moss', { ownerId: tess, approval: 'approved' });
  const reed = world.addCharacter(campaign, 'Reed', { ownerId: ana, approval: 'approved' });
  world.addMember(campaign, sam, 'player', ash);
  world.addMember(campaign, tess, 'player', moss);
  world.addMember(campaign, ana, 'player', reed);
  world.tables.campaigns[0]!.settings = { caller: moss };
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const as = (id: string): CurrentUser => ({ id, roles: { [campaign]: 'player' } });

/** Tess, the caller, calls a vote; then this device is Sam's. */
async function called() {
  world.signInAs(tess);
  const result = await runCommand(registry, world.db, as(tess), callSceneVote, { campaignId: campaign, caller: { id: moss, campaignId: campaign, ownerType: 'user', ownerUserId: tess, approval: 'approved', archived: false } });
  if (!result.ok) throw new Error(result.message);
  world.signInAs(sam);
}

const party = { members: new Map<string, number>(), marchers: [] };
/** Moves the clock, and lets what it started finish. */
async function pass(ms: number) {
  await act(() => vi.advanceTimersByTimeAsync(ms));
  // What a read or an answer sets going is drawn first, then runs.
  for (let i = 0; i < 3; i += 1) await act(() => vi.advanceTimersByTimeAsync(0));
}

/** The database's functions as this device asks for them, in order; `answer` may stand in for one of them. */
function asks(answer: (name: string, nth: number) => { data: unknown; error: { message: string; code?: string } | null } | undefined = () => undefined) {
  const names: string[] = [];
  const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
  vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
    names.push(name);
    const instead = answer(name, names.filter((n) => n === name).length);
    if (!instead) return rpc(name, args);
    const answered = Promise.resolve(instead);
    return Object.assign(answered, { setHeader: () => answered });
  }) as never);
  return (name: string) => names.filter((n) => n === name).length;
}

const open = (beat: unknown = 0) =>
  renderHook((props: { beat: unknown }) => usePlayersVote({ db: world.db, user: as(sam), campaignId: campaign, playerId: sam, characterId: ash, active: true, party, beat: props.beat }), { initialProps: { beat } });

describe('the end (1, 2)', () => {
  // Purpose (scn-6): the first device at 0:00 asks the database, once, and the result is the votes given: one Yay.
  it('asks for the end at 0:00, and has the result', async () => {
    await called();
    const count = asks();
    const { result } = open();
    await pass(0);
    expect(result.current.vote).toMatchObject({ mine: false, choice: null });
    await pass(179_000);
    expect(count('end_scene_vote')).toBe(0);
    await pass(1_500);
    expect(count('end_scene_vote')).toBe(1);
    expect(result.current.vote).toBeNull();
    expect(result.current.result).toEqual({ about: world.tables.scene_votes[0]!.id, title: 'The Yays have it!' });
    await pass(120_000);
    expect(count('end_scene_vote')).toBe(1);
  });

  it('opened after its time, it asks at once', async () => {
    await called();
    await pass(400_000);
    const count = asks();
    const { result } = open();
    await pass(0);
    await pass(0);
    expect(count('end_scene_vote')).toBe(1);
    expect(result.current.result?.title).toBe('The Yays have it!');
  });

  // Purpose: "The vote isn't over yet." and a lost answer are no dead end: read again after a wait, then ask again.
  it('refused or unanswered, it reads and asks again, later each time', async () => {
    await called();
    const count = asks((name, nth) => (name === 'end_scene_vote' && nth <= 2 ? { data: null, error: { message: nth === 1 ? "The vote isn't over yet." : 'Failed to fetch', code: nth === 1 ? 'P0001' : '' } } : undefined));
    const { result } = open();
    await pass(0);
    await pass(180_500);
    expect(count('end_scene_vote')).toBe(1);
    expect(result.current.vote).not.toBeNull();
    await pass(2_100);
    expect(count('end_scene_vote')).toBe(2);
    await pass(2_100);
    expect(count('end_scene_vote')).toBe(2);
    await pass(2_100);
    expect(count('end_scene_vote')).toBe(3);
    expect(result.current.result?.title).toBe('The Yays have it!');
  });
});

describe('a character who changes group (6)', () => {
  // Purpose ("everyone reads the result"; review of #1686): Ash goes to group 2 while the vote runs; the result of the
  // vote they had a ballot in still comes to them.
  it('still has the result of the vote they had open', async () => {
    await called();
    const { result, rerender } = renderHook((props: { members: Map<string, number> }) => usePlayersVote({ db: world.db, user: as(sam), campaignId: campaign, playerId: sam, characterId: ash, active: true, party: { members: props.members, marchers: [] }, beat: 0 }), { initialProps: { members: new Map<string, number>() } });
    await pass(0);
    rerender({ members: new Map([[ash, 2]]) });
    await pass(0);
    expect(result.current.vote).not.toBeNull();
    await pass(180_500);
    expect(result.current.vote).toBeNull();
    expect(result.current.result?.title).toBe('The Yays have it!');
  });
});

describe('when it reads (3, 5)', () => {
  // Purpose (review of #1686): tries that failed earlier must not make a later one wait half a minute.
  it('a read that answers ends the longer waits', async () => {
    const count = asks((name, nth) => (name === 'scene_votes_now' && (nth <= 3 || nth === 5) ? { data: null, error: { message: 'Failed to fetch' } } : undefined));
    const { result } = open();
    // Three fail (2, 4 and 8 seconds of wait); the fourth answers, with no vote.
    for (const wait of [2_100, 4_100, 8_100]) await pass(wait);
    expect(count('scene_votes_now')).toBe(4);
    act(() => result.current.refresh());
    await pass(0);
    expect(count('scene_votes_now')).toBe(5);
    // The fifth failed: two seconds again, not sixteen.
    await pass(2_100);
    expect(count('scene_votes_now')).toBe(6);
  });

  // Purpose (the request budget): with no vote open, a tick of the Scene reads no votes; with one open each tick does,
  // and the GM's pause, which writes no line a player hears, shows as a clock that stands.
  it('reads with a tick of the Scene only while a vote is open', async () => {
    const count = asks();
    const none = open();
    await pass(0);
    none.rerender({ beat: 1 });
    await pass(0);
    expect(count('scene_votes_now')).toBe(1);
    none.unmount();
    vi.restoreAllMocks();

    await called();
    const id = world.tables.scene_votes[0]!.id;
    const paused = { data: [{ vote_id: id, group_number: 1, called_by: tess, state: 'open', result: null, ends_at: null, seconds_left: 100, length_seconds: 180, my_choice: null }], error: null };
    const again = asks((name, nth) => (name === 'scene_votes_now' && nth > 1 ? paused : undefined));
    const { result, rerender } = open();
    await pass(0);
    expect(result.current.vote!.held.clock.overAt).not.toBeNull();
    rerender({ beat: 1 });
    await pass(0);
    expect(again('scene_votes_now')).toBe(2);
    expect(result.current.vote!.held.clock).toMatchObject({ overAt: null, secondsLeft: 100 });
    // Held, it never asks for the end, however long it takes.
    await pass(900_000);
    expect(again('end_scene_vote')).toBe(0);
  });

  it('tries a read that failed again', async () => {
    await called();
    const count = asks((name, nth) => (name === 'scene_votes_now' && nth === 1 ? { data: null, error: { message: 'Failed to fetch' } } : undefined));
    const { result } = open();
    await pass(0);
    expect(result.current.vote).toBeNull();
    await pass(2_100);
    expect(count('scene_votes_now')).toBe(2);
    expect(result.current.vote).not.toBeNull();
  });
});

describe('the ballot (4)', () => {
  const kept = () => world.tables.scene_ballots.find((b) => b.player_user_id === sam)!.choice;

  // Purpose ("a vote can change"): the tap shows before the answer, and of two quick taps the last is the one kept.
  it('shows a tap at once, and the last of two stands', async () => {
    await called();
    const { result } = open();
    await pass(0);
    let answers: Promise<string | null>[] = [];
    act(() => {
      answers = [result.current.cast('nay')];
    });
    expect(result.current.vote!.choice).toBe('nay');
    act(() => {
      answers.push(result.current.cast('abstain'));
    });
    expect(result.current.vote!.choice).toBe('abstain');
    await pass(0);
    expect(await Promise.all(answers)).toEqual([null, null]);
    expect(result.current.vote!.choice).toBe('abstain');
    expect(kept()).toBe('abstain');
  });

  // Purpose: a refused tap goes back to the ballot that stands, and its words reach the tile.
  it('goes back to the ballot that stands when a tap is refused', async () => {
    await called();
    const { result } = open();
    await pass(0);
    await act(() => result.current.cast('yay'));
    asks((name) => (name === 'cast_scene_ballot' ? { data: null, error: { message: 'That vote has ended.', code: 'P0001' } } : undefined));
    let why: string | null = null;
    await act(async () => {
      why = await result.current.cast('nay');
    });
    expect(why).toBe('That vote has ended.');
    expect(result.current.vote!.choice).toBe('yay');
    expect(kept()).toBe('yay');
  });
});
