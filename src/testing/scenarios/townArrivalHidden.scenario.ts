// What a player may read of an arrival in a town (#2252; docs/specs/town.md, TWN6 and L11): nothing before the party is
// there, then five fields and no more, and only for those who are there. The leaks come first. The world: arrivalFen.ts.
// Every name is invented.
import { expect } from 'vitest';
import { addPictureCopy } from '../../modules/expedition/pictureShows.ts';
import { addArrivalPicture, arrivalNotNow } from '../../modules/expedition/townArrival.ts';
import { startExpedition } from '../../modules/expedition/play.ts';
import { fileLinks } from '../../core/files.ts';
import { addCopy, ALL, type Arrivals, gmSees, goTo, NEVER, NOBODY, notNow, onTheWay, OWN, playersSee, TOLD, townPart, whoSees } from './arrivalFen.ts';
import { apart, everything, show } from './heron.ts';
import { endTrip, everyTownRead, go, leaveWithout } from './inTown.ts';
import { keepPicture, PNG } from './pictureFen.ts';
import { leaksIn, logRead, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2252 (…_town_2252_arrival.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2252-arrival.test.ts' });

/** All that a player's device can get: every read of a place, the small one, the tables, the files' records and the log. */
const allOf = async (ctx: ScenarioContext, who: Who, m: Arrivals): Promise<string> =>
  (await everyTownRead(ctx, who, m)) +
  (await everything(ctx, who, m.h)).all +
  (await logRead(ctx, who, m.h.campaign.id)).all +
  (await ctx.read(who, async (db) => readText([(await db.rpc('scene_now_for_players', { campaign: m.h.campaign.id })).data, (await db.from('assets').select('*').eq('campaign_id', m.h.campaign.id)).data])));
const hasFile = async (ctx: ScenarioContext, who: Who, m: Arrivals, copyId: string) => (await ctx.read(who, (db) => fileLinks(db, [`${m.h.campaign.id}/${copyId}`]))).size > 0;
const FIELDS = ['id', 'name', 'picture', 'region', 'size'];

export const scenarios: Scenario[] = [
  {
    says: 'before the party is there, no read and no log line tells a player of the town; at the arrival they get its name for players, the region they know, the size as one word and the copy of its art, and no other field (L11)',
    mirrors: mirrors('private.town_part_arrival'),
    async run(ctx) {
      const m = await onTheWay(ctx);
      const readied = await ctx.as('gm', addPictureCopy, { campaignId: m.h.campaign.id, image: PNG('ready for later') });
      for (const who of ['playerA', 'playerB', 'outsider'] as const) {
        expect(leaksIn(await allOf(ctx, who, m), [TOLD, m.market.id, readied, ...NEVER]), `${who}, before (${ctx.side})`).toEqual([]);
        expect((await townPart(ctx, who, m))?.arrival ?? [], `${who}, before (${ctx.side})`).toEqual([]);
      }

      await goTo(ctx, m);
      const [first] = (await townPart(ctx, 'playerA', m))!.arrival as Record<string, unknown>[];
      expect(Object.keys(first!).sort(), `the allowed fields (${ctx.side})`).toEqual(FIELDS);
      expect(first, `a region they do not know is not named (${ctx.side})`).toEqual({ id: expect.any(String), name: TOLD, region: null, size: 'village', picture: null });
      expect(first!.id, `the arrival's own id, not the town's (${ctx.side})`).not.toBe(m.market.id);
      const copyId = await addCopy(ctx, m);
      for (const who of ['playerA', 'playerB'] as const) {
        const part = (await townPart(ctx, who, m))!.arrival as Record<string, unknown>[];
        expect(part, `${who} (${ctx.side})`).toEqual([{ ...first, picture: copyId }]);
        expect(leaksIn(readText(part), [m.market.id, m.h.packId, ...NEVER]), `${who}, the part itself (${ctx.side})`).toEqual([]);
        expect((await logRead(ctx, who, m.h.campaign.id)).events.filter((e) => /^(arrival|picture)\./.test(e.type)), `no line of the art (${ctx.side})`).toEqual([]);
      }
      expect(await townPart(ctx, 'outsider', m), `an outsider (${ctx.side})`).toBeNull();
      expect(leaksIn(await allOf(ctx, 'outsider', m), [TOLD, copyId, String(first!.id), ...NEVER]), `an outsider (${ctx.side})`).toEqual([]);
      expect(await gmSees(ctx, m), `the GM's own (${ctx.side})`).toEqual({ id: first!.id, groups: [1], townId: m.market.id, name: OWN, region: 'The Grey Fen', size: 'Oarless village', picturePath: `${m.h.packId}/reach-art`, copied: true });
    },
  },
  {
    says: 'the region is named to a group that was shown a place in it before, and to that group alone',
    mirrors: mirrors('private.town_part_arrival'),
    async run(ctx) {
      const m = await onTheWay(ctx);
      const two = await apart(ctx, m.h);
      const gate = await m.h.place('gate');
      await goTo(ctx, m, gate);
      await show(ctx, m.h, gate, 'posts');
      await goTo(ctx, m);
      await goTo(ctx, m, m.market, two);
      const regions = [await playersSee(ctx, 'playerA', m), await playersSee(ctx, 'playerB', m)].map((arrivals) => arrivals.map((a) => a.region));
      expect(regions, ctx.side).toEqual([['The Grey Fen'], [null]]);
    },
  },
  {
    says: 'a town whose name the pack keeps for the GM, and that has no name for players, tells players of no arrival; the GM still has one',
    mirrors: mirrors('private.town_name_told'),
    async run(ctx) {
      const m = await onTheWay(ctx, { row: {}, entry: { gmOnly: ['name'] } });
      await goTo(ctx, m);
      expect(await whoSees(ctx, m), ctx.side).toEqual([true, 0, 0]);
      const copyId = await addCopy(ctx, m);
      expect(await hasFile(ctx, 'playerA', m, copyId), `nor its art (${ctx.side})`).toBe(false);
    },
  },
  {
    says: 'a town with a name for players in the pack is told by that name; one with none by its own name; a town with no region, no size and no art sends null for each',
    mirrors: mirrors('private.town_name_told, private.town_part_arrival'),
    async run(ctx) {
      const m = await onTheWay(ctx, { row: {}, entry: { playerView: { name: 'Lamps on the water' } } });
      await goTo(ctx, m);
      expect((await playersSee(ctx, 'playerA', m)).map((a) => a.name), ctx.side).toEqual(['Lamps on the water']);
      await goTo(ctx, m, m.ford);
      expect(await playersSee(ctx, 'playerA', m), ctx.side).toEqual([{ id: expect.any(String), name: 'Heron Ford', region: null, size: null, copyId: null }]);
    },
  },
  {
    says: "a player whose character is in another group gets nothing of the arrival, nor the art's file; two groups that arrive apart make two arrivals, each told to its own",
    mirrors: mirrors('private.came_with_group, private.can_read_arrival_picture'),
    async run(ctx) {
      const m = await onTheWay(ctx);
      const two = await apart(ctx, m.h);
      await goTo(ctx, m);
      const copyId = await addCopy(ctx, m);
      expect(await whoSees(ctx, m), ctx.side).toEqual([true, 1, 0]);
      const [mine] = await playersSee(ctx, 'playerA', m);
      expect(leaksIn(await allOf(ctx, 'playerB', m), [TOLD, copyId, mine!.id, ...NEVER]), `Player B is elsewhere (${ctx.side})`).toEqual([]);
      expect([await hasFile(ctx, 'playerA', m, copyId), await hasFile(ctx, 'playerB', m, copyId), await hasFile(ctx, 'outsider', m, copyId)], ctx.side).toEqual([true, false, false]);

      await goTo(ctx, m, m.market, two);
      const [other] = await playersSee(ctx, 'playerB', m);
      expect(other!.id, `another arrival (${ctx.side})`).not.toBe(mine!.id);
      expect(other!.copyId, `with the art from the start (${ctx.side})`).toBe(copyId);
      expect((await gmSees(ctx, m))!.groups, `the GM answers the first one first (${ctx.side})`).toEqual([1]);
      await notNow(ctx, m);
      expect((await gmSees(ctx, m))!.id, `then the other (${ctx.side})`).toBe(other!.id);
      expect([await playersSee(ctx, 'playerA', m), (await playersSee(ctx, 'playerB', m)).length], ctx.side).toEqual([[], 1]);
    },
  },
  {
    says: 'one who stays in the town while the others leave and come back is told of no arrival',
    mirrors: mirrors('private.came_with_group'),
    async run(ctx) {
      const m = await onTheWay(ctx);
      await goTo(ctx, m);
      await endTrip(ctx, m);
      // Start expedition writes this for each one who stays (#2254); here the move to the inn does.
      await go(ctx, 'gm', m, [m.h.ash], 'place:reach-inn');
      await leaveWithout(ctx, m, m.h.ash, m.hut);
      await goTo(ctx, m);
      expect(await whoSees(ctx, m), ctx.side).toEqual([true, 1, 0]);
    },
  },
  {
    says: "the art's file opens to players only once it is tied to their arrival, closes with the GM's answer, and is the first copy whatever comes after; a player can neither tie one nor answer",
    mirrors: mirrors('public.add_arrival_picture, public.arrival_not_now, private.can_read_arrival_picture'),
    async run(ctx) {
      const m = await onTheWay(ctx);
      const campaignId = m.h.campaign.id;
      const copyId = await ctx.as('gm', addPictureCopy, { campaignId, image: PNG('lamps') });
      await goTo(ctx, m);
      expect(await hasFile(ctx, 'playerA', m, copyId), `not tied (${ctx.side})`).toBe(false);
      const arrivalId = (await gmSees(ctx, m))!.id;
      for (const who of ['playerA', 'outsider'] as const) {
        await ctx.refused(who, addArrivalPicture, { campaignId, arrivalId, copyId });
        await ctx.refused(who, arrivalNotNow, { campaignId, arrivalId });
      }
      expect(await ctx.as('gm', addArrivalPicture, { campaignId, arrivalId, copyId }), ctx.side).toBe(copyId);
      expect(await hasFile(ctx, 'playerA', m, copyId), `there (${ctx.side})`).toBe(true);
      const second = await ctx.as('gm', addPictureCopy, { campaignId, image: PNG('a second device') });
      expect(await ctx.as('gm', addArrivalPicture, { campaignId, arrivalId, copyId: second }), `the first one stays (${ctx.side})`).toBe(copyId);
      expect(await hasFile(ctx, 'playerA', m, second), `the second is nobody's (${ctx.side})`).toBe(false);
      await notNow(ctx, m);
      expect(await hasFile(ctx, 'playerA', m, copyId), `answered (${ctx.side})`).toBe(false);
      // The pack's file is another one now: the copy of the old one is not carried to the next arrival.
      await goTo(ctx, m, m.hut);
      await keepPicture(ctx, m.h.packId, 'reach-art', 'the lamps are out');
      await goTo(ctx, m);
      expect([await whoSees(ctx, m), (await playersSee(ctx, 'playerA', m))[0]!.copyId, (await gmSees(ctx, m))!.copied], ctx.side).toEqual([ALL, null, false]);
    },
  },
  {
    says: 'only a copy made for it can be tied to a town that has art: not a file players know already, not one of another campaign, and none for a town with no art',
    mirrors: mirrors('public.add_arrival_picture'),
    async run(ctx) {
      const m = await onTheWay(ctx);
      const campaignId = m.h.campaign.id;
      await goTo(ctx, m);
      const arrivalId = (await gmSees(ctx, m))!.id;
      const refusal = (arrival: string, copy: string) =>
        ctx.read('gm', async (db) => (await db.rpc('add_arrival_picture', { campaign: campaignId, arrival, players_copy: copy })).error?.message ?? 'done');
      const shared = await ctx.build.file(m.h.campaign, { visibility: 'all', kind: 'map', name: 'The gate, drawn' });
      const other = await ctx.build.campaign();
      const theirs = await ctx.as('gm', addPictureCopy, { campaignId: other.id, image: PNG('theirs') });
      for (const copy of [shared.id, theirs, crypto.randomUUID()]) expect(await refusal(arrivalId, copy), ctx.side).toBe("The picture didn't arrive. Try again.");
      const mine = await ctx.as('gm', addPictureCopy, { campaignId, image: PNG('mine') });
      expect(await refusal(crypto.randomUUID(), mine), ctx.side).toBe("That arrival isn't there any more.");
      await goTo(ctx, m, m.ford);
      expect(await refusal((await gmSees(ctx, m))!.id, mine), ctx.side).toBe("There's no picture of that to show.");
    },
  },
  {
    says: "the campaign's first start in a town tells players the same five fields as each arrival, and nothing of a town whose name they may not have; the GM has both",
    mirrors: { rule: 'private.note_town_arrival in the migration of #2844 (…_town_2844_first_start_arrival.sql); private.town_part_arrival in that of #2252', test: 'supabase/tests/scenarios.test.ts (this scenario)' },
    async run(ctx) {
      const start = (at: Arrivals) => ctx.as('gm', startExpedition, { campaignId: at.h.campaign.id, mode: 'wilderness', placeId: at.market.id });
      const m = await onTheWay(ctx, { start: false });
      for (const who of ['playerA', 'playerB', 'outsider'] as const) expect(leaksIn(await allOf(ctx, who, m), [TOLD, m.market.id, ...NEVER]), `${who}, before (${ctx.side})`).toEqual([]);
      await start(m);
      const copyId = await addCopy(ctx, m);
      for (const who of ['playerA', 'playerB'] as const) {
        const part = (await townPart(ctx, who, m))!.arrival as Record<string, unknown>[];
        expect(Object.keys(part[0]!).sort(), `${who}, the allowed fields (${ctx.side})`).toEqual(FIELDS);
        expect(part, `${who} (${ctx.side})`).toEqual([{ id: expect.any(String), name: TOLD, region: null, size: 'village', picture: copyId }]);
        expect(leaksIn(readText(part), [m.market.id, m.h.packId, ...NEVER]), `${who}, the part itself (${ctx.side})`).toEqual([]);
      }
      expect(await townPart(ctx, 'outsider', m), `an outsider (${ctx.side})`).toBeNull();

      const shut = await onTheWay(ctx, { start: false, row: {}, entry: { gmOnly: ['name'] } });
      await start(shut);
      expect(await whoSees(ctx, shut), `no name for players (${ctx.side})`).toEqual([true, 0, 0]);
    },
  },
  {
    says: 'a later expedition that starts in the town makes no arrival, for the GM or a player',
    mirrors: mirrors('private.note_town_arrival'),
    async run(ctx) {
      const m = await onTheWay(ctx);
      await endTrip(ctx, m);
      await ctx.as('gm', startExpedition, { campaignId: m.h.campaign.id, mode: 'wilderness', placeId: m.market.id });
      expect(await whoSees(ctx, m), ctx.side).toEqual(NOBODY);
    },
  },
];
