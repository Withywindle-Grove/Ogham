// M8 of the Scene build, part 1 (#1660; migration 20261226021545_m8v_1660_votes.sql): votes and secret ballots. The rules
// a player and a GM meet through the app are the shared scenarios' (src/testing/scenarios/sceneVotes.scenario.ts, run on
// this database by scenarios.test.ts). Here: what only the real database can answer. A local stack or the TEST project;
// invented names. No test waits: a vote whose time is over is written so.
//   Purpose:
//   1. Nobody writes a vote or a ballot directly, not even the player whose ballot it is, and the functions' inner parts
//      can't be called by a signed-in person.
//   2. A ballot given or changed leaves no trace another person's device can find: no event, no live signal, and not one
//      field of the vote's row, the hidden ones that change with a lock among them.
//   3. Two devices that end a vote at once, the last two ballots at once, and two calls at once: one result and one line,
//      or one vote.
//   4. A call sent twice (a retry) makes one vote and answers it again.
//   5. The GM's Undo of a call and of a result is refused by both doors; the caller's call goes back by the toast's.
//   6. A player who has left the campaign reads and gives no ballot, and holds up nobody's vote.
//   7. In a retired campaign nobody calls, votes or ends one, and it is still read.
//   8. Someone who joins after the call has no ballot in it, and reads nothing of it.
//   9. A deleted player's ballot stays with its link emptied and is read by nobody; the vote goes on and ends.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type Command, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange, undoLatest } from '../../src/core/undo.ts';
import type { CharacterRef } from '../../src/modules/characters/commands.ts';
import { callSceneVote, castSceneBallot, endSceneVote, loadSceneVotes, type SceneVoteChoice } from '../../src/modules/expedition/sceneVotes.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
let world: World;
let c = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
const run = async <I, T, O>(person: Person, command: Command<I, T, O>, input: I) => runCommand(registry, asDb(person), await userOf(person), command, input);
async function ok<I, T, O>(person: Person, command: Command<I, T, O>, input: I): Promise<O> {
  const done = await run(person, command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}
const stored = async (table: string, match: Row = {}) => must(await world.admin.from(table).select('*').match({ campaign_id: c, ...match })) as Row[];
const wren = (): CharacterRef => ({ id: world.wrenId, campaignId: c, ownerType: 'user', ownerUserId: world.playerA.id, approval: 'approved', archived: false });
const asked = () => ({ campaignId: c, caller: wren() });
const call = () => ok(world.playerA, callSceneVote, asked());
const refOf = (id: string) => ({ id, campaignId: c });
const cast = (person: Person, id: string, choice: SceneVoteChoice) => run(person, castSceneBallot, { vote: refOf(id), choice });
/** A vote as a call leaves it, with its time over a minute ago. */
async function runOut(): Promise<string> {
  const id = must(await world.admin.from('scene_votes').insert({ campaign_id: c, called_by: world.playerA.id, ends_at: new Date(Date.now() - 60_000).toISOString() }).select('id').single()).id as string;
  const ballot = (person: Person, choice: string | null) => ({ vote_id: id, campaign_id: c, player_user_id: person.id, choice });
  must(await world.admin.from('scene_ballots').insert([ballot(world.playerA, 'yay'), ballot(world.playerB, null)]).select('id'));
  return id;
}
const linesOf = (id: string, type: string) => stored('events', { target_id: id, type });
const ticks = async () => must(await world.admin.from('campaign_ticks').select('*').eq('campaign_id', c)) as Row[];

beforeAll(async () => {
  world = await buildWorld();
  c = world.campaignId;
  must(await world.admin.from('campaigns').update({ settings: { caller: world.wrenId } }).eq('id', c).select('id'));
}, 120_000);

// Each test starts with no vote: an open one would refuse the next call.
beforeEach(async () => {
  must(await world.admin.from('scene_votes').delete().eq('campaign_id', c).select('id'));
});

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('votes and secret ballots, in the database', () => {
  it('takes no direct write from anyone signed in, and keeps its inner functions to itself', async () => {
    const vote = await call();
    for (const person of [world.playerA, world.playerB, world.gm, world.outsider]) {
      const code = async (asking: PromiseLike<{ error: { code?: string } | null }>) => (await asking).error?.code;
      expect(await code(person.db.from('scene_votes').insert({ campaign_id: c, ends_at: new Date().toISOString() }).select('id'))).toBe('42501');
      expect(await code(person.db.from('scene_votes').delete().eq('id', vote.id).select('id'))).toBe('42501');
      expect(await code(person.db.from('scene_ballots').insert({ campaign_id: c, vote_id: vote.id, player_user_id: person.id, choice: 'yay' }).select('id'))).toBe('42501');
      expect(await code(person.db.from('scene_ballots').update({ choice: 'yay' }).eq('vote_id', vote.id).select('id'))).toBe('42501');
      expect(await code(person.db.from('scene_ballots').delete().eq('vote_id', vote.id).select('id'))).toBe('42501');
      // An update of a vote is refused, or finds no row it may take; the row below is whole.
      await person.db.from('scene_votes').update({ undone: true, ends_at: new Date(0).toISOString() }).eq('id', vote.id).select('id');
      for (const inner of ['scene_voters', 'scene_vote_seconds', 'lock_scene_votes', 'finish_scene_vote', 'all_voted', 'log_audience_scene_votes']) expect((await person.db.rpc(inner, {})).error, inner).not.toBeNull();
    }
    expect(await stored('scene_votes', { id: vote.id })).toMatchObject([{ state: 'open', undone: false, result: null }]);
    expect(Date.parse(String((await stored('scene_votes', { id: vote.id }))[0]!.ends_at))).toBeGreaterThan(Date.now() + 60_000);
    expect((await stored('scene_ballots')).map((b) => [b.player_user_id, b.choice]).sort()).toEqual([[world.playerA.id, 'yay'], [world.playerB.id, null]].sort());
  });

  it('gives no sign that somebody voted: no event, no live signal, and the vote read just as before', async () => {
    const vote = await call();
    const events = async () => (await stored('events')).length;
    // `xmin` and `xmax` are the row's hidden marks of who last wrote or locked it; a reader may ask for them.
    const seen = async () => Promise.all([world.gm, world.playerB].map(async (p) => must(await p.db.from('scene_votes').select('*, xmin, xmax').eq('id', vote.id))));
    const before = { events: await events(), ticks: await ticks(), seen: await seen() };
    expect(before.seen.map((rows) => rows.length)).toEqual([1, 1]);
    for (const choice of ['nay', 'abstain', 'yay', 'nay'] as const) expect((await cast(world.playerA, vote.id, choice)).ok).toBe(true);
    expect({ events: await events(), ticks: await ticks(), seen: await seen() }).toEqual(before);
    // The GM asks for the ballots by every road the API has.
    expect(must(await world.gm.db.from('scene_ballots').select('*'))).toEqual([]);
    expect(must(await world.gm.db.from('scene_votes').select('id, scene_ballots(*)').eq('id', vote.id))).toEqual([{ id: vote.id, scene_ballots: [] }]);
    expect(must(await world.gm.db.from('campaigns').select('id, scene_ballots(choice)').eq('id', c))).toEqual([{ id: c, scene_ballots: [] }]);
    // Player B, who votes in it too, finds their own alone.
    expect(must(await world.playerB.db.from('scene_votes').select('id, scene_ballots(player_user_id, choice)').eq('id', vote.id))).toEqual([{ id: vote.id, scene_ballots: [{ player_user_id: world.playerB.id, choice: null }] }]);
  });

  it('has one result and one line when two devices end it at once', async () => {
    const id = await runOut();
    const all = await Promise.all([world.gm, world.playerA, world.playerB, world.gm].map((p) => ok(p, endSceneVote, { vote: refOf(id) })));
    expect(all.map((v) => v.result)).toEqual(['yays', 'yays', 'yays', 'yays']);
    expect(await linesOf(id, 'sceneVote.end')).toMatchObject([{ actor_user_id: null, before: null, after: { state: 'ended', result: 'yays' }, audience: 'group' }]);
  });

  it('counts both of two last ballots given at once, and ends once', async () => {
    const vote = await call();
    // A changed ballot and the last one: whichever comes second is refused if the vote has ended, or counted.
    const both = await Promise.all([cast(world.playerB, vote.id, 'nay'), cast(world.playerA, vote.id, 'nay')]);
    expect(both[0]!.ok).toBe(true);
    const changed = both[1]!.ok;
    expect(await stored('scene_votes', { id: vote.id })).toMatchObject([{ state: 'ended', result: changed ? 'nays' : 'tie' }]);
    expect(await linesOf(vote.id, 'sceneVote.end')).toHaveLength(1);
  });

  it('makes one vote of two calls at once, and of a call sent twice', async () => {
    const calls = await Promise.all([run(world.playerA, callSceneVote, asked()), run(world.playerA, callSceneVote, asked())]);
    expect(calls.filter((r) => r.ok)).toHaveLength(1);
    expect(calls.find((r) => !r.ok)).toMatchObject({ message: 'A vote is open already.' });
    expect(await stored('scene_votes')).toHaveLength(1);

    must(await world.admin.from('scene_votes').delete().eq('campaign_id', c).select('id'));
    const user = await userOf(world.playerA);
    const requestId = crypto.randomUUID();
    const first = await runCommand(registry, asDb(world.playerA), user, callSceneVote, asked(), { requestId });
    const second = await runCommand(registry, asDb(world.playerA), user, callSceneVote, asked(), { requestId });
    expect(first.ok && second.ok && second.value).toEqual(first.ok && first.value);
    expect(await stored('scene_votes')).toHaveLength(1);
    expect(must(await world.admin.from('events').select('type').eq('request_id', requestId))).toEqual([{ type: 'sceneVote.call' }]);
  });

  it("refuses the GM's Undo of a call and of a result, and takes the caller's by the toast's door", async () => {
    const undo = async (person: Person, eventId: unknown, author: string | null) =>
      runCommand(registry, asDb(person), await userOf(person), undoChange, { campaignId: c, eventId: String(eventId), authorUserId: author });
    const vote = await call();
    const [line] = await linesOf(vote.id, 'sceneVote.call');
    expect(await undo(world.gm, line!.id, world.playerA.id)).toMatchObject({ ok: false });
    expect((await world.gm.db.rpc('undo_request', { event_id: line!.id })).error).not.toBeNull();
    expect(await stored('scene_votes', { id: vote.id })).toMatchObject([{ state: 'open', undone: false }]);
    expect(await undoLatest(registry, asDb(world.playerA), await userOf(world.playerA), c, 'sceneVote.call', null)).toMatchObject({ kind: 'undone', result: { ok: true } });
    expect(await loadSceneVotes(asDb(world.gm), c)).toEqual([]);

    const id = await runOut();
    await ok(world.gm, endSceneVote, { vote: refOf(id) });
    const [result] = await linesOf(id, 'sceneVote.end');
    for (const person of [world.gm, world.playerA]) expect((await person.db.rpc('undo_request', { event_id: result!.id })).error).not.toBeNull();
    expect(await stored('scene_votes', { id })).toMatchObject([{ state: 'ended', result: 'yays', undone: false }]);
  });

  it('holds nothing back for a player who has left, who reads and gives no ballot', async () => {
    const vote = await call();
    must(await world.admin.from('members').delete().eq('campaign_id', c).eq('user_id', world.playerB.id).select('user_id'));
    try {
      expect(must(await world.playerB.db.from('scene_ballots').select('id'))).toEqual([]);
      expect(must(await world.playerB.db.from('scene_votes').select('id'))).toEqual([]);
      expect((await world.playerB.db.rpc('cast_scene_ballot', { vote: vote.id, choice: 'nay' })).error?.code).toBe('42501');
      expect((await world.playerB.db.rpc('end_scene_vote', { vote: vote.id })).error?.code).toBe('42501');
      // Player A's ballot is now the last.
      expect(await ok(world.playerA, castSceneBallot, { vote: refOf(vote.id), choice: 'yay' })).toMatchObject({ result: 'yays' });
    } finally {
      must(await world.admin.from('members').insert({ campaign_id: c, user_id: world.playerB.id, base_role: 'player' }).select('user_id'));
    }
  });

  // Purpose (#2495): a page opened before any player could call sends no character: it still calls for the caller alone.
  it('a call with no character is the caller’s, as before', async () => {
    expect((await world.playerB.db.rpc('call_scene_vote', { campaign: c })).error).toMatchObject({ code: '42501', message: 'Only the caller can call a vote.' });
    const called = await world.playerA.db.rpc('call_scene_vote', { campaign: c });
    expect(called.error).toBeNull();
    expect(called.data).toMatchObject({ called_by: world.playerA.id, state: 'open' });
  });

  // Purpose (#2495): the character must be the player's own and in this campaign's play; no answer says which it was.
  it('refuses a call as a character that is not the player’s own', async () => {
    for (const actor of [world.wrenId, crypto.randomUUID()]) {
      expect((await world.playerB.db.rpc('call_scene_vote', { campaign: c, actor })).error).toMatchObject({ code: '42501', message: "You don't have permission to do that." });
    }
    expect(await stored('scene_votes')).toEqual([]);
  });

  // Purpose (#2495): a player's own character that is not in play calls nothing: one that waits for approval, one that is dead.
  it('refuses a call as an own character that is not in play', async () => {
    for (const not of [{ approval: 'pending' }, { status: 'dead' }]) {
      const actor = must(await world.admin.from('actors').insert({ campaign_id: c, kind: 'pc', name: 'Reed the Eel-Catcher', owner_type: 'user', owner_user_id: world.playerB.id, approval: 'approved', status: 'active', ...not }).select('id').single()).id as string;
      try {
        expect((await world.playerB.db.rpc('call_scene_vote', { campaign: c, actor })).error, JSON.stringify(not)).toMatchObject({ code: '42501', message: "You don't have permission to do that." });
      } finally {
        must(await world.admin.from('actors').delete().eq('id', actor).select('id'));
      }
    }
    expect(await stored('scene_votes')).toEqual([]);
  });

  // Purpose (#2495; hard rule 5): Player B has a ballot in group 2's open vote too. Player A, who may not read that vote,
  // calls one for group 1 and is told nothing of the other; Player B, who reads it, is refused a second.
  it('another group’s open vote refuses nobody who has no ballot in it, and tells them nothing', async () => {
    const other = must(await world.admin.from('scene_votes').insert({ campaign_id: c, group_number: 2, called_by: world.outsider.id, ends_at: new Date(Date.now() + 60_000).toISOString() }).select('id').single()).id as string;
    must(await world.admin.from('scene_ballots').insert({ vote_id: other, campaign_id: c, player_user_id: world.playerB.id, choice: null }).select('id'));
    const ash = { id: world.ashId, campaignId: c, ownerType: 'user', ownerUserId: world.playerB.id, approval: 'approved', archived: false } as const;
    expect(await run(world.playerB, callSceneVote, { campaignId: c, caller: ash })).toMatchObject({ ok: false, message: 'A vote is open already.' });
    const vote = await call();
    expect((await loadSceneVotes(asDb(world.playerA), c))?.map((v) => v.id)).toEqual([vote.id]);
    expect((await loadSceneVotes(asDb(world.playerB), c))?.map((v) => v.id).sort()).toEqual([vote.id, other].sort());
  });

  // Purpose (#2495): one vote at a time for a group, also for a player who joined it after the call and has no ballot.
  it('refuses a second vote of the group to a player with no ballot in the first', async () => {
    const first = must(await world.admin.from('scene_votes').insert({ campaign_id: c, group_number: 1, called_by: world.outsider.id, ends_at: new Date(Date.now() + 60_000).toISOString() }).select('id').single()).id as string;
    must(await world.admin.from('scene_ballots').insert({ vote_id: first, campaign_id: c, player_user_id: world.outsider.id, choice: null }).select('id'));
    expect(await run(world.playerA, callSceneVote, asked())).toMatchObject({ ok: false, message: 'A vote is open already.' });
  });

  it('takes nothing in a retired campaign, and still reads the vote', async () => {
    const id = await runOut();
    must(await world.admin.from('campaigns').update({ retired_at: new Date().toISOString() }).eq('id', c).select('id'));
    try {
      expect((await run(world.gm, endSceneVote, { vote: refOf(id) })).ok).toBe(false);
      expect((await run(world.playerA, callSceneVote, asked())).ok).toBe(false);
      expect((await cast(world.playerA, id, 'nay')).ok).toBe(false);
      expect(await loadSceneVotes(asDb(world.playerA), c)).toMatchObject([{ id, result: null, secondsLeft: 0, myChoice: 'yay' }]);
    } finally {
      must(await world.admin.from('campaigns').update({ retired_at: null }).eq('id', c).select('id'));
    }
  });

  it('gives someone who joins after the call no ballot in it, and nothing to read', async () => {
    const vote = await call();
    must(await world.admin.from('members').insert({ campaign_id: c, user_id: world.outsider.id, base_role: 'player' }).select('user_id'));
    try {
      must(await world.admin.from('actors').insert({ campaign_id: c, kind: 'pc', name: 'Reed the Eel-Catcher', owner_type: 'user', owner_user_id: world.outsider.id, approval: 'approved', status: 'active' }).select('id'));
      expect((await world.outsider.db.rpc('cast_scene_ballot', { vote: vote.id, choice: 'nay' })).error?.code).toBe('42501');
      expect(await loadSceneVotes(asDb(world.outsider), c)).toEqual([]);
      expect(must(await world.outsider.db.from('events').select('id').eq('target_id', vote.id))).toEqual([]);
    } finally {
      must(await world.admin.from('actors').delete().eq('campaign_id', c).eq('owner_user_id', world.outsider.id).select('id'));
      must(await world.admin.from('members').delete().eq('campaign_id', c).eq('user_id', world.outsider.id).select('user_id'));
    }
  });

  // Last: it deletes accounts.
  it("keeps a deleted player's ballot where nobody reads it, and the vote ends without them", async () => {
    const id = await runOut();
    // A standing player's link can't be emptied by hand.
    expect((await world.admin.from('scene_ballots').update({ player_user_id: null }).eq('vote_id', id).eq('player_user_id', world.playerA.id).select('id')).error).not.toBeNull();
    expect((await world.admin.from('scene_votes').update({ called_by: null }).eq('id', id).select('id')).error).not.toBeNull();

    expect((await world.admin.auth.admin.deleteUser(world.playerA.id)).error).toBeNull();
    expect((await stored('scene_ballots', { vote_id: id })).map((b) => [b.player_user_id, b.choice]).sort()).toEqual([[null, 'yay'], [world.playerB.id, null]].sort());
    for (const person of [world.gm, world.playerB]) expect((must(await person.db.from('scene_ballots').select('choice').eq('vote_id', id)) as Row[]).filter((b) => b.choice !== null)).toEqual([]);
    expect(await ok(world.playerB, endSceneVote, { vote: refOf(id) })).toMatchObject({ result: 'yays' });
    expect(await linesOf(id, 'sceneVote.end')).toMatchObject([{ group_user_ids: [world.playerB.id] }]);
  });
});
