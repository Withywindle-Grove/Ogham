// A dungeon's doors as players read them (M11 of the Scene build, #1791, with #1802 and #1810; docs/specs/scene-build.md,
// SB21; hard rule 5). The leaks come first: nothing a player's device is sent shows a hidden door, or hints that one is
// left to find. Every name is invented ("The Gull Tower").
import { expect } from 'vitest';
import { loadBigMapLevels, loadGridMoves } from '../../modules/expedition/bigMap.ts';
import { addLevelGrid, loadLevelForPlayers, placeParty, revealGrid, sendLevelView, setLevelView, stepParty, type GridDoor, type GridWall, type Square } from '../../modules/expedition/dungeonMaps.ts';
import { levelFileGrid, loadLevelFile } from '../../modules/expedition/levelFile.ts';
import { openSquares } from '../../modules/expedition/levelReach.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson } from '../../modules/library/packFile.ts';
import type { CampaignHandle, PlaceHandle } from './sceneBuilder.ts';
import { readText, type Scenario, type ScenarioContext } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20261223170000_m11_1791_dungeon_doors.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario)' });

type Entry = Record<string, unknown> & { id: string };

/** An upright line between columns x-1 and x on row y, with the two squares it touches. */
const upright = (x: number, y: number): GridWall => ({ line: [[x, y], [x, y + 1]], squares: [[x - 1, y], [x, y]] });
/** The ground floor, 9 by 2 squares in three rooms of 3 columns: the hall, the store and the cistern. */
const SIZE = { width: 9, height: 2, feet: 5, pixels: 70 };
/** The hall's door to the store, and the store's to the cistern: each on row 0, over a wall on row 1. */
const STORE_DOOR: GridDoor = { ...upright(3, 0), closed: true };
const CISTERN_DOOR: GridDoor = { ...upright(6, 0), closed: true };
const WALLS = [upright(3, 1), upright(6, 1)];
const HALL_AND_STORE: Square[] = [[1, 0], [2, 0], [3, 0], [4, 0], [5, 0]];

const PLACES: Entry[] = [
  { id: 'gt-moor', name: 'The moor', type: 'area' },
  { id: 'gt', name: 'The Gull Tower', type: 'area' },
  { id: 'gt-ground', name: 'Ground floor', type: 'floor', parentId: 'gt', vtt: { file: 'maps/gull-ground.uvtt' } },
  { id: 'gt-hall', name: 'Gate hall', type: 'room', parentId: 'gt-ground', key: '1' },
  { id: 'gt-store', name: 'Store', type: 'room', parentId: 'gt-ground', key: '2' },
  { id: 'gt-cistern', name: 'Cistern', type: 'room', parentId: 'gt-ground', key: '3' },
  { id: 'gt-cellar', name: 'Cellar', type: 'floor', parentId: 'gt', vtt: { file: 'maps/gull-cellar.uvtt' } },
];
const travel = { value: 1, unit: 'turn' };
const ROAD: Entry = { id: 'gt-road', from: 'gt-moor', to: 'gt-hall', type: 'road', toSquare: { x: 0, y: 0 }, travel };
const STORE_WAY: Entry = { id: 'gt-store-way', from: 'gt-hall', to: 'gt-store', type: 'door', door: { x: 3, y: 0.5 }, travel };
const CISTERN_WAY: Entry = { id: 'gt-cistern-way', from: 'gt-store', to: 'gt-cistern', type: 'secret', hidden: true, door: { x: 6, y: 0.5 }, travel };
/** A hidden way into the cellar alone: the ground floor has no part in it. */
const TUNNEL: Entry = { id: 'gt-tunnel', from: 'gt-moor', to: 'gt-cellar', type: 'secret', hidden: true, toSquare: { x: 1, y: 1 }, travel };

interface Tower {
  campaign: CampaignHandle;
  packId: string;
  ground: PlaceHandle;
}

/** A campaign with the tower's pack and its ground floor's place; `groundId`: the id that place was made under. */
async function tower(ctx: ScenarioContext, routes: Entry[], { places = PLACES, groundId = 'gt-ground' } = {}): Promise<Tower> {
  const campaign = await ctx.build.campaign({ mode: 'adventure' });
  await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 4, meta: { id: 'gull-tower', name: 'The Gull Tower', version: '1.0.0', kind: 'adventure' }, locations: places, routes }));
  if (!read.ok) throw new Error(read.message);
  const packId = await ctx.as('gm', importPack, { pack: read.pack });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  const ground = await ctx.build.place(campaign, { name: 'Ground floor', pack_id: packId, pack_entry_id: groundId });
  return { campaign, packId, ground };
}

/** The ground floor's map kept beside its place, as place.addGrid does; its grid's id. */
async function keepMap(ctx: ScenarioContext, t: Tower, doors: readonly GridDoor[], walls: readonly GridWall[] = WALLS): Promise<string> {
  const map = await ctx.build.file(t.campaign, { visibility: 'gm', kind: 'map' });
  return (await ctx.as('gm', addLevelGrid, { campaignId: t.campaign.id, placeId: t.ground.id, assetId: map.id, ...SIZE, walls, doors })).id;
}

/** The party walks from the hall into the store and sees both doors. */
async function walkIn(ctx: ScenarioContext, t: Tower, gridId: string) {
  await ctx.as('gm', placeParty, { campaignId: t.campaign.id, group: 1, gridId, at: [0, 0] });
  await ctx.as('gm', stepParty, { campaignId: t.campaign.id, group: 1, gridId, path: HALL_AND_STORE });
}

/** "The whole level", as Reveal sends it for the ground floor. */
async function showWhole(ctx: ScenarioContext, t: Tower, gridId: string) {
  const squares = await ctx.read('gm', async (db) => {
    const dungeon = await loadBigMapLevels(db, t.campaign.id, { pack: { packId: t.packId, entryId: 'gt-ground' } });
    if (!dungeon || dungeon === 'none') throw new Error('The GM reads no dungeon.');
    return openSquares(dungeon, dungeon.at, (await loadGridMoves(db, t.campaign.id)) ?? []);
  });
  await ctx.as('gm', revealGrid, { campaignId: t.campaign.id, gridId, label: 'The whole Ground floor', squares });
}

/** Everything the database sends Player A of the level, as it comes, without the two ids that are each campaign's own. */
async function sent(ctx: ScenarioContext, gridId: string): Promise<Record<string, unknown>> {
  const { data, error } = await ctx.read('playerA', async (db) => await db.rpc('level_for_players', { grid: gridId }));
  if (error || !data) throw new Error(`Player A reads no level: ${error?.message ?? 'nothing sent'}`);
  return { ...(data as Record<string, unknown>), grid: null, place: null };
}
const level = async (ctx: ScenarioContext, gridId: string) => (await ctx.read('playerA', (db) => loadLevelForPlayers(db, gridId)))!;
const linesOf = (pieces: readonly { line: unknown }[]) => pieces.map((p) => JSON.stringify(p.line));

/** The file's own words for the ground floor, as the VTT reader gives them. */
const FILE: Parameters<typeof levelFileGrid>[0] = {
  kind: 'map',
  picture: { type: 'image/png', base64: '' },
  grid: { columns: SIZE.width, rows: SIZE.height, pixelsPerSquare: SIZE.pixels },
  walls: [3, 6].map((x) => ({ from: { x, y: 1 }, to: { x, y: 2 } })),
  doors: [3, 6].map((x) => ({ at: { x, y: 0.5 }, from: { x, y: 0 }, to: { x, y: 1 }, closed: true })),
  lights: [],
  squareFeet: SIZE.feet,
};

/** The map file added as the place page adds it: read against the pack, then kept. The doors as they are stored. */
async function addFile(ctx: ScenarioContext, t: Tower, entryId: string): Promise<{ gridId: string; doors: { secret: boolean }[] }> {
  const file = await ctx.read('gm', (db) => loadLevelFile(db, { id: t.ground.id, pack: { packId: t.packId, entryId } }));
  expect(file === 'none' ? 'no level' : file ? 'a level' : 'unread', 'the place page offers "add the map file"').toBe('a level');
  const grid = levelFileGrid(FILE, file && file !== 'none' ? file.secrets : [], 2048);
  if ('words' in grid) throw new Error(grid.words);
  const gridId = await keepMap(ctx, t, grid.doors, grid.walls);
  const [row] = await ctx.stored('level_grids', { id: gridId });
  return { gridId, doors: (row!.doors as { secret?: boolean }[]).map((d) => ({ secret: d.secret === true })) };
}
/** The store's door stays plain, the cistern's is kept as secret, and no player is sent it. */
async function cisternKeptHidden(ctx: ScenarioContext, t: Tower, entryId = 'gt-ground') {
  const { gridId, doors } = await addFile(ctx, t, entryId);
  expect(doors).toEqual([{ secret: false }, { secret: true }]);
  await walkIn(ctx, t, gridId);
  expect(linesOf((await level(ctx, gridId)).doors)).not.toContain(JSON.stringify(CISTERN_DOOR.line));
}

export const scenarios: Scenario[] = [
  {
    says: 'after "the whole level", a level with nothing hidden reads the same whether or not a secret way is left elsewhere in the dungeon',
    unmet: true,
    mirrors: mirrors('public.level_for_players and public.reveal_grid'),
    async run(ctx) {
      const reads: Record<string, unknown>[] = [];
      for (const routes of [[ROAD, STORE_WAY], [ROAD, STORE_WAY, TUNNEL]]) {
        const t = await tower(ctx, routes);
        const gridId = await keepMap(ctx, t, [STORE_DOOR, CISTERN_DOOR]);
        await showWhole(ctx, t, gridId);
        reads.push(await sent(ctx, gridId));
      }
      expect(reads[1]).toEqual(reads[0]);
    },
  },
  {
    says: 'a hidden way’s door that the map file does not mark is not sent to a player before the GM opens the map',
    unmet: true,
    mirrors: mirrors('public.level_for_players'),
    async run(ctx) {
      const t = await tower(ctx, [ROAD, STORE_WAY, CISTERN_WAY]);
      const gridId = await keepMap(ctx, t, [STORE_DOOR, CISTERN_DOOR]);
      await walkIn(ctx, t, gridId);
      expect((await level(ctx, gridId)).squares).toContainEqual([5, 0]);
      expect(linesOf((await level(ctx, gridId)).doors)).not.toContain(JSON.stringify(CISTERN_DOOR.line));
    },
  },
  {
    says: 'a level with no hidden way keeps its doors before the GM opens the map',
    mirrors: mirrors('public.level_for_players'),
    async run(ctx) {
      const t = await tower(ctx, [ROAD, STORE_WAY]);
      const gridId = await keepMap(ctx, t, [STORE_DOOR, CISTERN_DOOR]);
      await walkIn(ctx, t, gridId);
      expect(linesOf((await level(ctx, gridId)).doors)).toEqual(linesOf([STORE_DOOR, CISTERN_DOOR]));
    },
  },
  {
    says: 'the painted copy of a level with a hidden way is not sent to a player before the GM opens the map',
    unmet: true,
    mirrors: mirrors('public.level_for_players and private.group_copy_mine'),
    async run(ctx) {
      const t = await tower(ctx, [ROAD, STORE_WAY, CISTERN_WAY]);
      const gridId = await keepMap(ctx, t, [STORE_DOOR, CISTERN_DOOR]);
      await walkIn(ctx, t, gridId);
      const image = new Blob(['the ground floor, painted with the cistern’s door in it'], { type: 'image/png' });
      const copy = await ctx.as('gm', sendLevelView, { campaignId: t.campaign.id, gridId, viewAssetId: null, name: 'Map', image });
      await ctx.as('gm', setLevelView, { campaignId: t.campaign.id, gridId, group: 1, assetId: copy });
      expect(readText(await sent(ctx, gridId))).not.toContain(copy);
      expect(await ctx.read('playerA', async (db) => (await db.from('assets').select('id').eq('id', copy)).data)).toEqual([]);
    },
  },
  {
    says: 'a hidden door reads as the wall beside it, never as a gap in the walls',
    unmet: true,
    mirrors: mirrors('public.level_for_players'),
    async run(ctx) {
      const t = await tower(ctx, [ROAD, STORE_WAY, CISTERN_WAY]);
      const gridId = await keepMap(ctx, t, [STORE_DOOR, { ...CISTERN_DOOR, secret: true }]);
      await walkIn(ctx, t, gridId);
      const read = await level(ctx, gridId);
      expect(linesOf(read.doors)).not.toContain(JSON.stringify(CISTERN_DOOR.line));
      expect(linesOf(read.walls)).toContain(JSON.stringify(CISTERN_DOOR.line));
    },
  },
  {
    says: 'a way whose secret mark the pack keeps for the GM is stored as a secret door, and a plain door stays plain',
    unmet: true,
    mirrors: mirrors('public.add_level_grid'),
    run: async (ctx) => cisternKeptHidden(ctx, await tower(ctx, [ROAD, STORE_WAY, { ...CISTERN_WAY, gmOnly: ['type', 'hidden'] }])),
  },
  {
    says: 'a secret way whose ends the pack writes with blanks is stored as a secret door',
    unmet: true,
    mirrors: mirrors('public.add_level_grid'),
    run: async (ctx) => cisternKeptHidden(ctx, await tower(ctx, [ROAD, STORE_WAY, { ...CISTERN_WAY, from: ' gt-store ' }])),
  },
  {
    says: 'a secret way from a room that the pack renamed is stored as a secret door',
    unmet: true,
    mirrors: mirrors('public.add_level_grid'),
    run: async (ctx) => {
      const places = PLACES.map((p) => (p.id === 'gt-store' ? { ...p, replaces: ['gt-pantry'] } : p));
      await cisternKeptHidden(ctx, await tower(ctx, [ROAD, STORE_WAY, { ...CISTERN_WAY, from: 'gt-pantry' }], { places }));
    },
  },
  {
    says: 'a level that the pack renamed is still offered its map file, with its secret doors',
    unmet: true,
    mirrors: mirrors('public.add_level_grid'),
    run: async (ctx) => {
      const places = PLACES.map((p) => (p.id === 'gt-ground' ? { ...p, replaces: ['gt-first'] } : p));
      await cisternKeptHidden(ctx, await tower(ctx, [ROAD, STORE_WAY, CISTERN_WAY], { places, groundId: 'gt-first' }), 'gt-first');
    },
  },
];
