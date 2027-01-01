// A level's grid with no map file (#1862; docs/specs/crosshatch-maps.md, CM3): place.drawGrid keeps one made from the pack's
// squares, and all that a map file's grid does works on it. Every name is invented ("The Gull Tower").
import { expect } from 'vitest';
import { loadLog } from '../../core/events.ts';
import { loadBigMapLevels, type BigMapLevels } from '../../modules/expedition/bigMap.ts';
import { drawLevelGrid } from '../../modules/expedition/drawnGrid.ts';
import { loadLevelForPlayers, revealGrid, type GridWall } from '../../modules/expedition/dungeonMaps.ts';
import { revealWay } from '../../modules/expedition/dungeonTurn.ts';
import { readLevelMap } from '../../modules/expedition/levelMap.ts';
import { packGrid, type PackGrid } from '../../modules/expedition/packGrid.ts';
import { readablePlaceEntry } from '../../modules/expedition/placeFromPack.ts';
import { loadPackPlaceEntry } from '../../modules/expedition/placePlay.ts';
import { CISTERN_DOOR, CISTERN_WAY, keepMap, level, linesOf, ROAD, sendTies, STORE_DOOR, STORE_WAY, tower, upright, walkIn, type Tower } from './gullTower.ts';
import type { Scenario, ScenarioContext } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20270102000620_scene_1862_drawn_grid.sql';
const mirrors = { rule: `public.draw_level_grid in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario)' };

/** The ground floor from the pack's squares alone: the hall, the store and the cistern, 9 by 2 squares; the cistern's door
 *  is a hidden way's. */
const SQUARES = {
  columns: 9,
  rows: 2,
  squareFeet: 5,
  rooms: [{ key: '1', squares: [[0, 0, 3, 2]] }, { key: '2', squares: [[3, 0, 6, 2]] }, { key: '3', squares: [[6, 0, 9, 2]] }],
  doors: [{ x: 3, y: 0.5 }],
};
const GROUND: PackGrid = packGrid(readLevelMap({ vtt: SQUARES })!, { hiddenDoors: [CISTERN_WAY.door as { x: number; y: number }], waySquares: [{ x: 0, y: 0, hidden: false }] })!;

const draw = (ctx: ScenarioContext, t: Tower, grid: PackGrid = GROUND) => ctx.as('gm', drawLevelGrid, { campaignId: t.campaign.id, placeId: t.ground.id, ...grid });
const live = async (ctx: ScenarioContext, t: Tower) => (await ctx.stored('level_grids', { place_id: t.ground.id })).filter((g) => !g.replaced && !g.undone).map((g) => g.id);
/** What the database answers when it is asked for a grid that the app would not make. */
const answer = (ctx: ScenarioContext, t: Tower, grid: Partial<PackGrid>) =>
  ctx.read('gm', async (db) => {
    const { width, height, feet, walls, doors } = { ...GROUND, ...grid };
    return (await db.rpc('draw_level_grid', { place: t.ground.id, width, height, feet, walls: JSON.parse(JSON.stringify(walls)), doors: JSON.parse(JSON.stringify(doors)) })).error?.message;
  });

export const scenarios: Scenario[] = [
  {
    says: 'a level with no map file gets one grid: two devices at once, and one that asks again, are given the same, unchanged',
    mirrors,
    async run(ctx) {
      const t = await tower(ctx, [ROAD, STORE_WAY, CISTERN_WAY]);
      const [one, two] = await Promise.all([draw(ctx, t), draw(ctx, t)]);
      expect(two.id, ctx.side).toBe(one.id);
      expect((await draw(ctx, t, { ...GROUND, width: 20, feet: 10 })).id, `asked with other squares (${ctx.side})`).toBe(one.id);
      const kept = await ctx.stored('level_grids', { place_id: t.ground.id });
      expect(kept, ctx.side).toHaveLength(1);
      expect(kept[0], ctx.side).toMatchObject({ asset_id: null, width: 9, height: 2, feet: 5, pixels: 70, replaced: false, undone: false });
      expect(linesOf(kept[0]!.doors as { line: unknown }[]), ctx.side).toEqual(linesOf([STORE_DOOR, CISTERN_DOOR]));
    },
  },
  {
    says: 'a drawn grid is an event for the GM alone, and no line of the log',
    mirrors: { ...mirrors, rule: `the trigger log_change of public.level_grids, for public.draw_level_grid in ${MIGRATION}` },
    async run(ctx) {
      const t = await tower(ctx, [ROAD, STORE_WAY, CISTERN_WAY]);
      const { id } = await draw(ctx, t);
      expect((await ctx.stored('events', { target_id: id })).map((e) => [e.type, e.audience]), ctx.side).toEqual([['level_grids.insert', 'gm']]);
      const lines = await ctx.read('gm', (db) => loadLog(db, t.campaign.id, { verbose: true }));
      expect(lines?.events.length, ctx.side).toBeGreaterThan(0);
      expect(lines?.events.filter((e) => e.targetId === id), ctx.side).toEqual([]);
    },
  },
  {
    says: "a map file added later takes a drawn grid's place, and its Undo puts the drawn one back",
    mirrors,
    async run(ctx) {
      const t = await tower(ctx, [ROAD, STORE_WAY, CISTERN_WAY]);
      const drawn = (await draw(ctx, t)).id;
      const file = await keepMap(ctx, t, [STORE_DOOR]);
      expect(await live(ctx, t), `the file's (${ctx.side})`).toEqual([file]);
      expect((await draw(ctx, t)).id, `asked again: the file's stays (${ctx.side})`).toBe(file);
      const [made] = (await ctx.stored('events', { target_id: file })).filter((e) => e.type === 'place.addGrid' && !e.before);
      await ctx.undo('gm', { campaignId: t.campaign.id, eventId: String(made!.id) });
      expect(await live(ctx, t), `after the Undo (${ctx.side})`).toEqual([drawn]);
    },
  },
  {
    says: 'a large drawn grid keeps fewer pixels a square, so that a copy cut at its size is no larger than a kept map',
    mirrors,
    async run(ctx) {
      const t = await tower(ctx, [ROAD, STORE_WAY, CISTERN_WAY]);
      const { id } = await draw(ctx, t, { ...GROUND, width: 100, height: 40 });
      expect(await ctx.stored('level_grids', { id }), ctx.side).toMatchObject([{ width: 100, height: 40, pixels: 24 }]);
    },
  },
  {
    says: "the GM's map reads a drawn grid with the app's drawing for both sides, and a map file's with its own picture",
    mirrors,
    async run(ctx) {
      const t = await tower(ctx, [ROAD, STORE_WAY, CISTERN_WAY]);
      const ground = async () => {
        const dungeon = await ctx.read('gm', (db) => loadBigMapLevels(db, t.campaign.id, { pack: { packId: t.packId, entryId: 'gt-ground' } }));
        const { grid, pictures } = (dungeon as BigMapLevels).levels[0]!;
        return { picture: grid?.assetId === null ? 'none' : typeof grid?.assetId, pictures };
      };
      await draw(ctx, t);
      expect(await ground(), `drawn (${ctx.side})`).toEqual({ picture: 'none', pictures: { gm: { from: 'drawing' }, players: { from: 'drawing' } } });
      await keepMap(ctx, t, [STORE_DOOR]);
      expect(await ground(), `the file's (${ctx.side})`).toEqual({ picture: 'string', pictures: { gm: { from: 'kept' }, players: { from: 'kept' } } });
    },
  },
  {
    says: 'a level nobody has been to gets its place with its grid, once, with no line of the log and nothing for the players',
    mirrors: { ...mirrors, rule: `public.draw_level_grid in ${MIGRATION}, in one request with public.make_place_from_pack` },
    async run(ctx) {
      const t = await tower(ctx, [ROAD, STORE_WAY, CISTERN_WAY]);
      const whole = await ctx.read('gm', (db) => loadPackPlaceEntry(db, t.packId, 'gt-cellar'));
      const entry = readablePlaceEntry(whole!);
      const first = await ctx.as('gm', drawLevelGrid, { campaignId: t.campaign.id, entry, ...GROUND });
      expect((await ctx.as('gm', drawLevelGrid, { campaignId: t.campaign.id, entry, ...GROUND })).id, `asked again (${ctx.side})`).toBe(first.id);
      const cellars = await ctx.stored('places', { campaign_id: t.campaign.id, pack_entry_id: 'gt-cellar' });
      expect(cellars, ctx.side).toHaveLength(1);
      expect(await ctx.stored('level_grids', { place_id: cellars[0]!.id }), ctx.side).toMatchObject([{ id: first.id, asset_id: null }]);
      const lines = await ctx.read('gm', (db) => loadLog(db, t.campaign.id));
      expect(lines?.events.filter((e) => e.targetId === cellars[0]!.id || e.targetId === first.id), ctx.side).toEqual([]);
      const seen = await ctx.read('playerA', async (db) => (await db.from('places').select('id').eq('campaign_id', t.campaign.id)).data ?? []);
      expect(seen, `a player's places (${ctx.side})`).toEqual([]);
      expect(await ctx.read('playerA', (db) => loadLevelForPlayers(db, first.id)), `a player's level (${ctx.side})`).toBeNull();
    },
  },
  {
    says: 'the party walks on a drawn grid as on any: players read its marker and the doors they know, no squares and no hidden door until the GM shows its way',
    mirrors: { ...mirrors, rule: `public.level_for_players and public.send_door_ties, on a grid of public.draw_level_grid in ${MIGRATION}` },
    async run(ctx) {
      const t = await tower(ctx, [ROAD, STORE_WAY, CISTERN_WAY]);
      const { id } = await draw(ctx, t);
      expect(await ctx.read('playerA', (db) => loadLevelForPlayers(db, id)), `not known yet (${ctx.side})`).toBeNull();
      await walkIn(ctx, t, id);
      const walked = await level(ctx, id);
      // The drawing holds what they explored (#1863), also before the first one is sent (#1865).
      expect(walked, ctx.side).toMatchObject({ drawn: true, squares: [], walls: [] });
      expect(walked.markers, ctx.side).toEqual([{ group: 1, at: [5, 0] }]);
      expect(walked.viewAssetId, ctx.side).toBeNull();
      // A level with a hidden way holds every door back until the GM's device has sent which door is which way.
      expect(walked.doors, `doors not sent yet (${ctx.side})`).toEqual([]);
      await sendTies(ctx, t);
      expect(linesOf((await level(ctx, id)).doors), `the plain door alone (${ctx.side})`).toEqual(linesOf([STORE_DOOR]));
      await ctx.as('gm', revealWay, { campaignId: t.campaign.id, packId: t.packId, route: 'gt-cistern-way', label: 'The cistern', shown: true });
      expect(linesOf((await level(ctx, id)).looks), `found (${ctx.side})`).toEqual(linesOf([STORE_DOOR, CISTERN_DOOR]));
      await ctx.as('gm', revealGrid, { campaignId: t.campaign.id, gridId: id, label: 'Cistern', squares: [[8, 1]] });
      expect((await level(ctx, id)).squares, `a room shown (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: 'a grid that does not fit is refused: its size, its feet, a wall or a door outside it; and one of a place taken back',
    mirrors,
    async run(ctx) {
      const t = await tower(ctx, [ROAD, STORE_WAY, CISTERN_WAY]);
      const outside: GridWall = upright(12, 0);
      expect(await answer(ctx, t, { width: 501 }), ctx.side).toBe("A map's grid is 1 to 500 squares each way.");
      expect(await answer(ctx, t, { height: 0 }), ctx.side).toBe("A map's grid is 1 to 500 squares each way.");
      expect(await answer(ctx, t, { feet: 0 }), ctx.side).toBe('A square is 1 to 1000 feet.');
      expect(await answer(ctx, t, { walls: [outside] }), ctx.side).toBe("That level's walls can't be read.");
      expect(await answer(ctx, t, { doors: [{ ...outside, closed: true }] }), ctx.side).toBe("That level's doors can't be read.");
      expect(await ctx.stored('level_grids', { place_id: t.ground.id }), `nothing kept (${ctx.side})`).toEqual([]);
      const gone = await ctx.build.place(t.campaign, { name: 'The loft' });
      expect((await ctx.read('gm', async (db) => db.from('places').update({ undone: true }).eq('id', gone.id).select('undone'))).data, ctx.side).toMatchObject([{ undone: true }]);
      expect(await answer(ctx, { ...t, ground: gone }, {}), ctx.side).toBe("That place isn't in this campaign.");
    },
  },
];
