// The GM's big map on a dungeon level for the layout checks (`?bigMap=…`, tests/layout/bigMap.spec.ts; #957 and #958,
// frames 82-2, 82-2 W, 82-2 D, 82-2 K, 82-12 of december/82, redrawn 17 Dec 2026). The app's own DungeonMap, opened at
// once over an empty page, on the layout page's stand-in database: the GM's place page opens it from Move on or the
// small map (tests/layout/dungeonPlacePage.spec.ts and src/app/dungeonMap.test.tsx check that wiring). Every map,
// place and name is invented: "The Gull Tower". The picture is served by the spec (a drawn grid of the same size).
//   plain  82-2: a 24 by 16 ground floor, five rooms, the party in the corridor after a 40 ft move (60 of 100 ft left),
//          an unfound secret door between rooms 1 and 5, closed and open doors
//   past   82-2 W: 120 ft moved this turn, 20 ft past it
//   split  82-12: two groups on the level, the second's marker numbered
//   long   a long dungeon name, a long level name and six levels, so the head's buttons wrap
//   large  a 40 by 30 grid
//   nogrid a level with no map file yet
//   rock   #1816: every room walled, a door from room 1 out onto the open rock, and the players' copy really painted
//          (the spec serves a drawn picture): the whole level is shown with the map's rock over the hidden room 5
//   ways   82-5, 82-9 (#960): stairs in room 4 (square 21, 8) up to the upper hall and down to the cellar, both of
//          which keep a grid here; the party in the corridor (the spec drags it onto the stairs, or holds it to put it
//          anywhere, or taps the cellar where it has no marker). `long` has the stairs too, up to a long-named level.
// The players' map (`?playersMap=plain|long`, #959, frame 82-6): the same tower with the players' copy of the ground
// floor and of the cellar (revealed whole), as the party's group sees it; the spec taps the card to open it. Reveal
// (82-4) and the Players' view (82-2 P) open from the big map's head and foot (the spec taps them).
import type { CurrentUser } from '../core/commands.ts';
import { FILES_BUCKET } from '../core/files.ts';
import type { Db } from '../core/supabase.ts';
import type { FakeWorld } from './fakeDb.ts';

export const BIG_MAP_STATES = ['plain', 'past', 'split', 'long', 'large', 'nogrid', 'ways', 'secrets', 'rock'] as const;
export type BigMapState = (typeof BIG_MAP_STATES)[number];

/** Squares a picture's side, in pixels (the spec draws the picture at this size). */
export const BIG_MAP_PIXELS = 50;

/** A grid's size for a state. */
export const bigMapSize = (state: string) => (state === 'large' ? { width: 40, height: 30 } : { width: 24, height: 16 });

const wall = (x1: number, y1: number, x2: number, y2: number, inside: [number, number], outside: [number, number]) => ({ line: [[x1, y1], [x2, y2]], squares: [inside, outside] });

/** `rock`: the tower's rooms and its corridor walled all round, but for its doors: the secret one, and one onto the rock. */
function walledTower(rooms: readonly { squares: number[][] }[], width: number, height: number) {
  const parts = [...rooms.map((r) => r.squares[0]!), [8, 8, 17, 10]];
  const part = (x: number, y: number) => parts.findIndex(([x0, y0, x1, y1]) => x >= x0! && x < x1! && y >= y0! && y < y1!);
  const doors = [
    { line: [[4, 6], [5, 6]], squares: [[4, 6], [4, 5]], closed: true, secret: true },
    { line: [[8, 8], [8, 9]], squares: [[7, 8], [8, 8]], closed: false },
    { line: [[15, 8], [16, 8]], squares: [[15, 8], [15, 7]], closed: true },
    { line: [[16, 10], [17, 10]], squares: [[16, 10], [16, 9]], closed: true },
    { line: [[20, 7], [20, 8]], squares: [[19, 7], [20, 7]], closed: true },
    { line: [[2, 9], [2, 10]], squares: [[1, 9], [2, 9]], closed: true },
  ];
  const shut = new Set(doors.map((d) => JSON.stringify(d.line)));
  const walls: ReturnType<typeof wall>[] = [];
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) {
      if (x > 0 && part(x, y) !== part(x - 1, y)) walls.push(wall(x, y, x, y + 1, [x - 1, y], [x, y]));
      if (y > 0 && part(x, y) !== part(x, y - 1)) walls.push(wall(x, y, x + 1, y, [x, y - 1], [x, y]));
    }
  return { walls: walls.filter((w) => !shut.has(JSON.stringify(w.line))), doors };
}

/** Seeds the Gull Tower into the layout page's world; gives back the key's rows of a level. */
async function seedGullTower(world: FakeWorld, gm: string, campaign: string, state: string) {
  const long = state === 'long' || state === 'secrets';
  const { width, height } = bigMapSize(state);
  const dungeon = long ? 'The Drowned Gull Tower of the Lantern Wardens' : 'The Gull Tower'; // words: names
  const ground = long ? 'The Ground Floor and the Flooded Cistern Beneath It' : 'Ground floor'; // words: names
  world.tables.packs.push({ id: 'pack-gull', owner_user_id: gm, campaign_id: null, name: 'The Gull Tower', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '' });
  world.tables.campaign_packs.push({ id: 'link-gull', campaign_id: campaign, pack_id: 'pack-gull', pack_name: 'The Gull Tower', option_choices: {}, overrides: {}, priority: 9 });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-gull', kind, pack_entry_id: id, name, removed: false, data: { id, name, ...data } });
  const rooms = [
    { key: '1', name: 'Gate hall', squares: [[2, 6, 8, 12]] },
    { key: '2', name: 'Store', squares: [[14, 2, 20, 8]] },
    { key: '3', name: 'Well room', squares: [[14, 10, 20, 16]] },
    { key: '4', name: 'Stair', squares: [[20, 6, 23, 12]] },
    { key: '5', name: 'Cistern', squares: [[2, 2, 7, 6]] },
  ];
  entry('location', 'gt', dungeon, { type: 'area' });
  entry('location', 'gt-cellar', 'Cellar', { type: 'floor', parentId: 'gt', vtt: { file: 'maps/gull-cellar.uvtt' } });
  entry('location', 'gt-ground', ground, { type: 'floor', parentId: 'gt', vtt: { file: 'maps/gull-ground.uvtt', squareFeet: 5, rooms: rooms.map(({ key, squares }) => ({ key, squares })) } });
  for (const room of rooms) entry('location', `gt-${room.key}`, `${room.key}. ${room.name}`, { type: 'room', parentId: 'gt-ground', key: room.key });
  for (const [id, name] of long ? [['gt-upper', 'Upper hall'], ['gt-gallery', 'The Gallery of the Drowned Wardens'], ['gt-belfry', 'Belfry'], ['gt-roof', 'Roof']] : [['gt-upper', 'Upper hall'], ['gt-roof', 'Roof']])
    entry('location', id!, name!, { type: 'floor', parentId: 'gt', vtt: { file: `maps/${id}.uvtt` } }); // words: names
  entry('route', 'gt-cistern-door', 'gt-cistern-door', { type: 'secret', hidden: true, from: 'gt-1', to: 'gt-5', door: { x: 4, y: 6 } });
  // The stairs in room 4 (#960; 82-5): up and down, each with its square on both maps.
  const turn = { value: 1, unit: 'turn' };
  entry('route', 'gt-stairs-up', 'gt-stairs-up', { type: 'stairs', from: 'gt-4', to: long ? 'gt-gallery' : 'gt-upper', fromSquare: { x: 21, y: 8 }, toSquare: { x: 3, y: 3 }, travel: turn });
  if (state !== 'secrets') entry('route', 'gt-stairs-down', 'gt-stairs-down', { type: 'stairs', from: 'gt-cellar', to: 'gt-4', fromSquare: { x: 3, y: 3 }, toSquare: { x: 21, y: 8 }, travel: turn });
  // `secrets` (#1785): the ground floor shown before the cistern's door was found, and a cellar with a hidden way in only.
  if (state === 'secrets') {
    world.tables.way_reveals.push({ id: 'gull-cistern-found', campaign_id: campaign, pack_id: 'pack-gull', route_entry_id: 'gt-cistern-door', shown: true, undone: false, version: 1 });
    entry('route', 'gt-tunnel', 'gt-tunnel', { type: 'secret', from: 'gull-moor', to: 'gt-cellar', toSquare: { x: 3, y: 3 } });
    world.tables.grid_reveals.push({ id: 'gull-ground-shown', campaign_id: campaign, grid_id: 'grid-gull-ground', label: `The whole ${ground}`, squares: [[8, 8], [9, 8], [10, 8]], hidden: false, undone: false, version: 1 });
  }
  if (state === 'ways' || state === 'secrets')
    for (const [level, name] of [['cellar', 'Cellar'], ['upper', 'Upper hall']] as const) {
      world.tables.places.push({ id: `p-gull-${level}`, campaign_id: campaign, name, description: '', pack_id: 'pack-gull', pack_entry_id: `gt-${level}`, map_asset_id: `asset-gull-${level}`, version: 1, undone: false });
      world.tables.assets.push({ id: `asset-gull-${level}`, campaign_id: campaign, kind: 'map', name, visibility: 'gm' });
      world.tables.level_grids.push({ id: `grid-gull-${level}`, campaign_id: campaign, place_id: `p-gull-${level}`, asset_id: `asset-gull-${level}`, width, height, feet: 5, pixels: BIG_MAP_PIXELS, walls: [], doors: [], replaced: false, undone: false, version: 1 });
      await world.db.storage.from(FILES_BUCKET).upload(`${campaign}/asset-gull-${level}`, new Blob([`the ${level}`]));
    }
  world.tables.places.push({ id: 'p-gull-ground', campaign_id: campaign, name: ground, description: '', pack_id: 'pack-gull', pack_entry_id: 'gt-ground', map_asset_id: 'asset-gull-ground', version: 1, undone: false });
  world.tables.assets.push({ id: 'asset-gull-ground', campaign_id: campaign, kind: 'map', name: ground, visibility: 'gm' });
  // Walls round room 1's east side (the corridor's door in its middle), between rooms 1 and 5 (the secret door) and
  // round the rest of room 5, so the secret door is its only way in (#1785).
  const walls = [
    ...[2, 3, 4, 5, 6].map((x) => wall(x, 2, x + 1, 2, [x, 2], [x, 1])),
    ...[2, 7].flatMap((x) => [2, 3, 4, 5].map((y) => wall(x, y, x, y + 1, [x - 1, y], [x, y]))),
    ...[6, 7, 9, 10, 11].map((y) => wall(8, y, 8, y + 1, [7, y], [8, y])),
    ...[2, 3, 5, 6].map((x) => wall(x, 6, x + 1, 6, [x, 6], [x, 5])),
  ];
  const doors = [
    { line: [[4, 6], [5, 6]], squares: [[4, 6], [4, 5]], closed: true, secret: true },
    { line: [[8, 8], [8, 9]], squares: [[7, 8], [8, 8]], closed: false },
    { line: [[15, 8], [16, 8]], squares: [[15, 8], [15, 7]], closed: true },
    { line: [[16, 10], [17, 10]], squares: [[16, 10], [16, 9]], closed: true },
  ];
  world.tables.level_grids.push({ id: 'grid-gull-ground', campaign_id: campaign, place_id: 'p-gull-ground', asset_id: 'asset-gull-ground', width, height, feet: 5, pixels: BIG_MAP_PIXELS, walls, doors, ...(state === 'rock' ? walledTower(rooms, width, height) : {}), replaced: false, undone: false, version: 1 });
  world.tables.expeditions.push({ id: 'expedition-gull', campaign_id: campaign, session_id: null, mode: 'dungeon', started_at: 0, ended_at: null, who_went: [], summary: null, started_by: gm, undone: false, version: 1 });
  world.signInAs(gm);
  await world.db.storage.from(FILES_BUCKET).upload(`${campaign}/asset-gull-ground`, new Blob(['the ground floor']));
  // The party came in by room 1 and stands in the corridor: a 40 ft move (or 120 ft for `past`) this turn.
  const move = (id: string, group: number, kind: 'place' | 'step', path: [number, number][], feet: number, at: string) =>
    world.tables.grid_moves.push({ id, campaign_id: campaign, group_number: group, grid_id: 'grid-gull-ground', kind, path, at_col: path.at(-1)![0], at_row: path.at(-1)![1], feet, clock_seconds: 0, explored: path, undone: false, version: 1, created_at: at });
  const room1: [number, number][] = [];
  for (let x = 2; x < 8; x++) for (let y = 6; y < 12; y++) room1.push([x, y]);
  move('gull-in', 1, 'place', [[5, 9]], 0, '2026-12-17T10:00:00.000Z');
  world.tables.grid_moves.at(-1)!.explored = room1;
  const walked: [number, number][] = state === 'past'
    ? [[6, 8], [7, 8], [8, 8], [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8], [14, 9], [14, 10], [15, 11], [16, 12], [17, 12], [18, 12], [18, 13], [18, 14], [17, 14], [16, 14], [15, 14], [15, 13], [15, 12], [15, 11], [14, 11]]
    : [[6, 8], [7, 8], [8, 8], [9, 8], [10, 8], [11, 8], [12, 8], [12, 9]];
  move('gull-walk', 1, 'step', walked, walked.length * 5, '2026-12-17T10:01:00.000Z');
  if (state === 'split') move('gull-second', 2, 'place', [[17, 4]], 0, '2026-12-17T10:02:00.000Z');
  return { ground, keyOf: (id: string) => (id === 'gt-ground' ? rooms.map((r) => ({ number: r.key, name: r.name })) : []) };
}

/** Seeds the Gull Tower into the layout page's world and opens the big map on it. */
export async function openBigMap(world: FakeWorld, gm: string, campaign: string, state: string, db: Db) {
  const { createElement } = await import('react');
  const { DungeonMap } = await import('../app/DungeonMap.tsx');
  const { ToastHost } = await import('../ui/ToastHost.tsx');
  const { keyOf } = await seedGullTower(world, gm, campaign, state);
  const user = { id: gm, roles: { [campaign]: 'gm' } } as unknown as CurrentUser;
  return createElement(
    ToastHost,
    null,
    createElement(DungeonMap, {
      db,
      user,
      campaignId: campaign,
      place: { pack: { packId: 'pack-gull', entryId: state === 'nogrid' ? 'gt-cellar' : 'gt-ground' } },
      group: 1,
      perStep: { formula: 'speed', familiarFormula: null, unit: 'ft' },
      members: [
        { id: 'gull-wenna', name: 'Wenna', speed: 100 },
        { id: 'gull-tam', name: 'Tam', speed: 100 },
      ],
      turnAt: 0,
      keyOf,
      onClose: () => undefined,
      // Move on's ways list (#960): the place page opens it; here the button only stands in the head.
      onWays: () => undefined,
      // The layout page sends no players' copy (its canvas would need the served picture's file).
      // `rock` paints it: that spec serves a real picture.
      makeCopy: state === 'rock' ? undefined : async () => null,
    }),
  );
}

/** Seeds the tower with the players' copies (82-6) and draws the players' map card as the party's group reads it. */
export async function openPlayersMap(world: FakeWorld, gm: string, campaign: string, state: string, db: Db) {
  const { createElement } = await import('react');
  const { PlayersDungeonCard } = await import('../app/PlayersDungeonMap.tsx');
  const { loadPlayersDungeons } = await import('../modules/expedition/playersMap.ts');
  const { ground } = await seedGullTower(world, gm, campaign, state);
  const { width, height } = bigMapSize(state);
  // Its map file was added after the cellar's: the players' level buttons come in that order.
  world.tables.level_grids.find((g) => g.id === 'grid-gull-ground')!.created_at = '2026-12-17T09:30:00.000Z';
  // The cellar: a level with a grid, revealed whole (a found map).
  world.tables.places.push({ id: 'p-gull-cellar', campaign_id: campaign, name: 'Cellar', description: '', pack_id: 'pack-gull', pack_entry_id: 'gt-cellar', map_asset_id: 'asset-gull-cellar', version: 1, undone: false });
  world.tables.assets.push({ id: 'asset-gull-cellar', campaign_id: campaign, kind: 'map', name: 'Cellar', visibility: 'gm' });
  world.tables.level_grids.push({ id: 'grid-gull-cellar', campaign_id: campaign, place_id: 'p-gull-cellar', asset_id: 'asset-gull-cellar', width, height, feet: 5, pixels: BIG_MAP_PIXELS, walls: [], doors: [], replaced: false, undone: false, version: 1, created_at: '2026-12-17T09:00:00.000Z' });
  world.tables.grid_reveals.push({ id: 'gull-cellar-shown', campaign_id: campaign, grid_id: 'grid-gull-cellar', label: null, squares: Array.from({ length: width * height }, (_, i) => [i % width, Math.floor(i / width)]), hidden: false, undone: false, version: 1 });
  // `rock` (#1816): the ground floor shown whole too, all but the cistern behind its secret door.
  if (state === 'rock') {
    const open = Array.from({ length: width * height }, (_, i) => [i % width, Math.floor(i / width)]).filter(([x, y]) => !(x! >= 2 && x! < 7 && y! >= 2 && y! < 6));
    world.tables.grid_reveals.push({ id: 'gull-ground-whole', campaign_id: campaign, grid_id: 'grid-gull-ground', label: `The whole ${ground}`, squares: open, whole: true, hidden: false, undone: false, version: 1 });
  }
  for (const [level, name] of [['cellar', 'Cellar'], ['ground', ground]] as const) {
    // One copy a group (HO-2): the party's, tied to the level for group 1. Its file goes up before it is shown and tied:
    // after that the storage refuses it (#1925).
    const view: Record<string, unknown> = { id: `asset-gull-${level}-view`, campaign_id: campaign, kind: 'mapView', name, visibility: 'gm' };
    world.tables.assets.push(view);
    const upload = await world.db.storage.from(FILES_BUCKET).upload(`${campaign}/asset-gull-${level}-view`, new Blob([`the ${level}'s copy`], { type: 'image/png' }));
    if (upload.error) throw new Error(`The ${level}'s copy was not stored: ${upload.error.message}`);
    view.visibility = 'users';
    world.tables.level_grid_views.push({ id: `view-gull-${level}-1`, campaign_id: campaign, grid_id: `grid-gull-${level}`, group_number: 1, asset_id: `asset-gull-${level}-view`, undone: false, version: 1 });
  }
  // The GM's device has looked at the dungeon's doors, as it does when the GM stands on the level (#1791): until then the
  // copies are held back, for the cistern's hidden door.
  const { loadBigMapLevels } = await import('../modules/expedition/bigMap.ts');
  const { sendLevelDoors } = await import('../app/useLevelDoors.ts');
  const tower = await loadBigMapLevels(db, campaign, { pack: { packId: 'pack-gull', entryId: 'gt-ground' } });
  const looked = tower && tower !== 'none' && (await sendLevelDoors(db, { id: gm, roles: { [campaign]: 'gm' } } as unknown as CurrentUser, campaign, tower));
  if (!looked) throw new Error('The dungeon’s doors were not sent.');
  const dungeon = (await loadPlayersDungeons(db, campaign, 1))?.get(1);
  if (!dungeon) throw new Error('The players read no dungeon.');
  const where = state === 'long' ? 'The long corridor east of the gate hall, past the flooded cistern' : 'Corridor east of the gate hall'; // words: names
  return createElement(PlayersDungeonCard, { db, campaignId: campaign, dungeon, label: 'The map', who: 'The party', where });
}
