// Which door of a level's map file is which way of the pack (SB21; #1791, #1802). The file knows a door by its line, the
// pack a way by its door point (07 §3 `door`): the GM's device ties them and sends the ties (map.sendDoors), so that the
// database can keep a hidden way's door from players until the way is shown (way.reveal).
//   * A way's door is the nearest within half a square of its point (`doorOfRoute`).
//   * A hidden way whose point misses every door hides each door that touches its square. Of a door that the file marks
//     secret it is only a `guess` (below), and none where another way names that door by its point.
//   * A way is on the level it starts on, a hidden one on the level it ends on too (#1961). Its point is written on the
//     level it starts on: it is read on the other only when the way starts on no level (the moor, outside the front door).
//   * A hidden door-way (a door, a secret way, or any way with a door point, as a hidden stair behind a secret door) with
//     no point here hides each door that no way names by its point: the app can't tell which is its own (`guess`), so
//     players are told of none of them. The GM's own marker is not stopped there (`walledDoors`). Such a tie only holds a
//     door back: once the way is shown it finds no door that the file marks secret.
//   * On a level that the app draws, the secret doors round the steps of a hidden way are that way's own (`steps`, #1864),
//     though its point is on the other level or nowhere: else nobody would ever find them. One that another way names by
//     its point stays that way's.
//   * A hidden way from or to a place the pack doesn't have may be on any level, and so may its point: it counts on each,
//     with no point.
// Pure. Every example is invented.
import type { GridDoor } from './dungeonMaps.ts';
import { levelOf, type LevelPlace } from './levelFile.ts';
import { doorOfRoute, readDoorPoint, type SquareRect } from './levelMap.ts';
import { isHiddenWay } from './packWays.ts';
import { wayType } from '../library/routes.ts';
import type { SquarePoint } from './vttReader.ts';

/** A door of a level tied to a way: the door's number in the grid's doors, and the way's id in the pack. */
export interface DoorTie {
  door: number;
  route: string;
  /** The pack hides the way, found since or not. */
  hidden: boolean;
  /** The way gives no point on this level, or one that misses every door beside a secret one, so this door may not be its
   *  own: it only holds the door back from players: it never finds a secret one, and gives it no state (`wayOfDoor`). */
  guess?: true;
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

/** The ties of a level's doors, in the order of the doors; a door has one for each way that names it. `steps`: on a level
 *  that the app draws, the squares of the steps that each hidden way uses there (`hiddenSteps`). */
export function doorTies(doors: readonly GridDoor[], levelId: string, places: ReadonlyMap<string, LevelPlace>, routes: readonly PackWay[], steps: readonly { route: string; squares: SquareRect }[] = []): DoorTie[] {
  const middles = doors.map((d) => ({ at: doorMiddle(d) }));
  /** Whether a way is, or may be, on this level (null: it is not), and whether its point is on this level. */
  const reads = (data: Record<string, unknown>, hidden: boolean): { point: boolean } | null => {
    const [from, to] = [data.from, data.to].map((id) => (typeof id === 'string' ? id : '')) as [string, string];
    const start = levelOf(from, places);
    if (start === levelId) return { point: true };
    if (start === null && (!from || lost(from, places))) return hidden ? { point: false } : null;
    if (levelOf(to, places) === levelId) return hidden || start === null ? { point: start === null } : null;
    return hidden && lost(to, places) ? { point: false } : null;
  };
  const here = routes.flatMap(({ packEntryId: route, data }) => {
    const hidden = isHiddenWay(data);
    const on = reads(data, hidden);
    return on ? [{ route, hidden, isDoor: ['door', 'secret'].includes(wayType(data)) || data.door != null, point: on.point ? readDoorPoint(data.door) : null }] : [];
  });
  /** The doors that a way names by its point: no other way's. */
  const named = new Set(here.flatMap(({ point }) => (point ? [doorOfRoute(point, middles)] : [])));
  /** The secret doors round each hidden way's own steps. */
  const own = new Map(
    here.filter((way) => way.hidden).map(({ route }) => {
      const under = steps.filter((s) => s.route === route).map((s) => s.squares);
      const onSteps = ([x, y]: readonly [number, number]) => under.some((r) => x >= r.x0 && x < r.x1 && y >= r.y0 && y < r.y1);
      return [route, doors.flatMap((d, door) => (d.secret && !named.has(door) && d.squares.some(onSteps) ? [door] : []))] as const;
    }),
  );
  /** The doors whose way is known: no guess is made at one. */
  const known = new Set([...named, ...[...own.values()].flat()]);
  const ties = here.flatMap(({ route, hidden, point }): DoorTie[] => {
    const ofSteps = (own.get(route) ?? []).map((door) => ({ door, route, hidden }));
    if (!point) return ofSteps;
    const door = doorOfRoute(point, middles);
    if (door !== null) return [...ofSteps, { door, route, hidden }];
    if (!hidden) return [];
    // The squares that hold the point: both sides of a grid line it lies on.
    const holds = ([x, y]: readonly [number, number]) => x <= point.x && point.x <= x + 1 && y <= point.y && point.y <= y + 1;
    return [
      ...ofSteps,
      ...doors.flatMap((d, i): DoorTie[] => {
        if (!d.squares.some(holds)) return [];
        if (!d.secret) return [{ door: i, route, hidden }];
        return known.has(i) ? [] : [{ door: i, route, hidden, guess: true }];
      }),
    ];
  });
  for (const { route, hidden, isDoor, point } of here)
    if (hidden && isDoor && !point && !own.get(route)?.length) doors.forEach((_, door) => known.has(door) || ties.push({ door, route, hidden, guess: true }));
  return ties.sort((a, b) => a.door - b.door);
}

/**
 * The doors of a level that players may not know of, by number: tied to a hidden way not shown, or marked secret in the
 * file with no hidden way of its own shown (a `guess` is none). `shown`: the ways the GM showed (way.reveal). The database's
 * `private.hidden_doors` gives the same.
 */
export function unfoundDoors(doors: readonly GridDoor[], ties: readonly DoorTie[], shown: ReadonlySet<string>): Set<number> {
  return new Set(
    doors.flatMap((door, i) => {
      const ways = ties.filter((t) => t.door === i && t.hidden);
      return ways.some((t) => !shown.has(t.route)) || (door.secret && ways.every((t) => t.guess)) ? [i] : [];
    }),
  );
}

/**
 * The doors that stop the GM's own marker, and that its map marks as secret, by number: those of `unfoundDoors` that a
 * hidden way not shown names by its point, or that the file marks secret. One held from players only because the app
 * can't tell which door is a hidden way's own is an ordinary door to the GM (#1961): else one such way shut the party in.
 */
export function walledDoors(doors: readonly GridDoor[], ties: readonly DoorTie[], shown: ReadonlySet<string>): Set<number> {
  const known = new Set(ties.filter((t) => t.hidden && !t.guess && !shown.has(t.route)).map((t) => t.door));
  return new Set([...unfoundDoors(doors, ties, shown)].filter((i) => known.has(i) || doors[i]!.secret));
}

/**
 * Every hidden way of the pack with its door point as the pack writes it (null: none): what the ties were worked out
 * from. The database holds a level's doors back while a hidden way of it is not here, or has another point.
 */
export const hiddenWays = (routes: readonly PackWay[]): Record<string, unknown> =>
  Object.fromEntries(routes.filter((r) => isHiddenWay(r.data)).map((r) => [r.packEntryId, r.data.door ?? null]));
