// Votes and secret ballots (M8 of the Scene build, #1660; docs/specs/scene-build.md, SB15; hard rule 5). The first
// scenario is the leak: a ballot is read by its own player alone, never by the GM, in the tables, the reads, the events
// and the log, while the vote is open and once it has ended. The rest: who calls, how it ends, what counts, what an Undo
// may take back, and a split party. The tests set the time; none waits. Every name is invented.
import { expect } from 'vitest';
import { describeEntry, groupEntries } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import type { CharacterRef } from '../../modules/characters/commands.ts';
import { chooseGroup } from '../../modules/expedition/groupPlay.ts';
import { callSceneVote, castSceneBallot, endSceneVote, loadSceneVotes, type SceneVoteChoice, type SceneVoteNow, type SceneVoteRef } from '../../modules/expedition/sceneVotes.ts';
import type { CampaignHandle, CharacterHandle } from './sceneBuilder.ts';
import { leaksIn, logRead, newestLine, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

type Row = Record<string, unknown>;

const MIGRATION = 'supabase/migrations/20261226021545_m8v_1660_votes.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/m8v-1660-votes.test.ts' });
const registry = createAppRegistry();

interface Table {
  campaign: CampaignHandle;
  /** Player A's, the caller. */
  wren: CharacterHandle;
  /** Player B's. */
  ash: CharacterHandle;
}

const refOf = (c: CharacterHandle): CharacterRef => ({ id: c.id, campaignId: c.campaignId, ownerType: 'user', ownerUserId: c.ownerId, approval: 'approved', archived: false });

/** A campaign with Wren (Player A's, the caller) and Ash (Player B's). */
async function atTheTable(ctx: ScenarioContext): Promise<Table> {
  // The caller is a character of the campaign, so the setting names an id made for it here.
  const callerId = crypto.randomUUID();
  const campaign = await ctx.build.campaign({ settings: { caller: callerId } });
  const wren = await ctx.build.character(campaign, { owner: 'playerA', id: callerId, name: 'Wren of the Lantern Wardens' });
  const ash = await ctx.build.character(campaign, { owner: 'playerB', name: 'Ash of the Reedmouth' });
  return { campaign, wren, ash };
}
const call = (ctx: ScenarioContext, t: Table) => ctx.as('playerA', callSceneVote, { campaignId: t.campaign.id, caller: refOf(t.wren) });
const cast = (ctx: ScenarioContext, who: Who, vote: SceneVoteRef, choice: SceneVoteChoice) => ctx.as(who, castSceneBallot, { vote: { id: vote.id, campaignId: vote.campaignId }, choice });
const end = (ctx: ScenarioContext, who: Who, vote: SceneVoteRef) => ctx.as(who, endSceneVote, { vote: { id: vote.id, campaignId: vote.campaignId } });
const votes = async (ctx: ScenarioContext, who: Who, t: Table): Promise<SceneVoteNow[]> => (await ctx.read(who, (db) => loadSceneVotes(db, t.campaign.id))) ?? [];
const mine = async (ctx: ScenarioContext, who: Who, t: Table) => (await votes(ctx, who, t)).map((v) => v.myChoice);
const lines = async (ctx: ScenarioContext, who: Who, t: Table) => (await logRead(ctx, who, t.campaign.id)).events.filter((e) => ['scene_votes', 'scene_ballots'].includes(e.targetTable));

/** Everything a person's device can get of the votes: the two tables asked directly, the read, the events and the log. */
async function everything(ctx: ScenarioContext, who: Who, t: Table): Promise<{ ballots: Row[]; votes: Row[]; all: string }> {
  const raw = await ctx.read(who, async (db: Db) => ({
    ballots: ((await db.from('scene_ballots').select('*').eq('campaign_id', t.campaign.id)).data ?? []) as Row[],
    votes: ((await db.from('scene_votes').select('*').eq('campaign_id', t.campaign.id)).data ?? []) as Row[],
    // The clock goes on between two reads, so its seconds are left out.
    now: ((await loadSceneVotes(db, t.campaign.id)) ?? []).map((v) => ({ ...v, secondsLeft: null })),
    events: (await db.from('events').select('*').eq('campaign_id', t.campaign.id).order('seq')).data,
  }));
  return { ...raw, all: readText(raw) + (await logRead(ctx, who, t.campaign.id)).all };
}

export const scenarios: Scenario[] = [
  {
    says: "a ballot is read by its own player alone, never by the GM or another player: in the tables, the read, the events and the log, before and after the vote's end, and nothing another person can read changes when one is given",
    mirrors: mirrors('the policies of public.scene_ballots and public.scene_votes, public.cast_scene_ballot and private.finish_scene_vote'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      const vote = await call(ctx, t);
      const others = ['gm', 'playerB', 'outsider'] as const;
      const before: string[] = [];
      for (const who of others) before.push((await everything(ctx, who, t)).all);

      // Player A changes their ballot to the one word no rule of the app says for them.
      await cast(ctx, 'playerA', vote, 'abstain');
      expect(await mine(ctx, 'playerA', t), `their own, to Player A (${ctx.side})`).toEqual(['abstain']);
      for (const [i, who] of others.entries()) expect((await everything(ctx, who, t)).all, `${who}'s reads, unmoved by a ballot (${ctx.side})`).toBe(before[i]);

      await cast(ctx, 'playerB', vote, 'yay');
      for (const who of others) {
        const read = await everything(ctx, who, t);
        expect(leaksIn(read.all, ['abstain']), `Player A's ballot, read by ${who} (${ctx.side})`).toEqual([]);
        expect(read.ballots.map((b) => b.player_user_id), `the ballots ${who} reads (${ctx.side})`).toEqual(who === 'playerB' ? [ctx.who('playerB').userId] : []);
      }
      // The end's line names nobody: the last ballot's own request ended the vote.
      const kept = await ctx.stored('events', { campaign_id: t.campaign.id, target_table: 'scene_votes' });
      expect(kept.map((e) => [e.type, e.actor_user_id, e.request_id === null]).sort(), `the lines kept (${ctx.side})`).toEqual([
        ['sceneVote.call', ctx.who('playerA').userId, false],
        ['sceneVote.end', null, true],
      ]);
      expect(await ctx.stored('events', { campaign_id: t.campaign.id, target_table: 'scene_ballots' }), `no event of a ballot (${ctx.side})`).toEqual([]);
      expect((await votes(ctx, 'gm', t)).map((v) => [v.result, v.myChoice]), `what the GM reads (${ctx.side})`).toEqual([['yays', null]]);
    },
  },
  {
    says: "a player who is not the party's caller calls a vote for their own character's group (#2495), with Yay theirs from the start; the caller has a ballot like anyone; it is the one who called who takes the call back",
    mirrors: { rule: 'public.call_scene_vote in supabase/migrations/20270102000560_votes_2495_any_player_calls.sql', test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/m8v-1660-votes.test.ts' },
    async run(ctx) {
      const t = await atTheTable(ctx);
      const byAsh = { campaignId: t.campaign.id, caller: refOf(t.ash) };
      const vote = await ctx.as('playerB', callSceneVote, byAsh);
      expect((await votes(ctx, 'playerB', t))[0], `Player B's own (${ctx.side})`).toMatchObject({ id: vote.id, myChoice: 'yay', calledBy: ctx.who('playerB').userId, group: 1 });
      expect(await mine(ctx, 'playerA', t), `the caller, not voted yet (${ctx.side})`).toEqual([null]);
      await expect(call(ctx, t), `one at a time, the caller's too (${ctx.side})`).rejects.toThrow('A vote is open already.');
      const called = await newestLine(ctx, { campaignId: t.campaign.id, table: 'scene_votes', id: vote.id }, 'sceneVote.call');
      for (const who of ['playerA', 'gm'] as const) await expect(ctx.undo(who, { campaignId: t.campaign.id, eventId: called }), `${who} (${ctx.side})`).rejects.toThrow();
      await ctx.undo('playerB', { campaignId: t.campaign.id, eventId: called });
      expect(await votes(ctx, 'playerA', t)).toEqual([]);

      // In a split party the vote is the group's of the one who calls.
      await ctx.as('playerB', chooseGroup, { character: { id: t.ash.id, campaignId: t.campaign.id, ownerUserId: t.ash.ownerId }, group: null });
      const alone = await ctx.as('playerB', callSceneVote, byAsh);
      expect([alone.group, alone.result], `Ash's own group, with nobody else to ask (${ctx.side})`).toEqual([2, 'yays']);
      expect(await votes(ctx, 'playerA', t)).toEqual([]);
    },
  },
  {
    says: "a vote is called by a player as their own character, never the GM, one at a time; their ballot is Yay from the start, a ballot changes until the end, and the last one ends the vote",
    mirrors: mirrors('public.call_scene_vote and public.cast_scene_ballot'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      await ctx.refused('playerB', callSceneVote, { campaignId: t.campaign.id, caller: refOf(t.wren) });
      await ctx.refused('gm', callSceneVote, { campaignId: t.campaign.id, caller: refOf(t.wren) });
      const vote = await call(ctx, t);
      expect(vote.result).toBeNull();
      const [open] = await votes(ctx, 'playerA', t);
      expect(open, `the caller's (${ctx.side})`).toMatchObject({ id: vote.id, result: null, myChoice: 'yay', calledBy: ctx.who('playerA').userId, group: 1 });
      expect(open!.secondsLeft).toBeGreaterThan(150);
      expect(open!.secondsLeft).toBeLessThanOrEqual(180);
      expect(await mine(ctx, 'playerB', t), `Player B, not voted yet (${ctx.side})`).toEqual([null]);
      await expect(call(ctx, t), `a second vote (${ctx.side})`).rejects.toThrow('A vote is open already.');

      await ctx.refused('gm', castSceneBallot, { vote, choice: 'yay' });
      await ctx.refused('outsider', castSceneBallot, { vote, choice: 'yay' });
      expect((await cast(ctx, 'playerA', vote, 'nay')).result).toBeNull();
      expect((await cast(ctx, 'playerA', vote, 'yay')).result).toBeNull();
      expect((await cast(ctx, 'playerA', vote, 'nay')).result).toBeNull();
      expect((await cast(ctx, 'playerB', vote, 'abstain')).result, `the last ballot ends it (${ctx.side})`).toBe('nays');
      await expect(cast(ctx, 'playerA', vote, 'yay'), `a ballot after the end (${ctx.side})`).rejects.toThrow('That vote has ended.');
      expect(await mine(ctx, 'playerA', t)).toEqual(['nay']);
      expect((await call(ctx, t)).id, `another vote, once it is over (${ctx.side})`).not.toBe(vote.id);
    },
  },
  {
    says: 'more yays than nays pass, fewer fail, as many tie; abstain and no ballot count for neither side',
    mirrors: mirrors('private.finish_scene_vote'),
    async run(ctx) {
      const cases = [
        ['yay', 'nay', 'tie'],
        ['abstain', 'nay', 'nays'],
        ['yay', 'abstain', 'yays'],
        ['yay', null, 'yays'],
        [null, 'nay', 'nays'],
        ['abstain', null, 'tie'],
        ['yay', 'yay', 'yays'],
        ['nay', 'nay', 'nays'],
      ] as const;
      for (const [a, b, result] of cases) {
        const t = await atTheTable(ctx);
        const vote = await ctx.build.vote(t.wren, { secondsLeft: -60, ballots: { playerA: a, playerB: b } });
        expect((await end(ctx, 'playerB', vote)).result, `${a} and ${b} (${ctx.side})`).toBe(result);
      }
    },
  },
  {
    says: "a vote ends by the database's clock when a device asks, never before; however many ask there is one result and one line, and a ballot given after its time is refused",
    mirrors: mirrors('public.end_scene_vote, public.cast_scene_ballot and public.call_scene_vote'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      const running = await call(ctx, t);
      for (const who of ['playerA', 'gm'] as const) await expect(end(ctx, who, running), `${who}, too soon (${ctx.side})`).rejects.toThrow("The vote isn't over yet.");
      expect((await votes(ctx, 'gm', t))[0]!.result).toBeNull();

      const late = await atTheTable(ctx);
      const vote = await ctx.build.vote(late.wren, { secondsLeft: -60, ballots: { playerA: 'yay', playerB: null } });
      expect((await votes(ctx, 'playerB', late))[0], `run out, not ended yet (${ctx.side})`).toMatchObject({ secondsLeft: 0, result: null });
      await expect(cast(ctx, 'playerB', vote, 'nay'), `a late ballot (${ctx.side})`).rejects.toThrow('That vote has ended.');
      expect(await mine(ctx, 'playerB', late)).toEqual([null]);
      await ctx.refused('outsider', endSceneVote, { vote });
      for (const who of ['gm', 'playerB', 'playerA', 'gm'] as const) expect((await end(ctx, who, vote)).result, `${who} asks (${ctx.side})`).toBe('yays');
      expect(await ctx.stored('events', { campaign_id: late.campaign.id, type: 'sceneVote.end' }), `one line (${ctx.side})`).toHaveLength(1);

      // Nobody's device was there at 0:00: the caller's next call ends it first.
      const left = await atTheTable(ctx);
      const forgotten = await ctx.build.vote(left.wren, { secondsLeft: -60, ballots: { playerA: 'nay', playerB: null } });
      const next = await call(ctx, left);
      expect(await ctx.stored('scene_votes', { id: forgotten.id })).toMatchObject([{ state: 'ended', result: 'nays' }]);
      expect((await votes(ctx, 'playerB', left)).map((v) => [v.id, v.result]), `the newest is read (${ctx.side})`).toEqual([[next.id, null]]);
    },
  },
  {
    says: 'the log says who called the vote and the result, to the GM and those who vote in it',
    mirrors: mirrors('private.log_audience_scene_votes and private.finish_scene_vote'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      await cast(ctx, 'playerB', await call(ctx, t), 'nay');
      for (const who of ['gm', 'playerA', 'playerB'] as const) {
        const read = (await lines(ctx, who, t)).sort((x, y) => x.seq - y.seq);
        const words = read.map((e) => describeEntry(groupEntries([e])[0]!, { me: ctx.who(who).userId, people: new Map([[ctx.who('playerA').userId, 'Sam']]) } as never, registry));
        expect(words, `read by ${who} (${ctx.side})`).toEqual([who === 'playerA' ? 'You called a vote.' : 'Sam called a vote.', 'The vote ended. Tie. All smoke, no fire.']);
        expect(read.map((e) => e.level)).toEqual(['simple', 'simple']);
      }
      expect(await lines(ctx, 'outsider', t)).toEqual([]);
    },
  },
  {
    says: "the caller alone takes a call back, only while the vote is open; the GM can't end a vote by an Undo, and nobody undoes a result",
    mirrors: mirrors('private.scene_vote_rules'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      const vote = await call(ctx, t);
      const line = (id: string, type: string) => newestLine(ctx, { campaignId: t.campaign.id, table: 'scene_votes', id }, type);
      const undo = (who: Who, eventId: string) => ctx.undo(who, { campaignId: t.campaign.id, eventId });
      const called = await line(vote.id, 'sceneVote.call');
      for (const who of ['gm', 'playerB', 'outsider'] as const) await expect(undo(who, called), `${who} (${ctx.side})`).rejects.toThrow();
      expect((await votes(ctx, 'playerB', t)).map((v) => v.id)).toEqual([vote.id]);

      await cast(ctx, 'playerA', vote, 'abstain');
      await undo('playerA', called);
      for (const who of ['gm', 'playerA', 'playerB'] as const) expect(await votes(ctx, who, t), `taken back, read by ${who} (${ctx.side})`).toEqual([]);
      for (const who of ['gm', 'playerB'] as const) expect(leaksIn((await everything(ctx, who, t)).all, ['abstain']), `nor does the Undo tell a ballot (${ctx.side})`).toEqual([]);
      await expect(cast(ctx, 'playerB', vote, 'yay')).rejects.toThrow('That vote has ended.');
      await expect(undo('playerA', called), `twice (${ctx.side})`).rejects.toThrow();

      // A new vote; once it has ended, neither its call nor its result goes back.
      const next = await call(ctx, t);
      await cast(ctx, 'playerB', next, 'nay');
      for (const who of ['gm', 'playerA', 'playerB'] as const) {
        for (const type of ['sceneVote.call', 'sceneVote.end']) await expect(undo(who, await line(next.id, type)), `${who} undoing ${type} (${ctx.side})`).rejects.toThrow();
      }
      expect(await ctx.stored('scene_votes', { id: next.id })).toMatchObject([{ state: 'ended', result: 'tie', undone: false }]);
    },
  },
  {
    says: "a vote is the caller's group's: a player of another group finds nothing of it, and a caller alone in theirs has voted",
    mirrors: mirrors('private.scene_voters and the policy of public.scene_votes'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      // Called together, then Ash leaves: she votes in it still, and it waits for her.
      const together = await call(ctx, t);
      await ctx.as('playerB', chooseGroup, { character: { id: t.ash.id, campaignId: t.campaign.id, ownerUserId: t.ash.ownerId }, group: null });
      expect((await cast(ctx, 'playerB', together, 'nay')).result).toBe('tie');

      const alone = await call(ctx, t);
      expect(alone.result, `nobody else to ask (${ctx.side})`).toBe('yays');
      expect((await votes(ctx, 'playerA', t)).map((v) => v.id)).toEqual([alone.id]);
      expect((await votes(ctx, 'playerB', t)).map((v) => v.id), `Ash's player reads the one they voted in (${ctx.side})`).toEqual([together.id]);
      const read = await everything(ctx, 'playerB', t);
      expect(leaksIn(read.all, [alone.id]), `nothing of the other group's vote (${ctx.side})`).toEqual([]);
      await ctx.refused('playerB', castSceneBallot, { vote: alone, choice: 'nay' });
      await ctx.refused('playerB', endSceneVote, { vote: alone });
    },
  },
];
