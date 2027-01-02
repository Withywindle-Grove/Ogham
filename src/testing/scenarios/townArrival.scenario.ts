// The arrival in a town as the GM and the players meet it (#2252; docs/specs/town.md, TWN6): each way of arriving and what is
// none, the GM's one answer for every device, and Undo. What a player may read of it: townArrivalHidden.scenario.ts. The
// world: arrivalFen.ts. Every name is invented.
import { expect } from 'vitest';
import { endExpedition, loadScene, startExpedition } from '../../modules/expedition/play.ts';
import { moveOn } from '../../modules/expedition/placeMove.ts';
import { addCopy, ALL, type Arrivals, gmSees, goTo, NOBODY, notNow, onTheWay, playersSee, undoVisit, whoSees } from './arrivalFen.ts';
import { apart, join } from './heron.ts';
import { newestLine, type Scenario, type ScenarioContext } from './scenario.ts';
import type { PlaceHandle } from './sceneBuilder.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2252 (…_town_2252_arrival.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2252-arrival.test.ts' });
const sceneOf = async (ctx: ScenarioContext, m: Arrivals) => (await ctx.read('gm', (db) => loadScene(db, m.h.campaign.id)))!;
const undoEnd = async (ctx: ScenarioContext, m: Arrivals, trip: string) =>
  ctx.undo('gm', { campaignId: m.h.campaign.id, eventId: await newestLine(ctx, { campaignId: m.h.campaign.id, table: 'expeditions', id: trip }, 'expedition.end') });
const firstStart = { rule: 'private.note_town_arrival in the migration of #2844 (…_town_2844_first_start_arrival.sql)', test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2252-arrival.test.ts' };
/** Start expedition at a place, by the GM. The expedition's id. */
const startAt = async (ctx: ScenarioContext, m: Arrivals, place: PlaceHandle): Promise<string> =>
  (await ctx.as('gm', startExpedition, { campaignId: m.h.campaign.id, mode: 'wilderness', placeId: place.id })).id;
const undoStart = async (ctx: ScenarioContext, m: Arrivals, trip: string) =>
  ctx.undo('gm', { campaignId: m.h.campaign.id, eventId: await newestLine(ctx, { campaignId: m.h.campaign.id, table: 'expeditions', id: trip }, 'expedition.start') });
const endNow = async (ctx: ScenarioContext, m: Arrivals) => ctx.as('gm', endExpedition, { campaignId: m.h.campaign.id, expedition: (await sceneOf(ctx, m)).expedition! });

export const scenarios: Scenario[] = [
  {
    says: 'the party moves on to a town, or to a place in it: everybody has the arrival, a device that asks later too, and the Undo of the move takes it away',
    mirrors: mirrors('private.note_town_arrival, private.arrivals_waiting'),
    async run(ctx) {
      const m = await onTheWay(ctx);
      expect(await whoSees(ctx, m), `on the way (${ctx.side})`).toEqual(NOBODY);
      const { clock } = await sceneOf(ctx, m);
      const moved = await ctx.as('gm', moveOn, { campaignId: m.h.campaign.id, placeId: m.market.id, turns: 6, seconds: 3600, clock: clock! });
      expect(await whoSees(ctx, m), `Move on (${ctx.side})`).toEqual(ALL);
      const [once, again] = [await playersSee(ctx, 'playerB', m), await playersSee(ctx, 'playerB', m)];
      expect(again, `the same one each time (${ctx.side})`).toEqual(once);
      await undoVisit(ctx, m, String(moved.id), 'place.moveOn');
      expect(await whoSees(ctx, m), `the move undone (${ctx.side})`).toEqual(NOBODY);

      const inn = await m.h.place('reach-inn');
      const visit = await goTo(ctx, m, inn);
      expect(await whoSees(ctx, m), `straight to a place in it (${ctx.side})`).toEqual(ALL);
      expect((await gmSees(ctx, m))!.townId, `the town's arrival (${ctx.side})`).toBe(m.market.id);
      await undoVisit(ctx, m, visit);
      expect(await whoSees(ctx, m), ctx.side).toEqual(NOBODY);
    },
  },
  {
    says: 'a move inside the town is no arrival; to leave and to come back is a new one, and so is a move from one town to another',
    mirrors: mirrors('private.note_town_arrival, private.stands_in_town'),
    async run(ctx) {
      const m = await onTheWay(ctx);
      const inn = await m.h.place('reach-inn');
      await goTo(ctx, m);
      const first = (await gmSees(ctx, m))!.id;
      const inside = await goTo(ctx, m, inn);
      expect(await whoSees(ctx, m), `inside the town (${ctx.side})`).toEqual(NOBODY);
      await undoVisit(ctx, m, inside);
      expect((await gmSees(ctx, m))?.id, `that move undone, the arrival waits again (${ctx.side})`).toBe(first);
      await notNow(ctx, m);
      await goTo(ctx, m, inn);
      await goTo(ctx, m, m.market);
      expect(await whoSees(ctx, m), `from the inn to the town's own page (${ctx.side})`).toEqual(NOBODY);
      await goTo(ctx, m, m.hut);
      await goTo(ctx, m);
      expect(await whoSees(ctx, m), `back again (${ctx.side})`).toEqual(ALL);
      expect((await gmSees(ctx, m))!.id, `a new one (${ctx.side})`).not.toBe(first);
      await goTo(ctx, m, m.ford);
      expect((await gmSees(ctx, m))!.townId, `the other town (${ctx.side})`).toBe(m.ford.id);
    },
  },
  {
    says: "Not now answers for every device and stays answered: sent again it changes nothing, and it writes one line that is the GM's alone",
    mirrors: mirrors('public.arrival_not_now'),
    async run(ctx) {
      const m = await onTheWay(ctx);
      await goTo(ctx, m);
      const { id } = (await gmSees(ctx, m))!;
      await notNow(ctx, m);
      expect(await whoSees(ctx, m), `a later device (${ctx.side})`).toEqual(NOBODY);
      await notNow(ctx, m, id);
      const lines = await ctx.stored('events', { campaign_id: m.h.campaign.id, type: 'arrival.notNow' });
      expect(lines.map((l) => [l.audience, l.before]), `with no state before it, so the log offers no Undo that could not work (${ctx.side})`).toEqual([['gm', null]]);
      expect((await sceneOf(ctx, m)).expedition, `the expedition goes on (${ctx.side})`).not.toBeNull();
    },
  },
  {
    says: 'End expedition answers the arrival with it; its Undo brings back an arrival that nobody had answered, and not one that the GM had',
    mirrors: mirrors('private.arrivals_waiting'),
    async run(ctx) {
      const m = await onTheWay(ctx);
      const end = async () => {
        const expedition = (await sceneOf(ctx, m)).expedition!;
        await ctx.as('gm', endExpedition, { campaignId: m.h.campaign.id, expedition });
        return expedition.id;
      };
      await goTo(ctx, m);
      const trip = await end();
      expect(await whoSees(ctx, m), `ended (${ctx.side})`).toEqual(NOBODY);
      await undoEnd(ctx, m, trip);
      expect(await whoSees(ctx, m), `the end undone (${ctx.side})`).toEqual(ALL);
      await notNow(ctx, m);
      await end();
      await undoEnd(ctx, m, trip);
      expect(await whoSees(ctx, m), `answered before the end (${ctx.side})`).toEqual(NOBODY);
    },
  },
  {
    says: 'a group that splits off or joins in a town where the expedition started makes no arrival; the party that leaves and comes back on that expedition arrives',
    mirrors: mirrors('private.note_town_arrival'),
    async run(ctx) {
      const m = await onTheWay(ctx, { start: false });
      await startAt(ctx, m, m.market);
      // The campaign's first start has an arrival of its own (#2844), answered before the rest.
      await notNow(ctx, m);
      const two = await apart(ctx, m.h);
      expect(await whoSees(ctx, m), `split there (${ctx.side})`).toEqual(NOBODY);
      await join(ctx, m.h, two, 1);
      expect(await whoSees(ctx, m), `joined there (${ctx.side})`).toEqual(NOBODY);
      await goTo(ctx, m, m.hut);
      await goTo(ctx, m);
      expect(await whoSees(ctx, m), `back from the hut (${ctx.side})`).toEqual(ALL);
    },
  },
  {
    says: "the campaign's first expedition brings everybody the arrival when it starts in a town, or at an inn in it; a start outside a town brings none, and after its Undo the next start is the first again",
    mirrors: firstStart,
    async run(ctx) {
      const m = await onTheWay(ctx, { start: false });
      const outside = await startAt(ctx, m, m.hut);
      expect(await whoSees(ctx, m), `at the hut (${ctx.side})`).toEqual(NOBODY);
      await undoStart(ctx, m, outside);

      const atInn = await startAt(ctx, m, await m.h.place('reach-inn'));
      expect(await whoSees(ctx, m), `at the inn (${ctx.side})`).toEqual(ALL);
      const first = (await gmSees(ctx, m))!;
      expect(first.townId, `the town's arrival (${ctx.side})`).toBe(m.market.id);
      await undoStart(ctx, m, atInn);
      expect(await whoSees(ctx, m), `the start undone (${ctx.side})`).toEqual(NOBODY);

      await startAt(ctx, m, m.market);
      expect(await whoSees(ctx, m), `started again, in the town (${ctx.side})`).toEqual(ALL);
      expect((await gmSees(ctx, m))!.id, `a new one (${ctx.side})`).not.toBe(first.id);
    },
  },
  {
    says: "a later expedition that starts in a town makes no arrival, also when the campaign's first one started there",
    mirrors: firstStart,
    async run(ctx) {
      const m = await onTheWay(ctx, { start: false });
      await startAt(ctx, m, m.market);
      await endNow(ctx, m);
      await startAt(ctx, m, m.market);
      expect(await whoSees(ctx, m), `in the same town (${ctx.side})`).toEqual(NOBODY);
      await endNow(ctx, m);
      await startAt(ctx, m, m.ford);
      expect(await whoSees(ctx, m), `in another town (${ctx.side})`).toEqual(NOBODY);
    },
  },
  {
    says: "the campaign's first start can be undone after the GM's device gave players the town's picture, and after Not now",
    mirrors: firstStart,
    async run(ctx) {
      const m = await onTheWay(ctx, { start: false });
      const shown = await startAt(ctx, m, m.market);
      await addCopy(ctx, m);
      await undoStart(ctx, m, shown);
      expect([(await sceneOf(ctx, m)).expedition, await whoSees(ctx, m)], `after the picture (${ctx.side})`).toEqual([null, NOBODY]);

      const answered = await startAt(ctx, m, m.market);
      expect((await gmSees(ctx, m))!.copied, `players have the picture from the start (${ctx.side})`).toBe(true);
      await notNow(ctx, m);
      await undoStart(ctx, m, answered);
      expect([(await sceneOf(ctx, m)).expedition, await whoSees(ctx, m)], `after Not now (${ctx.side})`).toEqual([null, NOBODY]);
    },
  },
  {
    says: "End expedition ends the campaign's first expedition in the town where it has just begun, with no time gone; a split party has one arrival there, and its End works too",
    mirrors: firstStart,
    async run(ctx) {
      const m = await onTheWay(ctx, { start: false });
      const alone = await startAt(ctx, m, m.market);
      await endNow(ctx, m);
      expect([(await sceneOf(ctx, m)).expedition, await whoSees(ctx, m)], `one group (${ctx.side})`).toEqual([null, NOBODY]);
      await undoEnd(ctx, m, alone);
      expect(await whoSees(ctx, m), `the end undone (${ctx.side})`).toEqual(ALL);
      await undoStart(ctx, m, alone);

      const two = await apart(ctx, m.h);
      await startAt(ctx, m, m.market);
      expect((await gmSees(ctx, m))!.groups, `one arrival for both (${ctx.side})`).toEqual([1, two]);
      expect(await whoSees(ctx, m), ctx.side).toEqual(ALL);
      await endNow(ctx, m);
      expect([(await sceneOf(ctx, m)).expedition, await whoSees(ctx, m)], `both groups (${ctx.side})`).toEqual([null, NOBODY]);
    },
  },
];
