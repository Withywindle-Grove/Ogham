// Which door of a level's map file is which way of the pack (SB21; #1791, #1802). The file knows a door by its line, the
// pack a way by its door point (07 §3 `door`): the GM's device ties them and sends the ties (map.sendDoors), so that the
// database can keep a hidden way's door from players until the way is shown (way.reveal).
//   * A way's door is the nearest within half a square of its point (`doorOfRoute`).
//   * A hidden way whose point misses every door hides each door that touches its square.
//   * A hidden door or secret way with no point hides each door that no plain way names: the app can't tell which is its
//     own, so it says nothing of them.
//   * A hidden way from a place the pack doesn't have may be on any level: it counts on each.
// Pure. Every example is invented.
import type { GridDoor } from './dungeonMaps.ts';
import { levelOf, type LevelPlace } from './levelFile.ts';
import { doorOfRoute, readDoorPoint } from './levelMap.ts';
import { isHiddenWay } from './packWays.ts';
import type { SquarePoint } from './vttReader.ts';

/** A door of a level tied to a way: the door's number in the grid's doors, and the way's id in the pack. */
export interface DoorTie {
  door: number;
  route: string;
  /** The pack hides the way, found since or not. */
  hidden: boolean;
}

/** A pack's route as read: whole, `keptAsHidden`, its ends as they are now. */
interface PackWay {
  packEntryId: string;
  data: Record<string, unknown>;
}

/** A door's middle in squares: the middle of its line's ends. */
export function doorMiddle(door: Pick<GridDoor, 'line'>): SquarePoint {
  const first = door.line[0] ?? [0, 0];
  const last = door.line[door.line.length - 1] ?? first;
  return { x: (first[0] + last[0]) / 2, y: (first[1] + last[1]) / 2 };
}

/** Whether a place or one over it is not in the pack, so that it may lie anywhere. */
function lost(id: string, byId: ReadonlyMap<string, LevelPlace>): boolean {
  const seen = new Set<string>();
  for (let at: string | null = id; at && !seen.has(at); at = byId.get(at)?.parentId ?? null) {
    if (!byId.has(at)) return true;
    seen.add(at);
  }
  return false;
}

/** The ties of a level's doors, in the order of the doors; a door has one for each way that names it. */
export function doorTies(doors: readonly GridDoor[], levelId: string, places: ReadonlyMap<string, LevelPlace>, routes: readonly PackWay[]): DoorTie[] {
  const middles = doors.map((d) => ({ at: doorMiddle(d) }));
  const here = routes.flatMap(({ packEntryId: route, data }) => {
    const from = typeof data.from === 'string' ? data.from : '';
    const hidden = isHiddenWay(data);
    const on = levelOf(from, places) === levelId || (hidden && (!from || lost(from, places)));
    return on ? [{ route, hidden, isDoor: data.type === 'door' || data.type === 'secret', point: readDoorPoint(data.door) }] : [];
  });
  const plain = new Set<number>();
  const ties = here.flatMap(({ route, hidden, point }): DoorTie[] => {
    if (!point) return [];
    const door = doorOfRoute(point, middles);
    if (door !== null) {
      if (!hidden) plain.add(door);
      return [{ door, route, hidden }];
    }
    if (!hidden) return [];
    // The squares that hold the point: both sides of a grid line it lies on.
    const holds = ([x, y]: readonly [number, number]) => x <= point.x && point.x <= x + 1 && y <= point.y && point.y <= y + 1;
    return doors.flatMap((d, i) => (d.squares.some(holds) ? [{ door: i, route, hidden }] : []));
  });
  for (const { route, hidden, isDoor, point } of here)
    if (hidden && isDoor && !point) doors.forEach((_, door) => plain.has(door) || ties.push({ door, route, hidden }));
  return ties.sort((a, b) => a.door - b.door);
}

/**
 * The doors of a level that players may not know of, by number: tied to a hidden way not shown, or marked secret in the
 * file with no hidden way of its own shown. `shown`: the ways the GM showed (way.reveal). The database's
 * `private.hidden_doors` gives the same.
 */
export function unfoundDoors(doors: readonly GridDoor[], ties: readonly DoorTie[], shown: ReadonlySet<string>): Set<number> {
  return new Set(
    doors.flatMap((door, i) => {
      const ways = ties.filter((t) => t.door === i && t.hidden);
      return ways.some((t) => !shown.has(t.route)) || (door.secret && ways.length === 0) ? [i] : [];
    }),
  );
}

/**
 * Every hidden way of the pack with its door point as the pack writes it (null: none): what the ties were worked out
 * from. The database holds a level's doors back while a hidden way of it is not here, or has another point.
 */
export const hiddenWays = (routes: readonly PackWay[]): Record<string, unknown> =>
  Object.fromEntries(routes.filter((r) => isHiddenWay(r.data)).map((r) => [r.packEntryId, r.data.door ?? null]));
