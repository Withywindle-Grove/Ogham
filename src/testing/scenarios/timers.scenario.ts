// The GM's timer, the pause of a vote and a vote's length (M9 of the Scene build, #1666; docs/specs/scene-build.md, SB19).
// The tests set the time by the length and by a vote written with little time left; none waits. Every name is invented.
import { expect } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand, type Command } from '../../core/commands.ts';
import type { CharacterRef } from '../../modules/characters/commands.ts';
import { callSceneVote, castSceneBallot, endSceneVote, loadSceneVotes, type SceneVoteChoice, type SceneVoteRef } from '../../modules/expedition/sceneVotes.ts';
import { goOnTimer, loadCampaignTimer, pauseTimer, setVoteLength, startTimer, stopTimer } from '../../modules/expedition/timers.ts';
import type { CampaignHandle, CharacterHandle } from './sceneBuilder.ts';
import { logRead, newestLine, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20261224030000_m9_1666_timers.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/m9-1666-timers.test.ts' });

const registry = createAppRegistry();

interface Table {
  campaign: CampaignHandle;
  /** Player A's, the caller. */
  wren: CharacterHandle;
}

/** A campaign with Wren (Player A's, the caller) and Ash (Player B's). */
async function atTheTable(ctx: ScenarioContext): Promise<Table> {
  const callerId = crypto.randomUUID();
  const campaign = await ctx.build.campaign({ settings: { caller: callerId } });
  const wren = await ctx.build.character(campaign, { owner: 'playerA', id: callerId, name: 'Wren of the Lantern Wardens' });
  await ctx.build.character(campaign, { owner: 'playerB', name: 'Ash of the Reedmouth' });
  return { campaign, wren };
}
const refOf = (c: CharacterHandle): CharacterRef => ({ id: c.id, campaignId: c.campaignId, ownerType: 'user', ownerUserId: c.ownerId, approval: 'approved', archived: false });
const call = (ctx: ScenarioContext, t: Table) => ctx.as('playerA', callSceneVote, { campaignId: t.campaign.id, caller: refOf(t.wren) });
const cast = (ctx: ScenarioContext, who: Who, vote: SceneVoteRef, choice: SceneVoteChoice) => ctx.as(who, castSceneBallot, { vote, choice });
const start = (ctx: ScenarioContext, t: Table, minutes: number) => ctx.as('gm', startTimer, { campaignId: t.campaign.id, minutes });
const pause = (ctx: ScenarioContext, t: Table, vote: SceneVoteRef | null = null) => ctx.as('gm', pauseTimer, { campaignId: t.campaign.id, vote });
const goOn = (ctx: ScenarioContext, t: Table, vote: SceneVoteRef | null = null) => ctx.as('gm', goOnTimer, { campaignId: t.campaign.id, vote });
const stop = (ctx: ScenarioContext, t: Table) => ctx.as('gm', stopTimer, { campaignId: t.campaign.id });
const timer = (ctx: ScenarioContext, who: Who, t: Table) => ctx.read(who, (db) => loadCampaignTimer(db, t.campaign.id));
const newest = async (ctx: ScenarioContext, who: Who, t: Table) => ((await ctx.read(who, (db) => loadSceneVotes(db, t.campaign.id))) ?? [])[0]!;
/** About this many seconds: the time a slow run takes is let through, never more than asked. */
const about = (left: number | undefined, seconds: number) => {
  expect(left).toBeLessThanOrEqual(seconds);
  expect(left).toBeGreaterThan(seconds - 30);
};

export const scenarios: Scenario[] = [
  {
    says: "the GM starts, pauses, goes on with and stops one timer, which every member reads and no player changes; it keeps its length for the next time",
    mirrors: mirrors('public.start_timer, public.pause_timer, public.go_on_timer, public.stop_timer and public.campaign_timer_now'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      const campaignId = t.campaign.id;
      expect(await timer(ctx, 'playerB', t), `before any (${ctx.side})`).toEqual({ minutes: 5, voteMinutes: 3, timer: null });
      await expect(pause(ctx, t)).rejects.toThrow('No timer is running.');
      await expect(goOn(ctx, t)).rejects.toThrow('No timer is running.');
      await stop(ctx, t);

      await start(ctx, t, 7);
      for (const who of ['gm', 'playerA', 'playerB'] as const) {
        const read = await timer(ctx, who, t);
        expect(read, `read by ${who} (${ctx.side})`).toMatchObject({ minutes: 7, timer: { endsAt: expect.any(String) as string } });
        about(read!.timer!.secondsLeft, 420);
      }
      expect(await timer(ctx, 'outsider', t), `an outsider (${ctx.side})`).toBeNull();
      await expect(start(ctx, t, 2), `a second one (${ctx.side})`).rejects.toThrow('A timer is running. Stop it first.');

      // Every command, by everyone but the GM; the timer is as it was.
      for (const who of ['playerA', 'outsider'] as const) {
        await ctx.refused(who, startTimer, { campaignId, minutes: 2 });
        await ctx.refused(who, pauseTimer, { campaignId, vote: null });
        await ctx.refused(who, goOnTimer, { campaignId, vote: null });
        await ctx.refused(who, stopTimer, { campaignId });
        await ctx.refused(who, setVoteLength, { campaignId, minutes: 2 });
      }
      expect((await timer(ctx, 'gm', t))!.timer!.endsAt).not.toBeNull();

      await pause(ctx, t);
      const held = await timer(ctx, 'playerA', t);
      expect(held!.timer!.endsAt, `paused (${ctx.side})`).toBeNull();
      about(held!.timer!.secondsLeft, 420);
      await expect(start(ctx, t, 2), `while it is paused (${ctx.side})`).rejects.toThrow('A timer is running. Stop it first.');
      await pause(ctx, t);
      expect(await timer(ctx, 'playerA', t), `paused twice, read later: it stands still (${ctx.side})`).toEqual(held);

      await goOn(ctx, t);
      await goOn(ctx, t);
      const on = await timer(ctx, 'playerB', t);
      expect(on!.timer!.endsAt).not.toBeNull();
      about(on!.timer!.secondsLeft, held!.timer!.secondsLeft);

      await stop(ctx, t);
      expect(await timer(ctx, 'playerB', t), `stopped (${ctx.side})`).toEqual({ minutes: 7, voteMinutes: 3, timer: null });
      await start(ctx, t, 1);
      await pause(ctx, t);
      await stop(ctx, t);
      expect(await timer(ctx, 'playerB', t), `stopped while paused (${ctx.side})`).toEqual({ minutes: 1, voteMinutes: 3, timer: null });
    },
  },
  {
    says: 'a timer and a vote last whole minutes from 1 to 60, and a new vote length counts from the next vote; each vote keeps the length it was called with',
    mirrors: mirrors('public.start_timer, public.set_vote_minutes, private.scene_vote_seconds, public.call_scene_vote and public.scene_votes_now'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      const campaignId = t.campaign.id;
      for (const minutes of [0, 61, -1]) {
        await expect(start(ctx, t, minutes), `${minutes} (${ctx.side})`).rejects.toThrow('A timer lasts from 1 to 60 minutes.');
        await expect(ctx.as('gm', setVoteLength, { campaignId, minutes }), `${minutes} (${ctx.side})`).rejects.toThrow('A vote lasts from 1 to 60 minutes.');
      }
      for (const minutes of [2.5, null as unknown as number]) {
        await expect(start(ctx, t, minutes), `${minutes} (${ctx.side})`).rejects.toThrow();
        await expect(ctx.as('gm', setVoteLength, { campaignId, minutes }), `${minutes} (${ctx.side})`).rejects.toThrow();
      }
      expect(await timer(ctx, 'gm', t)).toEqual({ minutes: 5, voteMinutes: 3, timer: null });
      for (const minutes of [1, 60]) {
        await start(ctx, t, minutes);
        about((await timer(ctx, 'gm', t))!.timer!.secondsLeft, minutes * 60);
        await stop(ctx, t);
      }

      const running = await call(ctx, t);
      await ctx.as('gm', setVoteLength, { campaignId, minutes: 60 });
      expect((await timer(ctx, 'playerA', t))!.voteMinutes).toBe(60);
      about((await newest(ctx, 'playerA', t)).secondsLeft, 180);
      // A vote keeps the length it was called with: through a new length, a pause and its end.
      const lengths = async () => [await newest(ctx, 'playerA', t), await newest(ctx, 'gm', t)].map((v) => v.lengthSeconds);
      expect(await lengths(), `after a new length (${ctx.side})`).toEqual([180, 180]);
      await pause(ctx, t, running);
      expect(await lengths(), `paused (${ctx.side})`).toEqual([180, 180]);
      await goOn(ctx, t, running);
      await cast(ctx, 'playerB', running, 'nay');
      expect(await lengths(), `ended (${ctx.side})`).toEqual([180, 180]);
      await call(ctx, t);
      expect(await lengths(), `the next vote (${ctx.side})`).toEqual([3600, 3600]);
      about((await newest(ctx, 'playerA', t)).secondsLeft, 3600);
    },
  },
  {
    says: 'a paused vote keeps the seconds left, however long the pause: no device ends it, no second vote opens, and players still vote; it goes on from there',
    mirrors: mirrors('private.set_vote_pause, public.end_scene_vote, public.call_scene_vote and public.scene_votes_now'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      const campaignId = t.campaign.id;
      const vote = await ctx.build.vote(t.wren, { secondsLeft: 100, ballots: { playerA: 'yay', playerB: null } });
      for (const who of ['playerA', 'playerB', 'outsider'] as const) {
        await ctx.refused(who, pauseTimer, { campaignId, vote });
        await ctx.refused(who, goOnTimer, { campaignId, vote });
      }
      await goOn(ctx, t, vote);
      await pause(ctx, t, vote);
      const held = await newest(ctx, 'playerB', t);
      expect(held, `paused (${ctx.side})`).toMatchObject({ id: vote.id, endsAt: null, result: null });
      about(held.secondsLeft, 100);
      // It holds no end time at all, so a pause longer than the time left reads and does the same as a short one.
      expect(await ctx.stored('scene_votes', { id: vote.id })).toMatchObject([{ ends_at: null, paused_seconds: held.secondsLeft, state: 'open' }]);
      await pause(ctx, t, vote);
      for (const who of ['gm', 'playerA', 'playerB'] as const) {
        expect((await newest(ctx, who, t)).secondsLeft, `it stands still for ${who} (${ctx.side})`).toBe(held.secondsLeft);
        await expect(ctx.as(who, endSceneVote, { vote }), `${who} asks for its end (${ctx.side})`).rejects.toThrow("The vote isn't over yet.");
      }
      await expect(call(ctx, t), `a second vote (${ctx.side})`).rejects.toThrow('A vote is open already.');
      expect((await cast(ctx, 'playerA', vote, 'nay')).result, `a ballot changed while it is paused (${ctx.side})`).toBeNull();

      await goOn(ctx, t, vote);
      const on = await newest(ctx, 'playerA', t);
      expect(on).toMatchObject({ result: null, myChoice: 'nay', endsAt: expect.any(String) as string });
      about(on.secondsLeft, held.secondsLeft);
      expect((await cast(ctx, 'playerB', vote, 'nay')).result).toBe('nays');
      for (const change of [pause, goOn]) await expect(change(ctx, t, vote), `once it has ended (${ctx.side})`).rejects.toThrow('That vote has ended.');
    },
  },
  {
    says: "a paused vote ends when all have voted; one whose time is over can't be paused",
    mirrors: mirrors('private.set_vote_pause and public.scene_votes_now'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      const vote = await call(ctx, t);
      await pause(ctx, t, vote);
      expect((await cast(ctx, 'playerB', vote, 'yay')).result, `the last ballot (${ctx.side})`).toBe('yays');
      expect(await newest(ctx, 'gm', t)).toMatchObject({ result: 'yays', secondsLeft: 0 });
      expect((await call(ctx, t)).id).not.toBe(vote.id);

      const late = await atTheTable(ctx);
      const over = await ctx.build.vote(late.wren, { secondsLeft: -60, ballots: { playerA: 'yay', playerB: null } });
      for (const change of [pause, goOn]) await expect(change(ctx, late, over), `its time is over (${ctx.side})`).rejects.toThrow('That vote has ended.');
      expect((await ctx.as('gm', endSceneVote, { vote: over })).result).toBe('yays');
    },
  },
  {
    says: "each of the GM's timer commands writes one event, which the GM alone reads and nobody undoes; the caller can still take back the call of a vote that was paused",
    mirrors: mirrors('public.logged_commands, private.log_vote_pause, private.scene_vote_rules and the trigger log_change of public.scene_votes'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      const campaignId = t.campaign.id;
      const vote = await call(ctx, t);
      await start(ctx, t, 5);
      await pause(ctx, t);
      await goOn(ctx, t);
      await stop(ctx, t);
      await ctx.as('gm', setVoteLength, { campaignId, minutes: 4 });
      await pause(ctx, t, vote);
      await goOn(ctx, t, vote);
      await pause(ctx, t, vote);
      // None of these changes anything, so none writes an event.
      await pause(ctx, t, vote);
      await stop(ctx, t);
      await ctx.as('gm', setVoteLength, { campaignId, minutes: 4 });

      const of = async (who: Who) => (await logRead(ctx, who, campaignId)).events.filter((e) => e.type.startsWith('timer.')).sort((a, b) => a.seq - b.seq);
      const kept = await of('gm');
      expect(kept.map((e) => e.type), `kept, once each (${ctx.side})`).toEqual(['timer.start', 'timer.pause', 'timer.goOn', 'timer.stop', 'timer.setVoteLength', 'timer.pause', 'timer.goOn', 'timer.pause']);
      for (const who of ['playerA', 'playerB', 'outsider'] as const) expect(await of(who), `read by ${who} (${ctx.side})`).toEqual([]);
      for (const event of kept) for (const who of ['gm', 'playerA'] as const) await expect(ctx.undo(who, { campaignId, eventId: event.id }), `${who} undoes ${event.type} (${ctx.side})`).rejects.toThrow();
      expect((await newest(ctx, 'gm', t)).endsAt, `still paused (${ctx.side})`).toBeNull();

      const called = await newestLine(ctx, { campaignId, table: 'scene_votes', id: vote.id }, 'sceneVote.call');
      await expect(ctx.undo('gm', { campaignId, eventId: called })).rejects.toThrow();
      await ctx.undo('playerA', { campaignId, eventId: called });
      expect(await ctx.read('gm', (db) => loadSceneVotes(db, campaignId)), `taken back (${ctx.side})`).toEqual([]);
      await expect(goOn(ctx, t, vote)).rejects.toThrow('That vote has ended.');
    },
  },
  {
    says: "each of the GM's timer commands counts once: sent again after a lost answer, it changes nothing and writes no event, whatever the GM did since",
    mirrors: mirrors('private.repeated_request, as public.start_timer, public.pause_timer, public.go_on_timer, public.stop_timer, public.set_vote_minutes and private.set_vote_pause ask it'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      const campaignId = t.campaign.id;
      const vote = await call(ctx, t);
      const now = async () => [await ctx.stored('campaign_timers', { campaign_id: campaignId }), await ctx.stored('scene_votes', { id: vote.id }), (await ctx.stored('events', { campaign_id: campaignId })).length];
      /** Sends a command, lets the GM do something else, and sends the same request again. */
      const twice = async <I, T, O>(command: Command<I, T, O>, input: I, since: () => Promise<unknown>) => {
        const requestId = crypto.randomUUID();
        const send = () => ctx.read('gm', (db, user) => runCommand(registry, db, user, command, input, { requestId }));
        expect((await send()).ok, `${command.name} (${ctx.side})`).toBe(true);
        await since();
        const before = await now();
        expect((await send()).ok, `${command.name} again (${ctx.side})`).toBe(true);
        expect(await now(), `${command.name} again changes nothing (${ctx.side})`).toEqual(before);
      };
      await twice(startTimer, { campaignId, minutes: 5 }, () => stop(ctx, t));
      await start(ctx, t, 6);
      await twice(pauseTimer, { campaignId, vote: null }, () => goOn(ctx, t));
      await pause(ctx, t);
      await twice(goOnTimer, { campaignId, vote: null }, () => pause(ctx, t));
      await twice(stopTimer, { campaignId }, () => start(ctx, t, 7));
      await twice(setVoteLength, { campaignId, minutes: 9 }, () => ctx.as('gm', setVoteLength, { campaignId, minutes: 4 }));
      await twice(pauseTimer, { campaignId, vote }, () => goOn(ctx, t, vote));
      await pause(ctx, t, vote);
      await twice(goOnTimer, { campaignId, vote }, () => pause(ctx, t, vote));
    },
  },
];
