// A player whose only character died watches the group it was in (#2685; docs/design/rulings/
// small-scene-changes-2026-12-30.md, ssc-1 to ssc-5; hard rule 5). The leaks come first: what a watcher reads is what the
// group's own player reads, word for word, and nobody else starts to read anything. Then what a watcher never does, the
// votes, and how the watching ends. Who watches which group: watchersLimits.scenario.ts. The world: heron.ts, with Ash as
// the one who lives on. Every name is invented.
import { expect } from 'vitest';
import { applyActivity } from '../../modules/expedition/activityPlay.ts';
import { openCamp } from '../../modules/expedition/campPlay.ts';
import { loadScene } from '../../modules/expedition/play.ts';
import { sendSceneSuggestion } from '../../modules/expedition/sceneSuggestions.ts';
import { callSceneVote, castSceneBallot, endSceneVote, loadSceneVotes } from '../../modules/expedition/sceneVotes.ts';
import { enterLostRoll, forceMarch, loadTravelGroups, setLost, startTravelDay } from '../../modules/expedition/travelPlay.ts';
import { arrive, atTheHeron, everything, type Heron, mappedGate, moveOn, READS, share, show } from './heron.ts';
import type { Row } from './sceneBuilder.ts';
import { leaksIn, logRead, newestLine, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';
import { dies, ownNew, refOf, undoDeath, watches, withoutClock } from './watching.ts';

const MIGRATION = 'supabase/migrations/20270102002220_scene_2685_watchers.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario)' });

/** The parts of the Scene that a group's players read, beside the reads of its place. */
const PARTS = ['campaign_ways_on', 'group_exploration', 'scene_pieces', 'known_places_campaign', 'camps', 'camp_entries', 'travel_groups', 'group_lost', 'marching_orders', 'party_group_members', 'weather_rolls'] as const;
/** What a person reads of the group: every read of its place, the parts of the Scene, and its rows asked directly. */
async function ofTheGroup(ctx: ScenarioContext, who: Who, h: Heron, asPlayer?: Who): Promise<Record<string, unknown>> {
  const reads = await everything(ctx, who, h, asPlayer);
  const own: Record<string, unknown> = {};
  for (const name of READS) own[name] = reads[name];
  if (asPlayer) return own;
  for (const name of PARTS) own[name] = reads.scene.parts?.[name];
  for (const table of ['group_places', 'travel_groups', 'camps', 'group_lost'] as const) {
    own[`the table ${table}`] = await ctx.read(who, async (db) => (await db.from(table).select('*').eq('campaign_id', h.campaign.id).order('id')).data);
  }
  return own;
}

/** The party at the gate, with its map and a row shown. */
async function atTheGate(ctx: ScenarioContext): Promise<Heron> {
  const h = await atTheHeron(ctx);
  const gate = await mappedGate(ctx, h);
  await arrive(ctx, gate);
  await show(ctx, h, gate, 'posts');
  return h;
}
/** What a changed device would send: the app's own rule says yes, so the database must say no. */
const target = (h: Heron) => ({ campaignId: h.campaign.id, group: 1, mine: true });
const travelRow = async (ctx: ScenarioContext, h: Heron) => {
  const { expedition } = (await ctx.read('gm', (db) => loadScene(db, h.campaign.id)))!;
  return (await ctx.read('gm', (db) => loadTravelGroups(db, h.campaign.id, expedition!.id)))!.get(1)!;
};
const votes = async (ctx: ScenarioContext, who: Who, h: Heron) => (await ctx.read(who, (db) => loadSceneVotes(db, h.campaign.id)))!.map((v) => [v.id, v.result, v.myChoice]);
const call = (ctx: ScenarioContext, h: Heron) => ctx.as('playerB', callSceneVote, { campaignId: h.campaign.id, caller: refOf(h.ash) });

export const scenarios: Scenario[] = [
  {
    // Purpose: the leak. The same reads, compared whole: a word more for the watcher than for the group's player is a red
    // test, and so is a word less. Nothing that is shown to nobody reaches them.
    says: "a player whose only character died reads on with the group: what is shown after the death, word for word as the group's own player reads it, and nothing that the group was not shown",
    mirrors: mirrors('private.in_my_group, private.group_read_as, private.group_readers, private.watch_of'),
    async run(ctx) {
      const h = await atTheGate(ctx);
      const campaignId = h.campaign.id;
      await dies(ctx, h.wren);
      expect(await watches(ctx, 'playerA', campaignId), ctx.side).toBe(1);
      expect(await ofTheGroup(ctx, 'playerA', h), `at the gate (${ctx.side})`).toEqual(await ofTheGroup(ctx, 'playerB', h));

      await share(ctx, h, 'gate');
      const cellar = await h.place('cellar');
      await moveOn(ctx, h, cellar, 1);
      expect(leaksIn((await everything(ctx, 'playerA', h)).all, ['cracked bell', 'Peal it', 'A knife is stuck', 'Salt crusts']), `nothing unseen (${ctx.side})`).toEqual([]);
      await show(ctx, h, cellar, 'bell');
      await ctx.as('gm', startTravelDay, { campaignId, group: 1, day: 0, total: 6, pace: 'foot', gmPerDay: null });
      await ctx.as('playerB', openCamp, { target: target(h), day: 0 });
      const watching = await ofTheGroup(ctx, 'playerA', h);
      expect(watching, `after the move (${ctx.side})`).toEqual(await ofTheGroup(ctx, 'playerB', h));
      expect(readText(watching), ctx.side).toContain('A cracked bell hangs low.');
      expect([(watching.camps as Row[]).length, (watching.travel_groups as Row[]).length], `the camp and the day (${ctx.side})`).toEqual([1, 1]);
      // The group's own lines, as its player reads them.
      const lines = async (who: Who) => (await logRead(ctx, who, campaignId)).events.filter((e) => e.targetTable === 'travel_groups').map((e) => e.type);
      expect([await lines('playerA'), await lines('playerB')], `the log (${ctx.side})`).toEqual([['travel.dayStart'], ['travel.dayStart']]);

      // The GM who looks as that player reads the same, and nobody else may look as them.
      const as = await ofTheGroup(ctx, 'gm', h, 'playerA');
      for (const name of READS) expect(as[name], `the GM's look, ${name} (${ctx.side})`).toEqual(watching[name]);
      expect([await watches(ctx, 'gm', campaignId, 'playerA'), await watches(ctx, 'gm', campaignId, 'playerB'), await watches(ctx, 'gm', campaignId)], ctx.side).toEqual([1, null, null]);
      expect([await watches(ctx, 'playerB', campaignId, 'playerA'), await watches(ctx, 'outsider', campaignId), await watches(ctx, 'outsider', campaignId, 'playerA')], ctx.side).toEqual([null, null, null]);
      expect((await everything(ctx, 'playerB', h, 'playerA')).scene_place_rows, `one player as another (${ctx.side})`).toEqual([]);
    },
  },
  {
    // Purpose: every function and rule by which a player acts for the group refuses a watcher, asked with the command and,
    // for the Undo of what they did while their character lived, from the log.
    says: 'a watcher acts for nobody: no forced march, activity, roll to find the way, camp, suggestion or vote, and no Undo of a camp or a march they made while their character lived',
    mirrors: mirrors('private.plays_in_group; public.force_march, public.apply_activity, public.enter_lost_roll, public.open_camp, private.undo_own_march; the update rules of camps and camp_entries'),
    async run(ctx) {
      const h = await atTheGate(ctx);
      const campaignId = h.campaign.id;
      await ctx.read('gm', async (db) => {
        const { error } = await db.from('campaigns').update({ settings: { gettingLost: 'open' } }).eq('id', campaignId).select('id');
        if (error) throw new Error(error.message);
      });
      await ctx.as('gm', startTravelDay, { campaignId, group: 1, day: 0, total: 6, pace: 'foot', gmPerDay: null });
      const row = await ctx.as('playerA', forceMarch, { target: target(h), row: await travelRow(ctx, h), added: 2 });
      const camp = await ctx.as('playerA', openCamp, { target: target(h), day: 0 });
      const lost = await ctx.as('gm', setLost, { campaignId, group: 1, day: 0 });
      const marched = await newestLine(ctx, { campaignId, table: 'travel_groups', id: row.id }, 'travel.forceMarch');
      const camped = await newestLine(ctx, { campaignId, table: 'camps', id: camp.id }, 'camp.open');
      await dies(ctx, h.wren);

      const kept = async () => [await ctx.stored('travel_groups', { campaign_id: campaignId }), await ctx.stored('camps', { campaign_id: campaignId }), await ctx.stored('group_lost', { campaign_id: campaignId })];
      const before = await kept();
      await ctx.refused('playerA', forceMarch, { target: target(h), row: await travelRow(ctx, h), added: 2 });
      await ctx.refused('playerA', openCamp, { target: target(h), day: 1 });
      await ctx.refused('playerA', enterLostRoll, { target: { ...target(h), gettingLost: 'open' }, lost, roll: '3' });
      await ctx.refused('playerA', applyActivity, { target: { ...target(h), who: 'party', ownersNamed: [] }, activity: { id: 'forage', name: 'Forage' }, actorIds: [h.ash.id], finderId: null, rolls: [], outcome: 'done', spend: 1, yield: null });
      await ctx.refused('playerA', sendSceneSuggestion, { character: refOf(h.wren), what: { kind: 'wait', wait: 'dusk' } });
      await ctx.refused('playerA', callSceneVote, { campaignId, caller: refOf(h.wren) });
      for (const eventId of [marched, camped]) await expect(ctx.undo('playerA', { campaignId, eventId }), `an Undo (${ctx.side})`).rejects.toThrow();
      expect(await kept(), `nothing moved (${ctx.side})`).toEqual(before);
    },
  },
  {
    // Purpose: ssc-2, and the ballots stay secret. A watcher has no ballot, reads a vote that is open or was called since
    // the death, and not the result of an older one they had no part in.
    says: "a watcher reads the group's open vote and its result, with no ballot and no answer, and not an older vote; their own unanswered ballot holds no vote open",
    mirrors: mirrors('the read rule of public.scene_votes, private.watches_vote, public.cast_scene_ballot, private.all_voted, private.log_audience_scene_votes'),
    async run(ctx) {
      const h = await atTheHeron(ctx);
      const campaignId = h.campaign.id;
      const open = await call(ctx, h);
      await dies(ctx, h.wren);
      await ctx.refused('playerA', castSceneBallot, { vote: { id: open.id, campaignId }, choice: 'nay' });
      expect(await votes(ctx, 'playerA', h), `their own of before (${ctx.side})`).toEqual([[open.id, null, null]]);
      // The one who called answers, and is the only one left to.
      await ctx.as('playerB', castSceneBallot, { vote: { id: open.id, campaignId }, choice: 'yay' });
      expect(await votes(ctx, 'playerA', h), `it ended (${ctx.side})`).toEqual([[open.id, 'yays', null]]);

      const later = await call(ctx, h);
      expect(await votes(ctx, 'playerA', h), `called after the death (${ctx.side})`).toEqual([[later.id, 'yays', null]]);
      const ballots = await ctx.read('playerA', async (db) => (await db.from('scene_ballots').select('*').eq('vote_id', later.id)).data);
      expect(ballots, `no ballot of it (${ctx.side})`).toEqual([]);
      const lines = async (who: Who) => (await logRead(ctx, who, campaignId)).events.filter((e) => e.targetTable === 'scene_votes' && e.targetId === later.id).map((e) => e.type).sort();
      expect(await lines('playerA'), `its lines (${ctx.side})`).toEqual(await lines('playerB'));
      expect((await lines('playerA')).length, ctx.side).toBeGreaterThan(0);

      // A vote that ended before the death, in which the one who died had no ballot; then one that runs.
      const other = await atTheHeron(ctx);
      const old = await ctx.build.vote(other.ash, { secondsLeft: -5, ballots: { playerB: 'yay' } });
      await ctx.as('playerB', endSceneVote, { vote: { id: old.id, campaignId: other.campaign.id } });
      await dies(ctx, other.wren);
      expect(await votes(ctx, 'playerA', other), `an older result (${ctx.side})`).toEqual([]);
      const running = await ctx.build.vote(other.ash, { secondsLeft: 60, ballots: { playerB: 'yay' } });
      expect(await votes(ctx, 'playerA', other), `one that runs (${ctx.side})`).toEqual([[running.id, null, null]]);
      await ctx.refused('playerA', castSceneBallot, { vote: { id: running.id, campaignId: other.campaign.id }, choice: 'nay' });
      await ctx.refused('playerA', endSceneVote, { vote: { id: running.id, campaignId: other.campaign.id } });
      expect(await votes(ctx, 'outsider', other), `an outsider (${ctx.side})`).toEqual([]);
    },
  },
  {
    // Purpose: nothing of the watching is stored. Every read after the Undo is the read of before the death.
    says: 'the Undo of Dies leaves nothing of the watching: the player reads and plays as before; a new character in play ends it too',
    mirrors: mirrors('private.watch_of'),
    async run(ctx) {
      const h = await atTheGate(ctx);
      const campaignId = h.campaign.id;
      const before = withoutClock(await ofTheGroup(ctx, 'playerA', h));
      await dies(ctx, h.wren);
      await undoDeath(ctx, h.wren);
      expect(await watches(ctx, 'playerA', campaignId), `undone (${ctx.side})`).toBeNull();
      expect(withoutClock(await ofTheGroup(ctx, 'playerA', h)), `as before (${ctx.side})`).toEqual(before);
      await ctx.as('playerA', openCamp, { target: target(h), day: 0 });

      await dies(ctx, h.wren);
      const moth = await ownNew(ctx, h, 'playerA', 'Moth of the Long Quay');
      expect(await watches(ctx, 'playerA', campaignId), `a new character (${ctx.side})`).toBeNull();
      await ctx.as('playerA', callSceneVote, { campaignId, caller: refOf(moth) });
    },
  },
];
