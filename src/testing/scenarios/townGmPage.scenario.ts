// What the GM's page of a town adds to the database (#2246; docs/specs/town.md, TWN3): the `town` part of the GM's one read,
// which nobody else gets, and lights that burn nothing in a town. The world: inTown.ts, over stiltMarket.ts. Every name is
// invented.
import { expect } from 'vitest';
import { lightLight, type LightOption } from '../../modules/expedition/lightPlay.ts';
import { advanceTimeBy, latestClockMove, loadScene } from '../../modules/expedition/play.ts';
import { moveOn } from '../../modules/expedition/placeMove.ts';
import { gmSceneOf } from '../../modules/expedition/sceneForGm.ts';
import { go, inTown, leaveWithout } from './inTown.ts';
import { CELLAR, inTheMarket, type Market, NUMBERS, SMITHY, TOWN, wordsOf } from './stiltMarket.ts';
import { leaksIn, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';
import type { CharacterHandle, PlaceHandle } from './sceneBuilder.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2246 (…_town_2246_gm_page.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario)' });
const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const answerOf = (ctx: ScenarioContext, who: Who, m: Market) =>
  ctx.read(who, async (db) => {
    const { data, error } = await db.rpc('scene_for_gm' as never, { campaign: m.h.campaign.id } as never);
    if (error) throw new Error(`scene_for_gm (${ctx.side}): ${(error as { message: string }).message}`);
    return data as { refused?: boolean; parts?: Record<string, unknown> };
  });

/** This character lights a rushlight that burns for six hours. */
async function light(ctx: ScenarioContext, c: CharacterHandle) {
  const { id } = await ctx.build.item(c, { name: 'Rushlight', category: 'light' });
  const [line] = await ctx.stored('inventory_lines', { id });
  const option: LightOption = {
    line: { id, name: 'Rushlight', qty: 1, version: Number(line!.version), needsFuel: false, fuelLeftSeconds: null },
    type: { id: 'rushlight', name: 'Rushlight', seconds: 6 * HOUR, warnSeconds: 10 * MINUTE, consumed: true, fuel: null },
    unit: { name: 'turn', seconds: 10 * MINUTE },
    radius: null,
  };
  await ctx.as('gm', lightLight, { character: { id: c.id, campaignId: c.campaignId, ownerUserId: c.ownerId }, light: null, option });
}
const clockOf = (ctx: ScenarioContext, m: Market) => ctx.read('gm', async (db) => (await loadScene(db, m.h.campaign.id))!.clock!);
const pass = async (ctx: ScenarioContext, m: Market, seconds: number) => ctx.as('gm', advanceTimeBy, { campaignId: m.h.campaign.id, clock: await clockOf(ctx, m), seconds });
/** The hours this character's light still burns; null: it is out. */
async function hoursLeft(ctx: ScenarioContext, m: Market, c: CharacterHandle): Promise<number | null> {
  const [row] = await ctx.stored('character_lights', { actor_id: c.id });
  return row?.lit_at == null ? null : (Number(row.lit_at) + Number(row.burn_seconds) - (await clockOf(ctx, m)).seconds) / HOUR;
}
const walk = async (ctx: ScenarioContext, m: Market, to: PlaceHandle, hours: number) =>
  ctx.as('gm', moveOn, { campaignId: m.h.campaign.id, placeId: to.id, turns: hours * 6, seconds: hours * HOUR, clock: await clockOf(ctx, m) });

export const scenarios: Scenario[] = [
  {
    says: "the GM's one read holds who is where in the town, a hidden place too, and the empty places of what is not built yet; a player or an outsider who asks for it gets nothing at all",
    mirrors: mirrors('private.gm_scene_part_town and public.scene_for_gm'),
    async run(ctx) {
      const m = await inTown(ctx);
      await go(ctx, 'gm', m, [m.h.wren], CELLAR);
      const answer = await answerOf(ctx, 'gm', m);
      expect(answer.parts?.town, ctx.side).toMatchObject({ shops: [], orders: [], rooms: [], arrival: null });
      const { town } = gmSceneOf(answer);
      expect(town?.where.get(m.h.wren.id), ctx.side).toEqual({ townId: m.market.id, townName: TOWN, at: { key: CELLAR.key, name: CELLAR.name, mapNumber: NUMBERS.cellar } });
      expect(town?.where.get(m.h.ash.id), ctx.side).toEqual({ townId: m.market.id, townName: TOWN, at: null });
      expect([...town!.here], ctx.side).toEqual([[1, m.market.id]]);
      for (const who of ['playerA', 'playerB', 'outsider'] as const) {
        const theirs = await answerOf(ctx, who, m);
        expect(theirs, `${who} (${ctx.side})`).toEqual({ refused: true });
        expect(leaksIn(readText(theirs), wordsOf(CELLAR, NUMBERS.cellar)), `${who} (${ctx.side})`).toEqual([]);
      }
    },
  },
  {
    says: 'a light burns nothing over a day in a town, on the town\'s page and at a place in it; it burns on from there once the character has left, and an Undo of the day leaves it as it was',
    mirrors: mirrors('private.burn_lights and private.lights_kept_in_town'),
    async run(ctx) {
      const m = await inTown(ctx);
      await light(ctx, m.h.wren);
      await light(ctx, m.h.ash);
      await go(ctx, 'gm', m, [m.h.ash], SMITHY);
      const left = async () => [await hoursLeft(ctx, m, m.h.wren), await hoursLeft(ctx, m, m.h.ash)];
      await pass(ctx, m, DAY);
      expect(await left(), `after a day (${ctx.side})`).toEqual([6, 6]);
      const eventId = await ctx.read('gm', (db, user) => latestClockMove(db, m.h.campaign.id, user.id));
      await ctx.undo('gm', { campaignId: m.h.campaign.id, eventId: String(eventId) });
      expect(await left(), `after the Undo (${ctx.side})`).toEqual([6, 6]);

      // Wren leaves with the party; Ash stays in the town.
      await leaveWithout(ctx, m, m.h.ash, m.hut);
      await pass(ctx, m, 2 * HOUR);
      expect(await left(), `two hours out (${ctx.side})`).toEqual([4, 6]);
      await pass(ctx, m, 4 * HOUR);
      expect(await left(), `burnt out on the way (${ctx.side})`).toEqual([null, 6]);
    },
  },
  {
    says: "a hireling that stays in the town with its player's character burns no light there while the party is away; one that goes with the party does",
    mirrors: mirrors('private.lights_kept_in_town'),
    async run(ctx) {
      const m = await inTown(ctx);
      const stays = await ctx.build.character(m.h.campaign, { owner: 'playerB', name: 'Tob the Porter', kind: 'hireling' });
      const goes = await ctx.build.character(m.h.campaign, { owner: 'playerA', name: 'Nell the Porter', kind: 'hireling' });
      await light(ctx, stays);
      await light(ctx, goes);
      await leaveWithout(ctx, m, m.h.ash, m.hut);
      await pass(ctx, m, 2 * HOUR);
      expect([await hoursLeft(ctx, m, stays), await hoursLeft(ctx, m, goes)], ctx.side).toEqual([6, 4]);
    },
  },
  {
    says: 'a party on an expedition that stands in a town burns no light there; the walk out of the town and the walk back to it burn theirs',
    mirrors: mirrors('private.burn_lights and private.lights_kept_in_town'),
    async run(ctx) {
      const m = await inTheMarket(ctx);
      await light(ctx, m.h.wren);
      await pass(ctx, m, DAY);
      expect(await hoursLeft(ctx, m, m.h.wren), `in the town (${ctx.side})`).toBe(6);
      await walk(ctx, m, m.hut, 1);
      expect(await hoursLeft(ctx, m, m.h.wren), `the walk out (${ctx.side})`).toBe(5);
      await pass(ctx, m, HOUR);
      expect(await hoursLeft(ctx, m, m.h.wren), `at the hut (${ctx.side})`).toBe(4);
      await walk(ctx, m, m.market, 2);
      expect(await hoursLeft(ctx, m, m.h.wren), `the walk back (${ctx.side})`).toBe(2);
      await pass(ctx, m, DAY);
      expect(await hoursLeft(ctx, m, m.h.wren), `in the town again (${ctx.side})`).toBe(2);
    },
  },
];
