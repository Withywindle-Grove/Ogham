// The GM's big map on a dungeon level for the layout checks (`?bigMap=…`, tests/layout/bigMap.spec.ts; #957 and #958,
// frames 82-2, 82-2 W, 82-2 D, 82-2 K, 82-12 of december/82, redrawn 17 Dec 2026). The app's own DungeonMap, opened at
// once over an empty page, on the layout page's stand-in database: the GM's place page opens it from Move on or the
// small map (tests/layout/dungeonPlacePage.spec.ts and src/app/dungeonMap.test.tsx check that wiring). Every map,
// place and name is invented: "The Gull Tower". The picture is served by the spec (a drawn grid of the same size).
//   plain  97-G60, 97-H21 (#1792): a 24 by 16 ground floor, five rooms, the party in the corridor, a plan of 80 ft where a
//          turn takes 60, an unfound secret door between rooms 1 and 5, stuck doors and an open one
//   guide  97-G61, 97-H23: a plan of 60 ft, and the caller's line into room 2
//   wall, noplan  97-G62, 97-H22 (the spec drags), 97-G100, 97-H50: no plan
//   stair  97-G64, 97-H25: a plan that ends on the stairs, the way down chosen
//   levels 97-G103, 97-H52: more levels than fit
//   split  82-12: two groups on the level, the second's marker numbered
//   long   a long dungeon name, a long level name and six levels
//   large  a 40 by 30 grid
//   nogrid a level with no map file yet
//   rock   #1816: every room walled, a door from room 1 out onto the open rock, and the players' copy really painted
//          (the spec serves a drawn picture): the whole level is shown with the map's rock over the hidden room 5
//   doors  97-G63, 97-G102, 97-H24 (#1793): as `plain`, but the store's door is locked by the pack, whose Brass key nobody
//          carries, and the pack has a rule on doors
//   labelled  102-G3 (#2044): as `plain`, with the pack's own two pictures of the floor, each on a part of its page (the
//          spec serves them): the GM's with the rooms' names, the players' blank. The players' copy is really painted
//   labelsOnly  as `labelled`, with no picture for the players
//   nospeed, rate, fast  (tsr-55, #2454; tests/layout/mapFeet.spec.ts): nobody has a speed; the pack writes its rate in
//          long words; 999 ft a turn. No plan, as `noplan`
//   spent, unread  (the same spec): the party has walked all its feet this turn; the turn's familiar mark can't be read.
//          No plan
//   asleep as `plain`, while the group sleeps (#2424): Next turn waits for the night
//   ways   82-5, 82-9 (#960): stairs in room 4 (square 21, 8) up to the upper hall and down to the cellar, both of
//          which keep a grid here; the party in the corridor (the spec drags it onto the stairs, or holds it to put it
//          anywhere, or taps the cellar where it has no marker). `long` has the stairs too, up to a long-named level.
// The players' map (`?playersMap=plain|long|doors`, #959, 97-P31): the same tower with the players' copy of the ground
// floor and of the cellar (revealed whole), as the party's group sees it; the spec taps the card to open it. With a line to
// suggest (`line`, `asked`, #1794): playersLineLayout.tsx.
import { NIGHT_WORDS } from '../app/restWords.ts';
import type { CurrentUser } from '../core/commands.ts';
import { FILES_BUCKET, PACK_FILES_BUCKET } from '../core/files.ts';
import type { Db } from '../core/supabase.ts';
import type { FakeWorld } from './fakeDb.ts';

export const BIG_MAP_STATES = ['plain', 'guide', 'wall', 'noplan', 'stair', 'levels', 'split', 'long', 'large', 'nogrid', 'ways', 'secrets', 'rock', 'doors', 'labelled', 'labelsOnly', 'nospeed', 'rate', 'fast', 'spent', 'unread', 'asleep'] as const;
export type BigMapState = (typeof BIG_MAP_STATES)[number];

/** Squares a picture's side, in pixels (the spec draws the picture at this size). */
export const BIG_MAP_PIXELS = 50;

/** A grid's size for a state. */
export const bigMapSize = (state: string) => (state === 'large' ? { width: 40, height: 30 } : { width: 24, height: 16 });

const wall = (x1: number, y1: number, x2: number, y2: number, inside: [number, number], outside: [number, number]) => ({ line: [[x1, y1], [x2, y2]], squares: [inside, outside] });

/** The tower's rooms and its corridor (as far as column `end`) walled all round, but for its doors: the secret one, those
 *  to rooms 1 to 4 in their order, and one onto the rock. */
function walledTower(rooms: readonly { squares: number[][] }[], width: number, height: number, end = 17) {
  const parts = [...rooms.map((r) => r.squares[0]!), [8, 8, end, 10]];
  const part = (x: number, y: number) => parts.findIndex(([x0, y0, x1, y1]) => x >= x0! && x < x1! && y >= y0! && y < y1!);
  const doors = [
    { line: [[4, 6], [5, 6]], squares: [[4, 6], [4, 5]], closed: true, secret: true },
    { line: [[8, 8], [8, 9]], squares: [[7, 8], [8, 8]], closed: false },
    { line: [[15, 8], [16, 8]], squares: [[15, 8], [15, 7]], closed: true },
    { line: [[16, 10], [17, 10]], squares: [[16, 10], [16, 9]], closed: true },
    end === 17 ? { line: [[20, 7], [20, 8]], squares: [[19, 7], [20, 7]], closed: true } : { line: [[20, 8], [20, 9]], squares: [[19, 8], [20, 8]], closed: true },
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
  const above = long
    ? [['gt-upper', 'Upper hall'], ['gt-gallery', 'The Gallery of the Drowned Wardens'], ['gt-belfry', 'Belfry'], ['gt-roof', 'Roof']]
    : state === 'levels'
      ? [['gt-upper', 'Flooded undercroft'], ['gt-chapel', 'Chapel of the tide'], ['gt-gallery', 'Lantern gallery'], ['gt-loft', 'Keeper’s loft'], ['gt-belfry', 'Belfry'], ['gt-roof', 'Roof walk']]
      : [['gt-upper', 'Upper hall'], ...(['split', 'large', 'nogrid', 'rock'].includes(state) ? [['gt-roof', 'Roof']] : [])];
  for (const [id, name] of above)
    entry('location', id!, name!, { type: 'floor', parentId: 'gt', vtt: { file: `maps/${id}.uvtt` } }); // words: names
  entry('route', 'gt-cistern-door', 'gt-cistern-door', { type: 'secret', hidden: true, from: 'gt-1', to: 'gt-5', door: { x: 4, y: 6 } });
  // The stairs in room 4 (#960; 82-5): up and down, each with its square on both maps.
  const turn = { value: 1, unit: 'turn' };
  entry('route', 'gt-stairs-up', 'gt-stairs-up', { type: 'stairs', from: 'gt-4', to: long ? 'gt-gallery' : 'gt-upper', fromSquare: { x: 21, y: 10 }, toSquare: { x: 3, y: 3 }, travel: turn });
  if (state !== 'secrets') entry('route', 'gt-stairs-down', 'gt-stairs-down', { type: 'stairs', from: 'gt-cellar', to: 'gt-4', fromSquare: { x: 3, y: 3 }, toSquare: { x: 21, y: 10 }, travel: turn });
  // `secrets` (#1785): the ground floor shown before the cistern's door was found, and a cellar with a hidden way in only.
  if (state === 'secrets') {
    world.tables.way_reveals.push({ id: 'gull-cistern-found', campaign_id: campaign, pack_id: 'pack-gull', route_entry_id: 'gt-cistern-door', shown: true, undone: false, version: 1 });
    entry('route', 'gt-tunnel', 'gt-tunnel', { type: 'secret', from: 'gull-moor', to: 'gt-cellar', toSquare: { x: 3, y: 3 } });
    world.tables.grid_reveals.push({ id: 'gull-ground-shown', campaign_id: campaign, grid_id: 'grid-gull-ground', label: `The whole ${ground}`, squares: [[8, 8], [9, 8], [10, 8]], hidden: false, undone: false, version: 1 });
  }
  if (['ways', 'secrets', 'stair'].includes(state))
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
  // The party came in by room 1 and stands in the corridor: a 40 ft move this turn.
  const move = (id: string, group: number, kind: 'place' | 'step', path: [number, number][], feet: number, at: string) =>
    world.tables.grid_moves.push({ id, campaign_id: campaign, group_number: group, grid_id: 'grid-gull-ground', kind, path, at_col: path.at(-1)![0], at_row: path.at(-1)![1], feet, clock_seconds: 0, explored: path, undone: false, version: 1, created_at: at });
  const room1: [number, number][] = [];
  for (let x = 2; x < 8; x++) for (let y = 6; y < 12; y++) room1.push([x, y]);
  move('gull-in', 1, 'place', [[5, 9]], 0, '2026-12-17T10:00:00.000Z');
  world.tables.grid_moves.at(-1)!.explored = room1;
  const walked: [number, number][] = [[6, 8], [7, 8], [8, 8], [9, 8], [10, 8], [11, 8], [12, 8], [12, 9]];
  move('gull-walk', 1, 'step', walked, walked.length * 5, '2026-12-17T10:01:00.000Z');
  if (state === 'split') move('gull-second', 2, 'place', [[17, 4]], 0, '2026-12-17T10:02:00.000Z');
  return { ground, keyOf: (id: string) => (id === 'gt-ground' ? rooms.map((r) => ({ entryId: `gt-${r.key}`, number: r.key, name: r.name })) : []) };
}

/** The frames' ground floor (97-G60): the tower walled as `rock` has it, its corridor running on to the stair's room. */
async function drawTheFrames(world: FakeWorld, gm: string, campaign: string, state: string, db: Db) {
  const grid = world.tables.level_grids.find((g) => g.id === 'grid-gull-ground')!;
  const rooms = [[2, 6, 8, 12], [14, 2, 20, 8], [14, 10, 20, 16], [20, 6, 23, 12], [2, 2, 7, 6]].map((r) => ({ squares: [r] }));
  const { walls, doors } = walledTower(rooms, 24, 16, 20);
  Object.assign(grid, { walls, doors, feet: 10 });
  // The doors to rooms 2 and 3 are stuck; the stair's too, but where the plan goes to the stair.
  for (const [number, from] of [[2, ''], [3, ''], [4, state === 'stair' ? 'open' : '']] as const)
    world.tables.door_states.push({ id: `gull-door-${number}`, campaign_id: campaign, pack_id: null, route_entry_id: null, grid_id: 'grid-gull-ground', door_number: number, state: from || 'stuck', undone: false, version: 1 });
  // The store's door has a lock in the pack, the pack has a rule on doors, and it hides a second way to the cistern with
  // no point on the map. The cistern's own way has a point that only comes near its door, and the file doesn't mark that
  // door secret: so the second way may be it, and a Reveal of its own leaves the door hidden from players.
  if (state === 'doors') {
    delete (doors[0] as { secret?: boolean }).secret;
    const own = world.tables.library_entries.find((e) => e.pack_entry_id === 'gt-cistern-door')!;
    own.data = { ...(own.data as Record<string, unknown>), door: { x: 4.5, y: 6.9 } };
    world.tables.door_states.splice(world.tables.door_states.findIndex((d) => d.id === 'gull-door-2'), 1);
    const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
      world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-gull', kind, pack_entry_id: id, name, removed: false, data: { id, name, ...data } });
    entry('item', 'gull-key', 'Brass key', { category: 'gear' }); // words: names
    entry('route', 'gt-store-door', 'gt-store-door', { type: 'door', from: 'gt-1', to: 'gt-2', door: { x: 15.5, y: 8 }, locked: { keyItemId: 'gull-key' } });
    // &wayLine=1 (#2437): the pack names the line of the stair's text that describes the second way.
    const line = new URLSearchParams(window.location.search).has('wayLine');
    entry('route', 'gt-old-way', 'gt-old-way', { type: 'secret', hidden: true, from: 'gt-4', to: 'gt-5', ...(line ? { rows: { from: 'damp' } } : {}) });
    const stair = world.tables.library_entries.find((e) => e.pack_entry_id === 'gt-4')!;
    if (line) stair.data = { ...(stair.data as Record<string, unknown>), gm: { text: { blocks: [{ id: 'damp', p: 'Damp climbs the wall behind the third step, and the mortar there is new.' }] } } };
    entry('gmReferencePanel', 'gull-doors', 'Doors', { title: 'Doors', rulesFor: 'adventuring', entries: [{ heading: 'A stuck door', text: 'One of the party puts a shoulder to it, and the rest stand back.' }] });
  }
  // The party stands in the corridor, came in by the gate hall, and carries a light.
  world.tables.grid_moves.splice(1);
  const seen: [number, number][] = [8, 9, 10, 11, 12].flatMap((x): [number, number][] => [[x, 8], [x, 9]]);
  world.tables.grid_moves.push({ id: 'gull-stands', campaign_id: campaign, group_number: 1, grid_id: 'grid-gull-ground', kind: state === 'spent' ? 'step' : 'place', path: [[11, 8]], at_col: 11, at_row: 8, feet: state === 'spent' ? 60 : 0, clock_seconds: 0, explored: seen, undone: false, version: 1, created_at: '2026-12-17T10:01:00.000Z' });
  world.tables.members.push({ campaign_id: campaign, user_id: 'gull-player', base_role: 'player' });
  world.tables.actors.push({ id: 'gull-bryn', campaign_id: campaign, name: 'Bryn', kind: 'pc', owner_type: 'user', owner_user_id: 'gull-player', approval: 'approved', status: 'active' });
  world.tables.library_entries.push({ id: 'entry-gull-lantern', pack_id: 'pack-gull', kind: 'lightType', pack_entry_id: 'gull-lantern', name: 'Lantern', removed: false, data: { id: 'gull-lantern', name: 'Lantern', radius: '30 ft' } });
  world.tables.character_lights.push({ id: 'gull-light', campaign_id: campaign, actor_id: 'gull-bryn', name: 'Lantern', type_id: 'gull-lantern', lit_at: 0, burn_seconds: 3600, warn_seconds: 600, version: 1 });
  world.tables.group_places.push({ id: 'gull-visit', campaign_id: campaign, expedition_id: 'expedition-gull', group_number: 1, place_id: 'p-gull-ground', shown: true, moved_on: false, undone: false, version: 1, created_at: '2026-12-17T09:59:00.000Z' });
  const { setGroupPlan } = await import('../modules/expedition/groupPlans.ts');
  const { registry } = await import('../app/services.ts');
  const { runCommand } = await import('../core/commands.ts');
  const user = { id: gm, roles: { [campaign]: 'gm' } } as unknown as CurrentUser;
  const along = (from: number, to: number): [number, number][] => Array.from({ length: to - from + 1 }, (_, i) => [from + i, 8]);
  const path = ['noplan', 'wall', 'nospeed', 'rate', 'fast', 'spent', 'unread'].includes(state) ? null : state === 'guide' ? along(12, 17) : state === 'stair' ? [...along(12, 21), [21, 9] as [number, number], [21, 10] as [number, number]] : along(12, 19);
  if (path) {
    const kept = await runCommand(registry, db, user, setGroupPlan, { campaignId: campaign, group: 1, gridId: 'grid-gull-ground', path, way: state === 'stair' ? 'gt-stairs-down' : null });
    if (!kept.ok) throw new Error(kept.message);
  }
  if (state === 'guide' || state === 'wall')
    world.tables.scene_suggestions.push({ id: 'gull-line', campaign_id: campaign, player_user_id: 'gull-player', actor_id: 'gull-bryn', group_number: 1, kind: 'travel', rest_length: null, wait_for: null, route_id: null, way_by: null, grid_id: 'grid-gull-ground', path: [...along(11, 14), ...[7, 6, 5, 4].map((y) => [14, y])], doors: [], feet: 70, to_gm: true, passed_by: null, passed_at: null, ended_at: null, ended_by: null, undone: false, version: 1, created_at: '2026-12-17T10:02:00.000Z' });
}

/** The part of its page, in percentages, that the floor's squares cover on each of the pack's two pictures (#2044). */
const LABELLED_GRID = [5, 10, 85, 90] as const;
const BLANK_GRID = [0, 0, 80, 100] as const;

/** Gives the ground floor the pack's own pictures: the one with labels and, but for `labelsOnly`, a blank one. */
async function givePictures(world: FakeWorld, state: string) {
  const ground = world.tables.library_entries.find((e) => e.pack_entry_id === 'gt-ground')!.data as { vtt: Record<string, unknown> };
  const give = async (side: 'gmPicture' | 'playersPicture', image: string, grid: readonly number[]) => {
    ground.vtt[side] = { image, grid };
    world.tables.library_entries.push({ id: `entry-${image}`, pack_id: 'pack-gull', kind: 'map', pack_entry_id: image, name: image, removed: false, data: { id: image, file: `maps/${image}.png`, alt: 'The ground floor', locationIds: [] } });
    const served = await fetch(`https://files.example/${image}.png`);
    const kept = await world.db.storage.from(PACK_FILES_BUCKET).upload(`pack-gull/${image}`, await served.blob());
    if (kept.error) throw new Error(`The pack's picture was not stored: ${kept.error.message}`);
  };
  await give('gmPicture', 'gt-labels', LABELLED_GRID);
  if (state === 'labelled') await give('playersPicture', 'gt-blank', BLANK_GRID);
}

/** Seeds the Gull Tower into the layout page's world and opens the GM's map on it. */
export async function openBigMap(world: FakeWorld, gm: string, campaign: string, state: string, db: Db) {
  const { createElement } = await import('react');
  const { DungeonMap } = await import('../app/DungeonMap.tsx');
  const { ToastHost } = await import('../ui/ToastHost.tsx');
  const { BookFaces } = await import('../ui/BookFaces.tsx');
  const { keyOf } = await seedGullTower(world, gm, campaign, state);
  if (!['rock', 'secrets', 'nogrid', 'large', 'split'].includes(state)) await drawTheFrames(world, gm, campaign, state, db);
  const pictured = state === 'labelled' || state === 'labelsOnly';
  const speed = state === 'nospeed' ? null : state === 'fast' ? 999 : 60;
  if (pictured) await givePictures(world, state);
  if (state === 'unread') world.failTable('turn_states', 'offline');
  const user = { id: gm, roles: { [campaign]: 'gm' } } as unknown as CurrentUser;
  const map = createElement(DungeonMap, {
    db,
    user,
    campaignId: campaign,
    place: { pack: { packId: 'pack-gull', entryId: state === 'nogrid' ? 'gt-cellar' : 'gt-ground' } },
    group: 1,
    perStep: { formula: state === 'rate' ? 'as far as the slowest lantern bearer can walk while the others tap each flagstone' : 'speed', familiarFormula: 'speed * 2', unit: 'ft' },
    members: [
      { id: 'gull-bryn', name: 'Bryn', speed },
      { id: 'gull-tam', name: 'Tam', speed },
    ],
    turnAt: 0,
    keyOf,
    onKey: () => undefined,
    nextHeld: state === 'asleep' ? NIGHT_WORDS.open : undefined,
    onNextTurn: () => state !== 'asleep',
    onClose: () => undefined,
    // The layout page sends no players' copy (its canvas would need the served picture's file).
    // `rock`, `labelled` and `labelsOnly` paint it: their specs serve a real picture.
    makeCopy: state === 'rock' || pictured ? undefined : async () => null,
  });
  // In the book's faces, as the GM's place page opens it.
  return createElement(ToastHost, null, createElement(BookFaces, null, map));
}

/** Seeds the tower with the players' copies (82-6) and draws the players' map card as the party's group reads it. */
export async function openPlayersMap(world: FakeWorld, gm: string, campaign: string, state: string, db: Db) {
  const { createElement } = await import('react');
  const { PlayersDungeonCard } = await import('../app/PlayersDungeonMap.tsx');
  const { loadPlayersDungeons } = await import('../modules/expedition/playersMap.ts');
  const { ground } = await seedGullTower(world, gm, campaign, state);
  const { width, height } = bigMapSize(state);
  // `line` and `asked` (#1794): the party in the corridor of the frames' ground floor, for a player and for the caller.
  const { drawPlayersLine, LINE_STATES, seedCaller } = await import('./playersLineLayout.tsx');
  const line = LINE_STATES.some((s) => s === state);
  if (line) {
    await drawTheFrames(world, gm, campaign, 'noplan', db);
    seedCaller(world, campaign);
  }
  // Its map file was added after the cellar's: the players' level buttons come in that order.
  world.tables.level_grids.find((g) => g.id === 'grid-gull-ground')!.created_at = '2026-12-17T09:30:00.000Z';
  // The cellar: a level with a grid, revealed whole (a found map).
  world.tables.places.push({ id: 'p-gull-cellar', campaign_id: campaign, name: 'Cellar', description: '', pack_id: 'pack-gull', pack_entry_id: 'gt-cellar', map_asset_id: 'asset-gull-cellar', version: 1, undone: false });
  world.tables.assets.push({ id: 'asset-gull-cellar', campaign_id: campaign, kind: 'map', name: 'Cellar', visibility: 'gm' });
  world.tables.level_grids.push({ id: 'grid-gull-cellar', campaign_id: campaign, place_id: 'p-gull-cellar', asset_id: 'asset-gull-cellar', width, height, feet: 5, pixels: BIG_MAP_PIXELS, walls: [], doors: [], replaced: false, undone: false, version: 1, created_at: '2026-12-17T09:00:00.000Z' });
  world.tables.grid_reveals.push({ id: 'gull-cellar-shown', campaign_id: campaign, grid_id: 'grid-gull-cellar', label: null, squares: Array.from({ length: width * height }, (_, i) => [i % width, Math.floor(i / width)]), hidden: false, undone: false, version: 1 });
  // `rock` (#1816): the ground floor shown whole too, all but the cistern behind its secret door.
  // `doors` (#1793; 97-P31): shown square by square, with a single and a double door, open and shut, that the party saw.
  if (state === 'doors') {
    const grid = world.tables.level_grids.find((g) => g.id === 'grid-gull-ground')!;
    const double = (x: number, y: number, closed: boolean) => ({ line: [[x, y], [x + 2, y]], squares: [[x, y - 1], [x + 1, y - 1], [x, y], [x + 1, y]], closed });
    // Door 4 is shut in the map's file and was opened since: the players' map draws what the party saw (#1794).
    grid.doors = [...(grid.doors as unknown[]).slice(0, 3), double(16, 10, true), double(17, 8, true)];
    for (const number of [2, 3])
      world.tables.door_states.push({ id: `gull-door-${number}`, campaign_id: campaign, pack_id: null, route_entry_id: null, grid_id: 'grid-gull-ground', door_number: number, state: 'stuck', undone: false, version: 1 });
    const looks = [[1, true], [2, false], [3, false], [4, true]].map(([door, open]) => ({ door, open }));
    world.tables.group_sights.push({ id: 'gull-sight', campaign_id: campaign, group_number: 1, grid_id: 'grid-gull-ground', looks, rooms: [], undone: false, version: 1, created_by: gm, created_at: '2026-12-17T10:02:00.000Z' });
  }
  if (state === 'rock' || state === 'doors') {
    const open =Array.from({ length: width * height }, (_, i) => [i % width, Math.floor(i / width)]).filter(([x, y]) => !(x! >= 2 && x! < 7 && y! >= 2 && y! < 6));
    world.tables.grid_reveals.push({ id: 'gull-ground-whole', campaign_id: campaign, grid_id: 'grid-gull-ground', label: `The whole ${ground}`, squares: open, whole: state === 'rock', hidden: false, undone: false, version: 1 });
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
  if (line) return drawPlayersLine(world, campaign, state, db, dungeon);
  return createElement(PlayersDungeonCard, { db, campaignId: campaign, dungeon, group: 1, label: 'The map' });
}
