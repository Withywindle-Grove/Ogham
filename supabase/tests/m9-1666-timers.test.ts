// M9 of the Scene build (#1666; migration 20261224030000_m9_1666_timers.sql): the GM's timer, a vote's pause and a vote's
// length. The rules a GM and a player meet through the app are the shared scenarios' (src/testing/scenarios/timers.scenario.ts,
// run on this database by scenarios.test.ts). Here: what only the real database can answer. A local stack or the TEST
// project; invented names. No test waits: a timer whose time is up is written so.
//   Purpose:
//   1. Nobody writes the timer directly, the GM neither, and the functions' inner parts can't be called by a signed-in
//      person. Someone outside the campaign reads nothing of it.
//   2. A timer whose time is up reads 0 seconds, can't be paused, isn't taken off by a stop, and gives way to a new one.
//   3. Two starts at once make one timer; a start sent twice (a retry) is one start and no refusal.
//   4. A pause and the last ballot at once: the vote ends once, with its result, whichever comes first.
//   5. A vote holds an end time or the seconds left, never both and never neither.
//   6. In a retired campaign the GM changes nothing, and the timer is still read.
//   7. No timer command can be undone, by the toast's door or the log's.
//   8. A timer's change and a vote's pause tell the campaign's devices to read again.
//   9. The votes' read, dropped and made again for a vote's length, keeps its limits: nobody signed out calls it, a member
//      with no ballot in the vote and an outsider read nothing, and the GM reads no ballot. Nobody changes a length.
import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type Command, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { castSceneBallot } from '../../src/modules/expedition/sceneVotes.ts';
import { goOnTimer, loadCampaignTimer, pauseTimer, setVoteLength, startTimer, stopTimer } from '../../src/modules/expedition/timers.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
let world: World;
let c = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
const run = async <I, T, O>(person: Person, command: Command<I, T, O>, input: I, requestId?: string) => runCommand(registry, asDb(person), await userOf(person), command, input, requestId ? { requestId } : undefined);
const stored = async (table: string, match: Row = {}) => must(await world.admin.from(table).select('*').match({ campaign_id: c, ...match })) as Row[];
const from = (seconds: number) => new Date(Date.now() + seconds * 1000).toISOString();
const put = async (row: Row) => (must(await world.admin.from('campaign_timers').insert({ campaign_id: c, ...row }).select('id').single()) as { id: string }).id;
/** An open vote of both players, Player B's ballot still to come. */
async function openVote(): Promise<{ id: string; campaignId: string }> {
  const id = (must(await world.admin.from('scene_votes').insert({ campaign_id: c, called_by: world.playerA.id, ends_at: from(180) }).select('id').single()) as { id: string }).id;
  const ballot = (person: Person, choice: string | null) => ({ vote_id: id, campaign_id: c, player_user_id: person.id, choice });
  must(await world.admin.from('scene_ballots').insert([ballot(world.playerA, 'yay'), ballot(world.playerB, null)]).select('id'));
  return { id, campaignId: c };
}

beforeAll(async () => {
  world = await buildWorld();
  c = world.campaignId;
}, 120_000);

// Each test starts with no timer and no vote.
beforeEach(async () => {
  for (const table of ['scene_votes', 'campaign_timers']) must(await world.admin.from(table).delete().eq('campaign_id', c).select('id'));
});

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe("the GM's timer and a vote's pause, in the database", () => {
  it('takes no direct write from anyone signed in, and keeps its inner functions to itself', async () => {
    const id = await put({ ends_at: from(300) });
    const vote = await openVote();
    for (const person of [world.gm, world.playerA, world.outsider]) {
      const code = async (asking: PromiseLike<{ error: { code?: string } | null }>) => (await asking).error?.code;
      expect(await code(person.db.from('campaign_timers').insert({ campaign_id: world.campaignId, minutes: 9 }).select('id'))).toBe('42501');
      expect(await code(person.db.from('campaign_timers').update({ minutes: 9 }).eq('id', id).select('id'))).toBe('42501');
      expect(await code(person.db.from('campaign_timers').delete().eq('id', id).select('id'))).toBe('42501');
      for (const inner of ['gm_timer', 'set_vote_pause', 'log_vote_pause', 'scene_vote_seconds']) expect((await person.db.rpc(inner, {})).error, inner).not.toBeNull();
      await person.db.from('scene_votes').update({ paused_seconds: 5, ends_at: null }).eq('id', vote.id).select('id');
    }
    expect(await stored('campaign_timers')).toMatchObject([{ id, minutes: 5, paused_seconds: null }]);
    expect(await stored('scene_votes')).toMatchObject([{ paused_seconds: null }]);
    expect(must(await world.outsider.db.from('campaign_timers').select('id'))).toEqual([]);
    expect(must(await world.outsider.db.rpc('campaign_timer_now', { campaign: c }))).toEqual([]);
    // Another campaign's GM is nobody here, and a vote that isn't there is nobody's.
    for (const [name, args] of [['pause_timer', { campaign: c }], ['pause_scene_vote', { vote: vote.id }], ['go_on_scene_vote', { vote: crypto.randomUUID() }]] as const) expect((await world.outsider.db.rpc(name, args)).error?.code, name).toBe('42501');
    expect((await world.gm.db.rpc('pause_scene_vote', { vote: crypto.randomUUID() })).error?.code).toBe('42501');
  });

  it('keeps a timer whose time is up until the next start', async () => {
    await put({ minutes: 2, ends_at: from(-60) });
    const upAt = (await loadCampaignTimer(asDb(world.playerA), c))!.timer!;
    expect(upAt).toMatchObject({ secondsLeft: 0, endsAt: expect.any(String) as string });
    for (const command of [pauseTimer, goOnTimer]) expect(await run(world.gm, command, { campaignId: c, vote: null })).toMatchObject({ ok: false, message: 'No timer is running.' });
    expect((await run(world.gm, stopTimer, { campaignId: c })).ok).toBe(true);
    expect((await loadCampaignTimer(asDb(world.playerA), c))!.timer).toEqual(upAt);
    expect((await run(world.gm, startTimer, { campaignId: c, minutes: 10 })).ok).toBe(true);
    expect((await loadCampaignTimer(asDb(world.playerA), c))!.timer!.secondsLeft).toBeGreaterThan(500);
  });

  it('makes one timer of two starts at once, and of a start sent twice', async () => {
    const both = await Promise.all([1, 2].map(() => run(world.gm, startTimer, { campaignId: c, minutes: 5 })));
    expect(both.filter((r) => r.ok)).toHaveLength(1);
    expect(both.find((r) => !r.ok)).toMatchObject({ message: 'A timer is running. Stop it first.' });
    expect(await stored('campaign_timers')).toHaveLength(1);

    expect((await run(world.gm, stopTimer, { campaignId: c })).ok).toBe(true);
    const requestId = crypto.randomUUID();
    for (const again of [1, 2]) expect((await run(world.gm, startTimer, { campaignId: c, minutes: 5 }, requestId)).ok, `time ${again}`).toBe(true);
    expect(await stored('events', { request_id: requestId })).toMatchObject([{ type: 'timer.start', audience: 'gm', level: 'verbose' }]);
  });

  it('ends a vote once when a pause and the last ballot come together', async () => {
    const vote = await openVote();
    const [paused, voted] = await Promise.all([run(world.gm, pauseTimer, { campaignId: c, vote }), run(world.playerB, castSceneBallot, { vote, choice: 'nay' })]);
    expect(voted.ok).toBe(true);
    if (!paused.ok) expect(paused.message).toBe('That vote has ended.');
    expect(await stored('scene_votes')).toMatchObject([{ state: 'ended', result: 'tie' }]);
    expect(await stored('events', { target_id: vote.id, type: 'sceneVote.end' })).toHaveLength(1);
  });

  it('holds an end time or the seconds left, never both and never neither', async () => {
    const vote = await openVote();
    for (const row of [{ paused_seconds: 60 }, { ends_at: null }]) expect((await world.admin.from('scene_votes').update(row).eq('id', vote.id).select('id')).error?.code).toBe('23514');
    await put({ ends_at: from(60) });
    expect((await world.admin.from('campaign_timers').update({ paused_seconds: 60 }).eq('campaign_id', c).select('id')).error?.code).toBe('23514');
  });

  it('changes nothing in a retired campaign, and still reads the timer', async () => {
    await put({ paused_seconds: 90 });
    const vote = await openVote();
    must(await world.admin.from('campaigns').update({ retired_at: new Date().toISOString() }).eq('id', c).select('id'));
    try {
      const tried = [
        await run(world.gm, goOnTimer, { campaignId: c, vote: null }),
        await run(world.gm, stopTimer, { campaignId: c }),
        await run(world.gm, setVoteLength, { campaignId: c, minutes: 9 }),
        await run(world.gm, pauseTimer, { campaignId: c, vote }),
      ];
      expect(tried.map((r) => r.ok)).toEqual([false, false, false, false]);
      expect(await loadCampaignTimer(asDb(world.playerA), c)).toEqual({ minutes: 5, voteMinutes: 3, timer: { endsAt: null, secondsLeft: 90 } });
    } finally {
      must(await world.admin.from('campaigns').update({ retired_at: null }).eq('id', c).select('id'));
    }
  });

  it('refuses the Undo of every timer command, by both doors', async () => {
    const vote = await openVote();
    const steps: [string, () => Promise<{ ok: boolean }>][] = [
      ['timer.start', () => run(world.gm, startTimer, { campaignId: c, minutes: 5 })],
      ['timer.pause', () => run(world.gm, pauseTimer, { campaignId: c, vote: null })],
      ['timer.goOn', () => run(world.gm, goOnTimer, { campaignId: c, vote: null })],
      ['timer.stop', () => run(world.gm, stopTimer, { campaignId: c })],
      ['timer.setVoteLength', () => run(world.gm, setVoteLength, { campaignId: c, minutes: 9 })],
      ['timer.pause', () => run(world.gm, pauseTimer, { campaignId: c, vote })],
    ];
    for (const [type, step] of steps) {
      expect((await step()).ok, type).toBe(true);
      const before = [await stored('campaign_timers'), await stored('scene_votes')];
      const line = (await stored('events', { type })).sort((a, b) => Number(b.seq) - Number(a.seq))[0]!;
      expect((await run(world.gm, undoChange, { campaignId: c, eventId: String(line.id), authorUserId: world.gm.id })).ok, type).toBe(false);
      expect((await world.gm.db.rpc('undo_request', { event_id: line.id })).error, type).not.toBeNull();
      expect([await stored('campaign_timers'), await stored('scene_votes')], type).toEqual(before);
    }
  });

  it("keeps the limits of the votes' read, and a vote's length as it was called", async () => {
    const vote = await openVote();
    const now = async (db: { rpc: Person['db']['rpc'] }) => db.rpc('scene_votes_now', { campaign: c });
    const signedOut = createClient(world.project.url, world.project.publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
    expect((await now(signedOut as unknown as Person['db'])).error?.code).toBe('42501');
    expect(must(await now(world.outsider.db))).toEqual([]);
    must(await world.admin.from('members').insert({ campaign_id: c, user_id: world.outsider.id, base_role: 'player' }).select('user_id'));
    try {
      expect(must(await now(world.outsider.db)), 'a member with no ballot in it').toEqual([]);
    } finally {
      must(await world.admin.from('members').delete().eq('campaign_id', c).eq('user_id', world.outsider.id).select('user_id'));
    }
    expect(must(await now(world.gm.db))).toMatchObject([{ vote_id: vote.id, length_seconds: 180, my_choice: null }]);
    expect(must(await now(world.playerA.db))).toMatchObject([{ vote_id: vote.id, length_seconds: 180, my_choice: 'yay' }]);
    expect((await world.admin.from('scene_votes').update({ length_seconds: 600 }).eq('id', vote.id).select('id')).error?.message).toBe("That can't be changed.");
  });

  it("moves the campaign's tick for a timer and for a vote's pause", async () => {
    const tick = async () => Number((must(await world.admin.from('campaign_ticks').select('tick').eq('campaign_id', c).is('user_id', null).single()) as { tick: number }).tick);
    const vote = await openVote();
    let before = await tick();
    for (const step of [() => run(world.gm, startTimer, { campaignId: c, minutes: 5 }), () => run(world.gm, pauseTimer, { campaignId: c, vote: null }), () => run(world.gm, pauseTimer, { campaignId: c, vote })]) {
      expect((await step()).ok).toBe(true);
      const now = await tick();
      expect(now).toBeGreaterThan(before);
      before = now;
    }
  });
});
