// Levels that the app draws, for the layout checks (#1864; crosshatch-maps CM4; page 98, 98-1 and 98-4): a pack with no map
// file and no picture, on the layout page's stand-in database, with the invented levels of src/gallery/crosshatchLevels.ts.
// The app itself makes each level's grid from the pack's squares, as on a GM's first visit.
//   ?bigMap=drawn        98-1: the cellar, the party in the corridor, a plan of 85 ft where a turn takes 60
//   ?bigMap=drawnLong    the same level with a long name, a room 999 and a long room name
//   ?bigMap=drawnOne     one room
//   ?bigMap=drawnWays    a cave with three ways in, and a round room
//   ?bigMap=drawnLarge   100 by 100 squares
//   ?bigMap=drawnStair   the cellar, the party at the stair to a level that has no map
//   ?bigMap=drawnNone    a level whose pack has neither squares nor a map file
//   ?bigMap=drawnPlayers|drawnPlayersLong|drawnPlayersOne|drawnPlayersWays|drawnPlayersLarge  98-2, 98-5: a player's Scene with its
//          map tile on each of those levels; `drawnPlayersWhole` 98-3, after "the whole level"; `drawnPlayersWait` while no
//          drawing is there; `drawnPlayersTab` the Player tab's tile, in that page's top row (#1865)
//   ?placePage=spot&dungeon=drawn     98-4: the GM's place page on a room of the cellar, and its map tile; with `&marker=1`
//          the group's marker stands in the room; with `&level=file` or `&level=feet` the page is the cellar's own
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { CELLAR_START, CELLAR_WRITTEN, hundredWritten, ONE_ROOM_WRITTEN, THREE_WAYS_WRITTEN, type Written } from '../gallery/crosshatchLevels.ts';
import type { FakeWorld } from './fakeDb.ts';

const PACK = 'pack-drawn';
const CELLAR_ROOMS = ['Stair foot', 'Long store', 'Pit room', 'Drowned cave', 'Walled cell', 'Well room'];

type Push = (kind: string, id: string, name: string, data: Record<string, unknown>) => void;
const pushTo = (world: FakeWorld, packId: string): Push => (kind, id, name, data) =>
  void world.tables.library_entries.push({ id: `entry-${id}`, pack_id: packId, kind, pack_entry_id: id, name, removed: false, data: { id, name, ...data } });

/** Page 98's cellar in a pack, but for its rooms' own places: the level, its secret door and the stair to a level above. */
function pushCellar(push: Push, { level, name, parent, roomId }: { level: string; name: string; parent: string; roomId: (key: string) => string }, vtt: Record<string, unknown> = CELLAR_WRITTEN.vtt) {
  push('location', level, name, { type: 'floor', parentId: parent, vtt: { ...vtt, squareFeet: 5 } });
  push('location', `${level}-up`, 'Ground floor', { type: 'floor', parentId: parent, vtt: ONE_ROOM_WRITTEN.vtt }); // words: names
  push('route', `${level}-secret`, `${level}-secret`, { type: 'secret', hidden: true, from: roomId('1'), to: roomId('5'), door: { x: 3.5, y: 8 } });
  push('route', `${level}-stair`, `${level}-stair`, { type: 'stairs', from: roomId('1'), to: `${level}-up`, fromSquare: { x: 1, y: 14 }, toSquare: { x: 2, y: 2 }, travel: { value: 1, unit: 'turn' } });
}

/** Lets the app draw the levels round `entryId`, and puts the party's marker at a square of its level. */
async function standAt(world: FakeWorld, db: Db, gm: string, campaign: string, pack: { packId: string; entryId: string }, at: readonly [number, number], explored: readonly (readonly [number, number])[]) {
  const { drawGrids } = await import('../app/useDrawnGrids.ts');
  const { loadBigMapLevels } = await import('../modules/expedition/bigMap.ts');
  const user = { id: gm, roles: { [campaign]: 'gm' } } as unknown as CurrentUser;
  const before = await loadBigMapLevels(db, campaign, { pack });
  if (!before || before === 'none') throw new Error('The drawn level was not read.');
  await drawGrids(db, user, campaign, pack.packId, before.levels, undefined);
  const after = await loadBigMapLevels(db, campaign, { pack });
  const level = after && after !== 'none' ? after.levels[after.at] : undefined;
  if (!level?.grid) throw new Error('The drawn level kept no grid.');
  world.tables.grid_moves.push({ id: 'drawn-stands', campaign_id: campaign, group_number: 1, grid_id: level.grid.id, kind: 'place', path: [at], at_col: at[0], at_row: at[1], feet: 0, clock_seconds: 0, explored: [...explored], undone: false, version: 1, created_at: '2026-12-29T10:00:00.000Z' });
  return { user, gridId: level.grid.id };
}

/** What each state draws: the level as the pack writes it, its rooms' names, where the party stands and its plan. */
function levelOf(state: string): { written: Written; names: readonly string[]; level: string; at: [number, number]; plan: [number, number][] | null } {
  const along = (from: number, to: number, row: number): [number, number][] => Array.from({ length: to - from + 1 }, (_, i) => [from + i, row]);
  const cellar = { written: CELLAR_WRITTEN as Written, names: CELLAR_ROOMS, level: 'Cellar', at: [8, 10] as [number, number], plan: [...along(9, 20, 10), ...[9, 8, 7, 6, 5].map((y): [number, number] => [20, y])] };
  const one = { ...cellar, at: [2, 2] as [number, number], plan: null };
  switch (state) {
    case 'drawnLong': {
      const rooms = CELLAR_WRITTEN.vtt.rooms.map((room) => (room.key === '4' ? { ...room, key: '999' } : room));
      return { ...cellar, written: { vtt: { ...CELLAR_WRITTEN.vtt, rooms } }, names: CELLAR_ROOMS.map((name, i) => (i === 3 ? 'The Drowned Cave of the Lantern Wardens’ Last Watch' : name)), level: 'The Flooded Cistern Beneath the Gatehouse of the Lantern Wardens' };
    }
    case 'drawnOne':
      return { ...one, written: ONE_ROOM_WRITTEN, names: ['Lamp room'] };
    case 'drawnStair':
      return { ...one, written: CELLAR_WRITTEN, names: CELLAR_ROOMS, at: [1, 14] };
    case 'drawnWays':
      return { ...one, written: THREE_WAYS_WRITTEN, names: ['Salt cave', 'Round room'], at: [6, 6] };
    case 'drawnLarge':
      return { ...one, written: hundredWritten(), names: [] };
    case 'drawnNone':
      return { ...one, written: { vtt: { columns: 24, rows: 16, rooms: [{ key: '1', squares: [[1, 8, 6, 13]] }] } }, names: ['Stair foot'] };
    default:
      return cellar;
  }
}

/** The squares of the room that a square lies in. */
function roomRound(written: Written, [x, y]: readonly [number, number]): [number, number][] {
  const rooms = written.vtt.rooms as readonly { squares: [number, number, number, number][] }[];
  const room = rooms.find(({ squares }) => squares.some(([x0, y0, x1, y1]) => x >= x0 && x < x1 && y >= y0 && y < y1));
  return (room?.squares ?? []).flatMap(([x0, y0, x1, y1]) => Array.from({ length: (x1 - x0) * (y1 - y0) }, (_, i): [number, number] => [x0 + (i % (x1 - x0)), y0 + Math.floor(i / (x1 - x0))]));
}

/** Seeds a level that the app draws, with the party on it; `roomSeen`: where it has no plan, its whole room is explored. */
async function seedDrawn(world: FakeWorld, gm: string, campaign: string, state: string, db: Db, { roomSeen = false } = {}) {
  const { registry } = await import('../app/services.ts');
  const { runCommand } = await import('../core/commands.ts');
  const { setGroupPlan } = await import('../modules/expedition/groupPlans.ts');
  const { written, names, level, at, plan } = levelOf(state);
  const rooms = written.vtt.rooms as readonly { key: string }[];
  const roomId = (key: string) => `dw-${key}`;
  world.tables.packs.push({ id: PACK, owner_user_id: gm, campaign_id: null, name: 'The Salt Cellars', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '' });
  world.tables.campaign_packs.push({ id: 'link-drawn', campaign_id: campaign, pack_id: PACK, pack_name: 'The Salt Cellars', option_choices: {}, overrides: {}, priority: 9 });
  const push = pushTo(world, PACK);
  push('location', 'dw', 'The Salt Cellars', { type: 'area' }); // words: names
  if (['drawn', 'drawnLong', 'drawnStair'].includes(state)) pushCellar(push, { level: 'dw-level', name: level, parent: 'dw', roomId }, written.vtt);
  else push('location', 'dw-level', level, { type: 'floor', parentId: 'dw', vtt: { ...written.vtt, squareFeet: 5 } });
  if (state === 'drawnStair') {
    const up = world.tables.library_entries.find((e) => e.pack_entry_id === 'dw-level-up')!;
    up.data = { ...(up.data as Record<string, unknown>), vtt: { columns: 6, rows: 6, rooms: ONE_ROOM_WRITTEN.vtt.rooms } };
  }
  const key = rooms.map(({ key: number }, i) => ({ entryId: roomId(number), number, name: names[i] ?? `Store ${number}` }));
  for (const { entryId, number, name } of key) push('location', entryId, name, { type: 'room', parentId: 'dw-level', key: number });
  world.tables.expeditions.push({ id: 'expedition-drawn', campaign_id: campaign, session_id: null, mode: 'dungeon', started_at: 0, ended_at: null, who_went: [], summary: null, started_by: gm, undone: false, version: 1 });
  // One of the party carries a light.
  world.tables.members.push({ campaign_id: campaign, user_id: 'drawn-player', base_role: 'player' });
  world.tables.actors.push({ id: 'drawn-bryn', campaign_id: campaign, name: 'Bryn', kind: 'pc', owner_type: 'user', owner_user_id: 'drawn-player', approval: 'approved', status: 'active' });
  push('lightType', 'drawn-lantern', 'Lantern', { radius: '30 ft' });
  world.tables.character_lights.push({ id: 'drawn-light', campaign_id: campaign, actor_id: 'drawn-bryn', name: 'Lantern', type_id: 'drawn-lantern', lit_at: 0, burn_seconds: 3600, warn_seconds: 600, version: 1 });
  world.signInAs(gm);
  const pack = { packId: PACK, entryId: 'dw-level' };
  if (state !== 'drawnNone') {
    const seen = plan ? CELLAR_START.flatMap(([x, y, length]) => Array.from({ length }, (_, i): [number, number] => [x + i, y])) : roomSeen ? roomRound(written, at) : [at];
    const { user, gridId } = await standAt(world, db, gm, campaign, pack, at, seen);
    const place = world.tables.places.find((p) => p.pack_entry_id === 'dw-level')!;
    world.tables.group_places.push({ id: 'drawn-visit', campaign_id: campaign, expedition_id: 'expedition-drawn', group_number: 1, place_id: place.id, shown: true, moved_on: false, undone: false, version: 1, created_at: '2026-12-29T09:59:00.000Z' });
    // The party came out of room 1 by its door, which stands open.
    if (plan) world.tables.group_sights.push({ id: 'drawn-sight', campaign_id: campaign, group_number: 1, grid_id: gridId, looks: [{ door: 5, open: true }], rooms: [], undone: false, version: 1, created_by: gm, created_at: '2026-12-29T10:00:00.000Z' });
    const kept = plan && (await runCommand(registry, db, user, setGroupPlan, { campaignId: campaign, group: 1, gridId, path: plan, way: null }));
    if (kept && !kept.ok) throw new Error(kept.message);
  }
  return { pack, key };
}

/** Seeds a level that the app draws and opens the GM's map on it. */
export async function openDrawnMap(world: FakeWorld, gm: string, campaign: string, state: string, db: Db) {
  if (state.startsWith('drawnPlayers')) return openPlayersDrawn(world, gm, campaign, state, db);
  const { createElement } = await import('react');
  const { DungeonMap } = await import('../app/DungeonMap.tsx');
  const { ToastHost } = await import('../ui/ToastHost.tsx');
  const { BookFaces } = await import('../ui/BookFaces.tsx');
  const { pack, key } = await seedDrawn(world, gm, campaign, state, db);
  const map = createElement(DungeonMap, {
    db,
    user: { id: gm, roles: { [campaign]: 'gm' } } as unknown as CurrentUser,
    campaignId: campaign,
    place: { pack },
    group: 1,
    perStep: { formula: 'speed', familiarFormula: 'speed * 2', unit: 'ft' },
    members: [{ id: 'drawn-bryn', name: 'Bryn', speed: 60 }],
    turnAt: 0,
    keyOf: (id: string) => (id === 'dw-level' ? key : []),
    onKey: () => undefined,
    onNextTurn: () => true,
    onClose: () => undefined,
  });
  return createElement(ToastHost, null, createElement(BookFaces, null, map));
}

/** A player's Scene on a drawn level: the GM's device has sent the level's doors and the party's drawing (#1865). */
async function openPlayersDrawn(world: FakeWorld, gm: string, campaign: string, state: string, db: Db) {
  const { registry } = await import('../app/services.ts');
  const { runCommand } = await import('../core/commands.ts');
  const { loadBigMapLevels, loadGridMoves } = await import('../modules/expedition/bigMap.ts');
  const { sendLevelDrawing } = await import('../modules/expedition/drawnGrid.ts');
  const { playersDrawing } = await import('../modules/expedition/drawnViews.ts');
  const { revealGrid } = await import('../modules/expedition/dungeonMaps.ts');
  const { doorsToSend, sendDoorsOfLevels } = await import('../modules/expedition/levelDoors.ts');
  const { openSquares } = await import('../modules/expedition/levelReach.ts');
  const { loadLiveReveals, loadPlayersDungeons } = await import('../modules/expedition/playersMap.ts');
  const { drawPlayersLine, seedCaller } = await import('./playersLineLayout.tsx');
  const kind = state.slice('drawnPlayers'.length);
  const { pack } = await seedDrawn(world, gm, campaign, ['Whole', 'Wait', 'Tab'].includes(kind) ? 'drawn' : `drawn${kind}`, db, { roomSeen: true });
  const user = { id: gm, roles: { [campaign]: 'gm' } } as unknown as CurrentUser;
  const dungeon = await loadBigMapLevels(db, campaign, { pack });
  const moves = await loadGridMoves(db, campaign);
  if (!dungeon || dungeon === 'none' || !moves) throw new Error('The drawn level was not read.');
  const level = dungeon.levels[dungeon.at]!;
  const gridId = level.grid!.id;
  const done = async (sent: Promise<{ ok: boolean }>) => {
    if (!(await sent).ok) throw new Error('The players’ level was not sent.');
  };
  if (kind === 'Whole') await done(runCommand(registry, db, user, revealGrid, { campaignId: campaign, gridId, label: 'The whole Cellar', squares: openSquares(dungeon, dungeon.at, moves), whole: true })); // words: names
  await done(runCommand(registry, db, user, sendDoorsOfLevels, { campaignId: campaign, levels: doorsToSend(campaign, dungeon) }));
  const drawing = playersDrawing({ ...level, squares: level.squares! }, dungeon.shownWays, moves, (await loadLiveReveals(db, campaign))!, 1);
  if (kind !== 'Wait') await done(runCommand(registry, db, user, sendLevelDrawing, { campaignId: campaign, gridId, group: 1, drawing: drawing!, asOf: 0 }));
  world.tables.members.push({ campaign_id: campaign, user_id: 'gull-player', base_role: 'player' });
  world.tables.actors.push({ id: 'gull-bryn', campaign_id: campaign, name: 'Bryn', kind: 'pc', owner_type: 'user', owner_user_id: 'gull-player', approval: 'approved', status: 'active' });
  seedCaller(world, campaign);
  world.signInAs('gull-player');
  const shown = (await loadPlayersDungeons(db, campaign))?.get(1);
  if (!shown) throw new Error('The players know no drawn level.');
  if (kind === 'Tab') {
    const { createElement } = await import('react');
    const { PlayerPageMap } = await import('../app/playerPage/PlayerPageMap.tsx');
    await import('../app/playerPage/PlayerPage.css');
    const tile = createElement(PlayerPageMap, { db, campaignId: campaign, shown: { group: 1, kind: 'dungeon', dungeon: shown }, onOpenScene: () => undefined });
    return createElement('div', { className: 'player-page' }, createElement('div', { className: 'player-page__top player-page__top--map' }, createElement('div'), tile));
  }
  return drawPlayersLine(world, campaign, 'line', db, shown);
}

/**
 * Puts a room of the place page's pack on the cellar, as its room 2 (98-4); called once the pack's entries are in the
 * world. `page`: gives the cellar itself for the party's place, where the pack names a map file ('file') or no size ('feet').
 */
export function onTheCellar(world: FakeWorld, packId: string, room: { id: string }, page: string | null) {
  const entry = world.tables.library_entries.find((e) => e.pack_id === packId && e.pack_entry_id === room.id);
  if (!entry) throw new Error('The room is not in the pack.');
  const data = entry.data as Record<string, unknown>;
  const parent = String(data.parentId);
  entry.data = { ...data, parentId: 'cellar', key: '2' };
  const roomId = (key: string) => (key === '2' ? room.id : `cellar-${key}`);
  const push = pushTo(world, packId);
  pushCellar(push, { level: 'cellar', name: 'Cellar', parent, roomId });
  for (const [i, name] of CELLAR_ROOMS.entries()) if (i !== 1) push('location', roomId(String(i + 1)), name, { type: 'room', parentId: 'cellar', key: String(i + 1) });
  if (!page) return null;
  const level = world.tables.library_entries.find((e) => e.pack_id === packId && e.pack_entry_id === 'cellar')!.data as { id: string; name: string; exploration?: unknown; vtt: Record<string, unknown> };
  level.exploration = 'dungeon';
  if (page === 'file') level.vtt.file = 'maps/cellar.uvtt';
  else delete level.vtt.squareFeet;
  return level;
}

/** The party's marker in the middle of room 2, the store explored. */
export const standInTheStore = (world: FakeWorld, db: Db, gm: string, campaign: string, pack: { packId: string; entryId: string }) =>
  standAt(world, db, gm, campaign, pack, [11, 3], Array.from({ length: 30 }, (_, i): [number, number] => [9 + (i % 6), 1 + Math.floor(i / 6)]));
