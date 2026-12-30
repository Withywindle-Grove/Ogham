// A secret door cut through a thick wall (#1590; docs/specs/scene-build.md, SB21; hard rule 5). A map file draws such a
// wall as two faces, each inside a square, and the door's passage as two short side walls between them. Closing the door
// alone leaves the gap in the faces and the side walls: whoever reads the data finds the door. Every name is invented
// ("The Gull Tower"): the wall between the store and the cistern, 0.2 of a square to each side of the grid's line.
import { expect } from 'vitest';
import { loadLevelForPlayers, type GridDoor, type GridWall } from '../../modules/expedition/dungeonMaps.ts';
import { canStep } from '../../modules/expedition/gridPath.ts';
import { wallPieces } from '../../modules/expedition/levelFile.ts';
import { playersLineLevel } from '../../modules/expedition/playersLine.ts';
import { CISTERN_DOOR, CISTERN_WAY, keepMap, ROAD, sendTies, SIZE, STORE_DOOR, STORE_WAY, tower, upright, walkIn, type Entry } from './gullTower.ts';
import type { Scenario, ScenarioContext } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20270102001070_maps_1590_1619_1863.sql';
const mirrors = { rule: `public.level_for_players and private.wall_edges in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario)' };

/** A wall of the file from one point to another, cut into pieces as the app cuts it. */
const line = (x0: number, y0: number, x1: number, y1: number): GridWall[] => wallPieces([{ from: { x: x0, y: y0 }, to: { x: x1, y: y1 } }], SIZE.width, SIZE.height);
/** The hall's thin wall, as in the other scenarios. */
const HALL_WALL = upright(3, 1);
/** The thick wall whole, and with a passage a little over half a square wide cut through it on row 0. */
const SOLID = [...line(5.8, 0, 5.8, 2), ...line(6.2, 0, 6.2, 2)];
const CUT = [5.8, 6.2].flatMap((x) => [...line(x, 0, x, 0.2), ...line(x, 0.8, x, 2)]).concat(line(5.8, 0.2, 6.2, 0.2), line(5.8, 0.8, 6.2, 0.8));
/** The door in the passage: in the middle of the wall, at its near face or at its far one. */
const doorAt = (x: number): GridDoor => ({ line: [[x, 0.2], [x, 0.8]], squares: x < 6 ? [[5, 0]] : x > 6 ? [[6, 0]] : CISTERN_DOOR.squares, closed: true, secret: true });

/** Everything Player A is sent of the ground floor once the party stood at the thick wall, without what is each campaign's own. */
async function readAtTheWall(ctx: ScenarioContext, routes: Entry[], walls: GridWall[], doors: GridDoor[]) {
  const t = await tower(ctx, routes);
  const gridId = await keepMap(ctx, t, [STORE_DOOR, ...doors], [HALL_WALL, ...walls]);
  await sendTies(ctx, t);
  await walkIn(ctx, t, gridId, { doors: [0, ...doors.map((_, i) => i + 1)], rooms: [] });
  const { data, error } = await ctx.read('playerA', async (db) => await db.rpc('level_for_players', { grid: gridId }));
  if (error || !data) throw new Error(`Player A reads no level: ${error?.message ?? 'nothing sent'}`);
  const read = data as Record<string, unknown>;
  return { ...read, grid: null, place: null, fresh: typeof read.fresh };
}

export const scenarios: Scenario[] = [
  {
    says: 'a level with a secret door cut through a thick wall reads exactly as the level with that wall whole',
    mirrors,
    async run(ctx) {
      const whole = await readAtTheWall(ctx, [ROAD, STORE_WAY], SOLID, []);
      for (const x of [6, 5.8, 6.2]) {
        const way = { ...CISTERN_WAY, door: { x, y: 0.5 } };
        expect(await readAtTheWall(ctx, [ROAD, STORE_WAY, way], CUT, [doorAt(x)]), `the door at ${x} (${ctx.side})`).toEqual(whole);
      }
    },
  },
  {
    says: 'a secret door in a wall off the grid’s lines, and one in the wall along the map’s own edge, read as plain wall',
    mirrors,
    async run(ctx) {
      // The store's far wall is thin and stands 0.3 of a square before the grid's line.
      const off = (door: boolean) => (door ? [...line(5.7, 0, 5.7, 0.1), ...line(5.7, 0.9, 5.7, 2)] : line(5.7, 0, 5.7, 2));
      const offDoor: GridDoor = { line: [[5.7, 0.1], [5.7, 0.9]], squares: [[5, 0]], closed: true, secret: true };
      const plain = await readAtTheWall(ctx, [ROAD, STORE_WAY], off(false), []);
      expect(await readAtTheWall(ctx, [ROAD, STORE_WAY, { ...CISTERN_WAY, door: { x: 5.7, y: 0.5 } }], off(true), [offDoor]), `off the lines (${ctx.side})`).toEqual(plain);
      const edgeDoor: GridDoor = { line: [[4.1, 0], [4.9, 0]], squares: [[4, 0]], closed: true, secret: true };
      const toMoor: Entry = { ...CISTERN_WAY, id: 'gt-hatch', to: 'gt-moor', door: { x: 4.5, y: 0 } };
      const closed = await readAtTheWall(ctx, [ROAD, STORE_WAY], line(0, 0, 9, 0), []);
      expect(await readAtTheWall(ctx, [ROAD, STORE_WAY, toMoor], [...line(0, 0, 4.1, 0), ...line(4.9, 0, 9, 0)], [edgeDoor]), `in the map's edge (${ctx.side})`).toEqual(closed);
    },
  },
  {
    says: 'a wall is sent as the edges of the known squares that it shuts, so a player’s line still stops at it',
    mirrors,
    async run(ctx) {
      const t = await tower(ctx, [ROAD, STORE_WAY]);
      // A thick wall's face across row 0, a wall along the middles of row 1, a slanted one through a corner of the store,
      // and the grid's own border.
      const gridId = await keepMap(ctx, t, [], [...line(1.8, 0, 1.8, 1), ...line(4, 1.5, 6, 1.5), ...line(2.4, 1.2, 3.6, 0.2), ...line(5, 0, 6, 0)]);
      await sendTies(ctx, t);
      await walkIn(ctx, t, gridId, { doors: [], rooms: [] });
      const read = (await ctx.read('playerA', (db) => loadLevelForPlayers(db, gridId)))!;
      expect(read.walls, ctx.side).toEqual([
        { line: [[2, 0], [2, 1]], squares: [[1, 0], [2, 0]] },
        { line: [[2, 1], [3, 1]], squares: [[2, 0], [2, 1]] },
        { line: [[3, 0], [3, 1]], squares: [[2, 0], [3, 0]] },
        { line: [[3, 0], [4, 0]], squares: [[3, 0]] },
        { line: [[4, 1], [5, 1]], squares: [[4, 0], [4, 1]] },
        { line: [[5, 0], [6, 0]], squares: [[5, 0]] },
        { line: [[5, 1], [6, 1]], squares: [[5, 0], [5, 1]] },
      ]);
      const { walls } = playersLineLevel(read);
      expect([canStep(walls, [1, 0], [2, 0]), canStep(walls, [2, 0], [3, 0]), canStep(walls, [3, 0], [4, 0])], ctx.side).toEqual([false, false, true]);
    },
  },
];
