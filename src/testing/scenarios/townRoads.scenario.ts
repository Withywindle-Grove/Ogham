// What a player reads of the ways out of a town (#2254, #2255; docs/specs/town.md, TWN14, L2, L5 and L12): the mark `way_out`
// on a road that they can name by its own eye. A road that is hidden sends no name, no mark and no count, to one who stayed
// behind too. The world: stiltMarket.ts with three roads. Every name is invented.
import { expect } from 'vitest';
import type { TownPlaceRef } from '../../modules/expedition/town.ts';
import { everything } from './heron.ts';
import { endTrip, everyTownRead, go, leaveWithout } from './inTown.ts';
import { eye, inMarket, inTheMarket, keyEye, type Market, SMITHY, wordsOf } from './stiltMarket.ts';
import type { Row } from './sceneBuilder.ts';
import { leaksIn, logRead, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const mirrors = { rule: 'private.town_names_in in the migration of #2254 (…_town_2254_suggest_way_out.sql)', test: 'supabase/tests/town-scenarios.test.ts (this scenario)' };

/** One road for an eye, one that the pack hides, and one whose mark the pack keeps for the GM. */
const road = (id: string, name: string): TownPlaceRef => ({ key: `place:${id}`, name, group: 'other' });
const [STAIR, TUNNEL, GATE] = [road('ferry-stair', 'The Ferry Stair'), road('eel-tunnel', 'The Eel Tunnel'), road('mud-gate', 'The Mud Gate')];
const entry = (at: TownPlaceRef, key: string, more: Row = {}): Row => ({ id: at.key.slice('place:'.length), name: at.name, type: 'location', parentId: 'market', key, wayOut: true, ...more });
const ROADS: Row[] = [entry(STAIR, '781'), entry(TUNNEL, '782', { hidden: true }), entry(GATE, '783', { gmOnly: ['wayOut'] })];
const MARKS = ['way_out', 'wayOut'];

/** The party between expeditions in the market, whose places are these. */
async function market(ctx: ScenarioContext, locations: Row[]): Promise<Market> {
  const m = await inTheMarket(ctx, { locations });
  await endTrip(ctx, m);
  return m;
}
/** The names of the town in the Scene's read, as they are sent. */
const names = (ctx: ScenarioContext, who: Who, m: Market): Promise<Row[]> =>
  ctx.read(who, async (db) => {
    const { data } = await db.rpc('scene_for_players', { campaign: m.h.campaign.id });
    return (data as unknown as { parts: { town_known: { names: Row[] } } }).parts.town_known.names;
  });
const marked = async (ctx: ScenarioContext, who: Who, m: Market) => (await names(ctx, who, m)).filter((n) => 'way_out' in n).map((n) => [n.name, n.way_out]);
/** All that a player's device can get: every read, the three of the Scene, the tables, and the log. */
const allOf = async (ctx: ScenarioContext, who: Who, m: Market): Promise<string> => {
  const campaign = m.h.campaign.id;
  const small = await ctx.read(who, async (db) => readText([(await db.rpc('scene_now_for_players', { campaign })).data, (await db.rpc('scene_ways_for_players', { campaign })).data]));
  return (await everyTownRead(ctx, who, m)) + (await everything(ctx, who, m.h)).all + (await logRead(ctx, who, campaign)).all + small;
};

export const scenarios: Scenario[] = [
  {
    says: 'a road out of the town says that it is one only to a player who reads its name by its own eye, or whose character the GM put there; one that is hidden sends no name, no mark and no count, and a mark that the pack keeps for the GM is not sent (L2, L5)',
    mirrors,
    async run(ctx) {
      const m = await market(ctx, [...inMarket(), ...ROADS]);
      // Shut: nothing of any road. The same with another place open, and with the map's key.
      for (const who of ['playerA', 'playerB'] as const) {
        expect(leaksIn(await allOf(ctx, who, m), [...wordsOf(STAIR, '781'), ...wordsOf(TUNNEL, '782'), ...wordsOf(GATE, '783'), ...MARKS]), `every eye shut, ${who} (${ctx.side})`).toEqual([]);
        expect(await names(ctx, who, m), `no count, ${who} (${ctx.side})`).toHaveLength(0);
      }
      await eye(ctx, m, SMITHY, true);
      expect(await names(ctx, 'playerA', m), `another place open (${ctx.side})`).toHaveLength(1);
      await keyEye(ctx, m, true);
      expect(await marked(ctx, 'playerA', m), `the map's key open (${ctx.side})`).toEqual([]);
      await keyEye(ctx, m, false);

      // Put there by the GM: told to that character's player alone.
      await go(ctx, 'gm', m, [m.h.wren], STAIR);
      expect(await marked(ctx, 'playerA', m), `who is there (${ctx.side})`).toEqual([[STAIR.name, true]]);
      expect(leaksIn(await allOf(ctx, 'playerB', m), [...wordsOf(STAIR, '781'), ...MARKS]), `the other player (${ctx.side})`).toEqual([]);

      // Its own eye: told to both. A gate whose mark the pack keeps for the GM is named, and says no more than a house.
      await eye(ctx, m, STAIR, true);
      await eye(ctx, m, GATE, true);
      for (const who of ['playerA', 'playerB'] as const) expect(await marked(ctx, who, m), `its eye open, ${who} (${ctx.side})`).toEqual([[STAIR.name, true]]);
      expect((await names(ctx, 'playerB', m)).map((n) => n.name), `the gate is named (${ctx.side})`).toContain(GATE.name);
      await eye(ctx, m, STAIR, false);
      expect(await marked(ctx, 'playerB', m), `its eye shut again (${ctx.side})`).toEqual([]);
      expect(await ctx.read('outsider', async (db) => JSON.stringify((await db.rpc('scene_for_players', { campaign: m.h.campaign.id })).data)), `an outsider (${ctx.side})`).not.toContain('way_out');
    },
  },
  {
    says: 'one who stays in the town while the party is away reads nothing of a hidden road, and the mark of a road only with its own eye (L12)',
    mirrors,
    async run(ctx) {
      const m = await market(ctx, [...inMarket(), ...ROADS]);
      await leaveWithout(ctx, m, m.h.ash, m.hut);
      expect(leaksIn(await allOf(ctx, 'playerB', m), [...wordsOf(STAIR, '781'), ...wordsOf(TUNNEL, '782'), ...wordsOf(GATE, '783'), ...MARKS]), `every eye shut (${ctx.side})`).toEqual([]);
      expect(await names(ctx, 'playerB', m), `no count (${ctx.side})`).toHaveLength(0);
      await eye(ctx, m, STAIR, true);
      expect(await marked(ctx, 'playerB', m), `its eye open (${ctx.side})`).toEqual([[STAIR.name, true]]);
      expect(leaksIn(await allOf(ctx, 'playerB', m), [...wordsOf(TUNNEL, '782'), ...wordsOf(GATE, '783')]), `the others (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: 'a town with a hidden road and a town with none give a player the same names, byte for byte (L5)',
    mirrors,
    async run(ctx) {
      const answer = async (locations: Row[]) => {
        const m = await market(ctx, locations);
        await eye(ctx, m, SMITHY, true);
        return JSON.stringify(await names(ctx, 'playerA', m)).replaceAll(m.market.id, 'the town');
      };
      const none = await answer(inMarket());
      expect(none, `the smithy is there (${ctx.side})`).toContain(SMITHY.name);
      expect(await answer([...inMarket(), ...ROADS]), ctx.side).toBe(none);
    },
  },
];
