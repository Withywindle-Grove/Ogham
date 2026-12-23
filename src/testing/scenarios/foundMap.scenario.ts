// A level shown whole, on a map whose walls leave the rock open (#1816; hard rule 5): what players' devices are sent is
// the same whether or not a room lies hidden in that rock. The leak comes first. Every name is invented ("The Gull
// Tower"): a hall of two by two squares in a floor of nine by six, open to the rock at its foot, and a closet behind a
// secret door in the hall's east wall.
import { expect } from 'vitest';
import { loadBigMapLevels, loadGridMoves } from '../../modules/expedition/bigMap.ts';
import { addLevelGrid, hideGridReveal, loadLevelForPlayers, placeParty, revealGrid, sendLevelView, setLevelView, stepParty, type GridWall, type Square } from '../../modules/expedition/dungeonMaps.ts';
import { revealWay } from '../../modules/expedition/dungeonTurn.ts';
import { openSquares } from '../../modules/expedition/levelReach.ts';
import { CISTERN_WAY, ROAD, sendTies, tower, upright, type Entry, type Tower } from './gullTower.ts';
import type { Scenario, ScenarioContext } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20261223230000_rock_1816_found_map.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario)' });

const FLOOR = { width: 9, height: 6, feet: 5, pixels: 70 };
/** A line along the top of row y, over column x. */
const level = (x: number, y: number): GridWall => ({ line: [[x, y], [x + 1, y]], squares: [[x, y - 1], [x, y]] });
const HALL = [level(1, 1), level(2, 1), upright(1, 1), upright(1, 2), level(2, 3)];
const CLOSET = [level(3, 1), level(4, 1), level(3, 3), level(4, 3), upright(5, 1), upright(5, 2)];
const CLOSET_DOOR = { ...upright(3, 1), closed: true };
const CLOSET_WAY: Entry = { ...CISTERN_WAY, id: 'gt-closet-way', door: { x: 3, y: 1.5 } };
const CLOSET_SQUARES: Square[] = [[3, 1], [4, 1], [3, 2], [4, 2]];

/** The floor with the closet, or the same floor with plain rock there. */
async function floor(ctx: ScenarioContext, closet: boolean): Promise<{ t: Tower; gridId: string }> {
  const t = await tower(ctx, closet ? [ROAD, CLOSET_WAY] : [ROAD]);
  const map = await ctx.build.file(t.campaign, { visibility: 'gm', kind: 'map' });
  const walls = [...HALL, upright(3, 2), ...(closet ? CLOSET : [upright(3, 1)])];
  const made = await ctx.as('gm', addLevelGrid, { campaignId: t.campaign.id, placeId: t.ground.id, assetId: map.id, ...FLOOR, walls, doors: closet ? [CLOSET_DOOR] : [] });
  await sendTies(ctx, t);
  return { t, gridId: made.id };
}

/** "The whole level", as Reveal sends it; the reveal's id. */
async function showWhole(ctx: ScenarioContext, t: Tower, gridId: string): Promise<string> {
  const squares = await ctx.read('gm', async (db) => {
    const dungeon = await loadBigMapLevels(db, t.campaign.id, { pack: { packId: t.packId, entryId: 'gt-ground' } });
    if (!dungeon || dungeon === 'none') throw new Error('The GM reads no dungeon.');
    return openSquares(dungeon, dungeon.at, (await loadGridMoves(db, t.campaign.id)) ?? []);
  });
  return (await ctx.as('gm', revealGrid, { campaignId: t.campaign.id, gridId, label: 'The whole Ground floor', squares, whole: true })).id;
}

/** The party stands in the hall and passes the secret door; the GM's device sends every door as in sight. */
async function walkPast(ctx: ScenarioContext, t: Tower, gridId: string, doors: number[]) {
  await ctx.as('gm', placeParty, { campaignId: t.campaign.id, group: 1, gridId, at: [1, 1] });
  await ctx.as('gm', stepParty, { campaignId: t.campaign.id, group: 1, gridId, path: [[2, 1]], sight: { doors, rooms: [{ number: '1', at: [1, 1] }] } });
}

/** Everything Player A is sent of the level; `same`: without what is each campaign's own (two ids, one time). */
async function sent(ctx: ScenarioContext, gridId: string): Promise<Record<string, unknown>> {
  const { data, error } = await ctx.read('playerA', async (db) => await db.rpc('level_for_players', { grid: gridId }));
  if (error || !data) throw new Error(`Player A reads no level: ${error?.message ?? 'nothing sent'}`);
  return data as Record<string, unknown>;
}
const same = (read: Record<string, unknown>) => ({ ...read, grid: null, place: null, fresh: typeof read.fresh });

export const scenarios: Scenario[] = [
  {
    says: 'a level shown whole reads the same with a hidden room in its open rock and without one, also after the party walked past the secret door',
    mirrors: mirrors('public.level_for_players and public.reveal_grid'),
    async run(ctx) {
      const reads: Record<string, unknown>[][] = [];
      for (const closet of [true, false]) {
        const { t, gridId } = await floor(ctx, closet);
        await showWhole(ctx, t, gridId);
        const shown = same(await sent(ctx, gridId));
        await walkPast(ctx, t, gridId, closet ? [0] : []);
        reads.push([shown, same(await sent(ctx, gridId))]);
      }
      expect(reads[0]).toEqual(reads[1]);
      expect(reads[0]![0]).toMatchObject({ found: true, squares: [], walls: [], doors: [], looks: [] });
    },
  },
  {
    says: 'a level explored square by square, or shown room by room, still sends its squares and is not a found map',
    mirrors: mirrors('public.level_for_players'),
    async run(ctx) {
      const { t, gridId } = await floor(ctx, true);
      await walkPast(ctx, t, gridId, [0]);
      await ctx.as('gm', revealGrid, { campaignId: t.campaign.id, gridId, label: '7. Well', squares: [[7, 4]] });
      const read = (await ctx.read('playerA', (db) => loadLevelForPlayers(db, gridId)))!;
      expect([read.found, read.squares]).toEqual([false, [[1, 1], [2, 1], [7, 4]]]);
      expect(read.walls.length).toBeGreaterThan(0);
    },
  },
  {
    says: 'a level shown whole and hidden again is no found map any more, and only the squares walked are sent',
    mirrors: mirrors('public.level_for_players and private.grid_reveal_rules'),
    async run(ctx) {
      const { t, gridId } = await floor(ctx, true);
      await walkPast(ctx, t, gridId, []);
      const reveal = await showWhole(ctx, t, gridId);
      await ctx.as('gm', hideGridReveal, { campaignId: t.campaign.id, revealId: reveal });
      expect(await sent(ctx, gridId)).toMatchObject({ found: false, squares: [[1, 1], [2, 1]] });
      expect((await ctx.stored('grid_reveals', { id: reveal }))[0]).toMatchObject({ whole: true, hidden: true });
    },
  },
  {
    says: 'the time of the newest ground changes when players see new ground, and not when the GM stores something or shows what they know',
    mirrors: mirrors('public.level_for_players'),
    async run(ctx) {
      const { t, gridId } = await floor(ctx, true);
      const { campaign } = t;
      await showWhole(ctx, t, gridId);
      const first = (await sent(ctx, gridId)).fresh;
      expect(first).toEqual(expect.any(String));
      // A walk over known ground, the doors sent again, a known room shown, a picture stored, and the secret door shown.
      await walkPast(ctx, t, gridId, [0]);
      await sendTies(ctx, t);
      await ctx.as('gm', revealGrid, { campaignId: campaign.id, gridId, label: '1. Hall', squares: [[1, 1], [2, 1], [1, 2], [2, 2]] });
      const image = new Blob(['the ground floor, painted'], { type: 'image/png' });
      const copy = await ctx.as('gm', sendLevelView, { campaignId: campaign.id, gridId, viewAssetId: null, name: 'Map', image });
      await ctx.as('gm', setLevelView, { campaignId: campaign.id, gridId, group: 1, assetId: copy });
      await ctx.as('gm', sendLevelView, { campaignId: campaign.id, gridId, viewAssetId: copy, name: 'Map', image });
      await ctx.as('gm', revealWay, { campaignId: campaign.id, packId: t.packId, route: 'gt-closet-way', label: '', shown: true });
      expect((await sent(ctx, gridId)).fresh).toBe(first);
      // The closet itself, shown by hand.
      await ctx.as('gm', revealGrid, { campaignId: campaign.id, gridId, label: '2. Closet', squares: CLOSET_SQUARES });
      expect((await sent(ctx, gridId)).fresh).not.toBe(first);
    },
  },
  {
    says: 'a level whose one room is shown can still be shown whole',
    mirrors: mirrors('public.reveal_grid'),
    async run(ctx) {
      const { t, gridId } = await floor(ctx, false);
      const squares = Array.from({ length: FLOOR.width * FLOOR.height }, (_, i): Square => [i % FLOOR.width, Math.floor(i / FLOOR.width)]);
      await ctx.as('gm', revealGrid, { campaignId: t.campaign.id, gridId, label: '1. Hall', squares });
      await showWhole(ctx, t, gridId);
      expect((await sent(ctx, gridId)).found).toBe(true);
      await expect(showWhole(ctx, t, gridId)).rejects.toThrow('That room is shown already.');
    },
  },
];
