// The GM putting a group anywhere on a dungeon map (dungeon-maps DM4's party.place; frame 82-9 of december/82; #960): a held
// marker let go on a square, or a tap where the group has no marker on the level shown. At once: no path, no feet, no
// time. A room it stands in becomes the group's place; on another level the level does, if not a room. One Undo takes
// back the place first, then the move. A room picked in the place picker, on a level with a grid, sets the marker down on
// the room's number square (`markAtRoom`). The database ends the group's plan (#1790).
import type { RefObject } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest, type ChangeTarget } from '../core/undo.ts';
import { groupArrived } from '../modules/expedition/arrival.ts';
import { exploredOn, loadBigMapLevels, markersOf, roomAt, roomMiddle, type BigMapLevel, type BigMapLevels, type GridMoveRow } from '../modules/expedition/bigMap.ts';
import { BIG_MAP_WORDS } from '../modules/expedition/bigMapWords.ts';
import { levelNow, loadDoorsKept, type LevelNow } from '../modules/expedition/doorsStanding.ts';
import { doorsInSight, roomsEntered } from '../modules/expedition/doorSights.ts';
import { placeParty, type Square } from '../modules/expedition/dungeonMaps.ts';
import { fogCleared, sightRadius } from '../modules/expedition/gridFog.ts';
import { groundEntered } from '../modules/expedition/hexGround.ts';
import { loadGroupPlaces, loadPackPlaces, readableEntryAtHand, setPlace } from '../modules/expedition/placePlay.ts';
import { useToast } from '../ui/ToastHost.tsx';
import { countTreasureOnArrival } from './partyXpFeed.ts';
import { registry } from './services.ts';
import { drawGrids } from './useDrawnGrids.ts';
import { whyNotUndone } from './undoWords.ts';

/** Who a toast names: the party, or a group of a split party. */
const whoOf = (g: number) => (g === 1 ? 'The party' : `Group ${g}`);

/** What a group put down on a square clears and sees there. */
function seenFrom(level: BigMapLevel, now: LevelNow, at: Square, radius: number | null, explored: Square[]) {
  const { rooms } = level;
  const { grid, open } = now.light;
  return {
    explored: fogCleared({ sight: open, rooms, path: [at], radius, explored }),
    sight: { doors: doorsInSight({ level: grid, rooms, path: [at], radius }), rooms: roomsEntered(rooms, [at]) },
  };
}

/**
 * A place picked in the place picker, a room of a dungeon level that keeps a grid (82-9's ⓘ: "on a dungeon level the marker stands at the
 * place's number"): the group's marker set down on the room's number square (`party.place`, the room cleared whole, no
 * feet, no time). Gives back the placing for the move's Undo; null where there is nothing to set down (not a room on
 * a level with a grid, or the read or the command failed).
 */
export async function markAtRoom(db: Db, user: CurrentUser, campaignId: string, group: number, pack: { packId: string; entryId: string }, regionalTables?: Record<string, unknown>): Promise<{ name: string; target: ChangeTarget | null } | null> {
  let found = await loadBigMapLevels(db, campaignId, { pack });
  if (!found || found === 'none') return null;
  // A level that the app draws gets its grid now, so that the party has its marker from the first step (#1864).
  if ((await drawGrids(db, user, campaignId, found.packId, found.levels.slice(found.at, found.at + 1), regionalTables)).kept > 0) found = await loadBigMapLevels(db, campaignId, { pack });
  if (!found || found === 'none') return null;
  const level = found.levels[found.at];
  const room = level?.rooms.find((r) => r.entryId === found.entryId);
  const middle = room ? roomMiddle(room) : null;
  if (!level?.grid || !room || !middle) return null;
  const at: Square = [Math.floor(middle.x), Math.floor(middle.y)];
  const doors = await loadDoorsKept(db, campaignId, pack.packId);
  const now = doors && levelNow(level, found.packDoors, doors);
  if (!now) return null;
  const placed = await runCommand(registry, db, user, placeParty, { campaignId, group, gridId: level.grid.id, at, ...seenFrom(level, now, at, null, []) });
  return placed.ok ? { name: placeParty.name, target: placed.target ?? null } : null;
}

/** Puts a group down on a square of the level shown. `busyRef` is set while a move is sent: one at a time. */
export function usePutDown({
  db,
  user,
  campaignId,
  group,
  levels,
  index,
  now,
  moves,
  radii,
  busyRef,
  changed,
  regionalTables,
  expeditionId,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  /** The page's group. */
  group: number;
  /** The dungeon's levels; null until read. */
  levels: BigMapLevels | null;
  /** The level shown, and how it stands. */
  index: number;
  now: LevelNow | null;
  moves: readonly GridMoveRow[];
  /** The radius text of each lit light, by group. */
  radii: ReadonlyMap<number, readonly (string | null)[]>;
  busyRef: RefObject<boolean>;
  changed: () => void;
  /** The setting's regional tables: the place made there keeps its region (#2085). */
  regionalTables: Record<string, unknown> | undefined;
  /** The expedition under way, if one is. */
  expeditionId: string | null;
}): (g: number, to: Square) => Promise<void> {
  const show = useToast();

  async function undo(steps: readonly { name: string; target: ChangeTarget | null }[]) {
    for (const step of steps) {
      const why = whyNotUndone(await undoLatest(registry, db, user, campaignId, step.name, step.target));
      if (why) {
        show({ text: why, error: true });
        break;
      }
    }
    changed();
  }

  /** The ground another group enters when it is put down here (#2808); the page's own group is in the dungeon's hex. */
  async function groundOf(g: number, to: { packId: string; entryId: string }) {
    if (!expeditionId || g === group) return null;
    const [standing, places] = await Promise.all([loadGroupPlaces(db, campaignId, expeditionId), loadPackPlaces(db, campaignId)]);
    return standing && places ? groundEntered(places, standing.get(g)?.place?.pack ?? null, to, expeditionId) : null;
  }

  return async (g, to) => {
    const level = levels?.levels[index];
    if (!levels || !level || !now || busyRef.current) return;
    const { grid } = now;
    const before = markersOf(moves).find((m) => m.group === g);
    const other = before ? before.gridId !== grid.id : g !== group || index !== levels.at;
    busyRef.current = true;
    const made = await runCommand(registry, db, user, placeParty, { campaignId, group: g, gridId: grid.id, at: to, ...seenFrom(level, now, to, sightRadius(radii.get(g) ?? [], grid.feet), exploredOn(moves, grid.id, g)) });
    if (!made.ok) {
      busyRef.current = false;
      return show({ text: made.message, error: true });
    }
    // Out of a room into a corridor, the level is the place again.
    const wasIn = before && !other ? roomAt(level.rooms, before.at) : null;
    const entryId = roomAt(level.rooms, to)?.entryId ?? (other || wasIn ? level.entryId : null);
    const entry = entryId ? await readableEntryAtHand(db, { userId: user.id, campaignId }, levels.packId, entryId) : null;
    const moved = entry && entryId ? await runCommand(registry, db, user, setPlace, { campaignId, group: g, name: '', packEntry: entry, regionalTables, ground: await groundOf(g, { packId: levels.packId, entryId }) }) : null;
    busyRef.current = false;
    if (moved && !moved.ok) show({ text: moved.message, error: true });
    groupArrived({ registry, db, user, campaignId, group: g }, moved, countTreasureOnArrival);
    changed();
    const steps = [...(moved?.ok ? [{ name: setPlace.name, target: moved.target ?? null }] : []), { name: placeParty.name, target: made.target ?? null }];
    show({ text: BIG_MAP_WORDS.placed(whoOf(g), moved?.ok && entry ? entry.name : level.name), detail: BIG_MAP_WORDS.placedDetail, onUndo: () => void undo(steps) });
  };
}
