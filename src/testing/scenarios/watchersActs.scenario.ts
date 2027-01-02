// What one who only watches a group never does, of the things that any member may do for a group or that a player may take
// back (#2685; ssc-1, ssc-3; private.only_watches and private.refuse_a_watcher). First the leak: a watcher who moved to
// another group, or moved it, would choose what they read. The acts that only the group's players had: watchers.scenario.ts.
// Every name is invented.
import { expect } from 'vitest';
import { applyActivity, undoActivity } from '../../modules/expedition/activityPlay.ts';
import { chooseGroup, joinUp } from '../../modules/expedition/groupPlay.ts';
import { saveMarchingPreset, setMarchingOrder } from '../../modules/expedition/marchingPlay.ts';
import { startExpedition } from '../../modules/expedition/play.ts';
import { callSceneVote, castSceneBallot, endSceneVote } from '../../modules/expedition/sceneVotes.ts';
import { startTravelDay } from '../../modules/expedition/travelPlay.ts';
import { enterWeather } from '../../modules/expedition/weatherPlay.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson } from '../../modules/library/packFile.ts';
import { apart, arrive, atTheHeron, type Heron } from './heron.ts';
import type { CharacterHandle } from './sceneBuilder.ts';
import { newestLine, type Scenario, type ScenarioContext, type Who } from './scenario.ts';
import { dies, refOf, undoDeath, watches } from './watching.ts';

const MIGRATION = 'supabase/migrations/20270102002220_scene_2685_watchers.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario)' });
const DENIED = "You don't have permission to do that.";

const moved = (c: CharacterHandle) => ({ id: c.id, campaignId: c.campaignId, ownerUserId: c.ownerId });
/** The words the database refused with; null where it did it. */
const refusal = (act: Promise<unknown>): Promise<string | null> => act.then(() => null, (error: unknown) => (error instanceof Error ? error.message : String(error)));
const groupsOf = async (ctx: ScenarioContext, h: Heron) => (await ctx.stored('party_group_members', { campaign_id: h.campaign.id })).map((m) => [m.actor_id, m.group_number]).sort();

export const scenarios: Scenario[] = [
  {
    // Purpose: the leak. A player moves their own character to a group in the same place, and joins two such groups up. With
    // a dead character that would be to choose whom to watch. An Undo of a split from before the death is the same move.
    says: 'a watcher never chooses the group they watch: not by a move of the dead character, nor by a Join up, nor by the Undo of a split they made while it lived',
    mirrors: mirrors('private.refuse_a_watcher on public.party_group_members'),
    async run(ctx) {
      const h = await atTheHeron(ctx);
      const campaignId = h.campaign.id;
      await arrive(ctx, await h.place('gate'));
      // Wren walks off on its own; both groups stand at the gate.
      const two = await apart(ctx, h, 'wren');
      const split = await newestLine(ctx, { campaignId, table: 'party_group_members', id: h.wren.id }, 'party.chooseGroup');
      await dies(ctx, h.wren);
      expect(await watches(ctx, 'playerA', campaignId), ctx.side).toBe(two);
      const before = await groupsOf(ctx, h);
      const tries = {
        'a move': ctx.as('playerA', chooseGroup, { character: moved(h.wren), group: 1 }),
        'a Join up': ctx.as('playerA', joinUp, { campaignId, together: true, from: two, into: 1 }),
      };
      for (const [what, act] of Object.entries(tries)) expect(await refusal(act), `${what} (${ctx.side})`).toContain(DENIED);
      await expect(ctx.undo('playerA', { campaignId, eventId: split }), `the Undo of the split (${ctx.side})`).rejects.toThrow();
      expect([await groupsOf(ctx, h), await watches(ctx, 'playerA', campaignId)], `nobody moved (${ctx.side})`).toEqual([before, two]);

      // The GM may move a dead one, and may join the groups up while somebody only watches; the GM's Undo puts each back.
      const gmActs = {
        'a move': { act: () => ctx.as('gm', chooseGroup, { character: moved(h.wren), group: 1 }), line: 'party.chooseGroup' },
        'a Join up': { act: () => ctx.as('gm', joinUp, { campaignId, together: true, from: two, into: 1 }), line: 'party.joinUp' },
      };
      for (const [what, { act, line }] of Object.entries(gmActs)) {
        await act();
        expect(await watches(ctx, 'playerA', campaignId), `${what} by the GM (${ctx.side})`).toBe(1);
        await ctx.undo('gm', { campaignId, eventId: await newestLine(ctx, { campaignId, table: 'party_group_members', id: h.wren.id }, line) });
        expect(await groupsOf(ctx, h), `${what} taken back (${ctx.side})`).toEqual(before);
      }

      // Alive again, the same moves are the player's.
      await undoDeath(ctx, h.wren);
      expect(await ctx.as('playerA', chooseGroup, { character: moved(h.wren), group: 1 }), ctx.side).toBe(1);
    },
  },
  {
    // Purpose: the order of the group is its players' to set, and what a player did while their character lived is the
    // group's now.
    says: 'a watcher sets no marching order and saves none, takes back no activity of theirs, and neither ends nor takes back a vote they called',
    mirrors: mirrors('private.only_watches in the update rule of public.marching_orders; private.refuse_a_watcher on public.activity_runs and public.scene_votes'),
    async run(ctx) {
      const h = await atTheHeron(ctx);
      const campaignId = h.campaign.id;
      await arrive(ctx, await h.place('gate'));
      const march = { campaignId, group: 1, playersReorder: true };
      const order = async () => (await ctx.stored('marching_orders', { campaign_id: campaignId })).map((m) => [m.rows, m.presets]);
      await ctx.as('playerA', setMarchingOrder, { target: march, order: null, rows: [[h.wren.id], [h.ash.id]] });
      const [stored] = await ctx.stored('marching_orders', { campaign_id: campaignId });
      const set = await newestLine(ctx, { campaignId, table: 'marching_orders', id: stored!.id as string }, 'marching.set');
      await ctx.as('gm', startTravelDay, { campaignId, group: 1, day: 0, total: 6, pace: 'foot', gmPerDay: null });
      const run = await ctx.as('playerA', applyActivity, { target: { campaignId, group: 1, mine: true, who: 'one', ownersNamed: [h.wren.ownerId] }, activity: { id: 'forage', name: 'Forage' }, actorIds: [h.wren.id], finderId: null, rolls: [], outcome: 'done', spend: 1, yield: null });
      const vote = await ctx.as('playerA', callSceneVote, { campaignId, caller: refOf(h.wren) });
      const called = await newestLine(ctx, { campaignId, table: 'scene_votes', id: vote.id }, 'sceneVote.call');
      await dies(ctx, h.wren);

      const kept = async () => [await order(), await ctx.stored('activity_runs', { campaign_id: campaignId }), await ctx.stored('travel_groups', { campaign_id: campaignId }), await ctx.stored('scene_votes', { campaign_id: campaignId })];
      const before = await kept();
      expect(await refusal(ctx.as('playerA', setMarchingOrder, { target: march, order: null, rows: [[h.ash.id]] })), ctx.side).toContain(DENIED);
      expect(await refusal(ctx.as('playerA', saveMarchingPreset, { target: march, order: null, name: 'By the reeds' })), ctx.side).toContain(DENIED);
      expect(await refusal(ctx.as('playerA', undoActivity, { campaignId, runId: run.id, authorUserId: h.wren.ownerId })), ctx.side).toContain(DENIED);
      await expect(ctx.undo('playerA', { campaignId, eventId: set }), `the Undo of the order (${ctx.side})`).rejects.toThrow();
      await expect(ctx.undo('playerA', { campaignId, eventId: called }), `the Undo of the call (${ctx.side})`).rejects.toThrow();
      expect(await kept(), `nothing moved (${ctx.side})`).toEqual(before);

      // A vote whose time is over, with a ballot of theirs in it: another's device ends it, never theirs.
      const over = await atTheHeron(ctx);
      const ended = await ctx.build.vote(over.ash, { secondsLeft: -5, ballots: { playerA: null, playerB: 'yay' } });
      await dies(ctx, over.wren);
      const end = (who: Who) => ctx.as(who, endSceneVote, { vote: { id: ended.id, campaignId: over.campaign.id } });
      expect(await refusal(end('playerA')), ctx.side).toContain(DENIED);
      expect((await end('playerB')).result, ctx.side).toBe('yays');

      // The group's player does each of them.
      await ctx.as('playerB', setMarchingOrder, { target: march, order: null, rows: [[h.ash.id]] });
      await ctx.as('playerB', castSceneBallot, { vote: { id: vote.id, campaignId }, choice: 'nay' });
    },
  },
  {
    // Purpose: the day's weather is rolled by a player of the table, and a watcher is none (ssc-5: nothing is asked of them).
    says: 'a watcher rolls no weather and takes back none they rolled while their character lived; they read what a player rolls',
    mirrors: mirrors('private.only_watches in the insert and the update rule of public.weather_rolls'),
    async run(ctx) {
      for (const rolled of ['before', 'after'] as const) {
        const campaign = await ctx.build.campaign();
        const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
        await ctx.build.character(campaign, { owner: 'playerB', name: 'Ash of the Reedmouth' });
        const sky = readPackJson(
          JSON.stringify({
            format: 'tabletop-pack', formatVersion: 4, meta: { id: 'moth-skies', name: 'Moth skies', version: '1.0.0', kind: 'setting' },
            rulesSets: [{ id: 'moth-rules', name: 'Moth rules', weather: { tables: { any: 'moth-sky' }, tags: {} }, exploration: { modes: [{ id: 'moth-walk', name: 'Moth walk', step: { value: 1, unit: 'day' }, checks: [], procedure: [] }] } }],
            tables: [{ id: 'moth-sky', name: 'Moth sky', die: 'd4', uses: ['world.weather'], rows: [{ roll: 1, result: 'Haze' }, { roll: '2-4', result: 'Drizzle' }] }],
          }),
        );
        if (!sky.ok) throw new Error(sky.message);
        const packId = await ctx.as('gm', importPack, { pack: sky.pack });
        await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
        const trip = await ctx.as('gm', startExpedition, { campaignId: campaign.id, mode: 'moth-walk' });
        const roll = (who: Who) => ctx.as(who, enterWeather, { campaignId: campaign.id, expeditionId: trip.id, period: 0, startsAt: 0, tableId: 'moth-sky', roll: '1', rolledBy: 'players' });
        if (rolled === 'before') {
          const made = await roll('playerA');
          const line = await newestLine(ctx, { campaignId: campaign.id, table: 'weather_rolls', id: made.id }, 'weather.enter');
          await dies(ctx, wren);
          await expect(ctx.undo('playerA', { campaignId: campaign.id, eventId: line }), ctx.side).rejects.toThrow();
        } else {
          await dies(ctx, wren);
          expect(await refusal(roll('playerA')), ctx.side).not.toBeNull();
          expect(await ctx.stored('weather_rolls', { campaign_id: campaign.id }), ctx.side).toEqual([]);
          await roll('playerB');
        }
        const read = await ctx.read('playerA', async (db) => (await db.from('weather_rolls').select('result, undone').eq('campaign_id', campaign.id)).data);
        expect(read!.map(({ result, undone }) => ({ result, undone })),`rolled ${rolled} (${ctx.side})`).toEqual([{ result: 'Haze', undone: false }]);
      }
    },
  },
];
