// What a group has in sight on a dungeon level, as the GM's device sends it with a move and with a door's change (SB21,
// SB23; pts-24, pts-26, pts-34; #1791): the doors, by their numbers in the grid's doors, and the rooms a move enters, each
// with its number and the square the number stands on. Players then see each door as their group last saw it. The database
// works out itself whether a door stands open, and leaves out one players may not know of. Pure; every example invented.
import type { DoorTie } from './doorTies.ts';
import type { GridDoor, Square } from './dungeonMaps.ts';
import { fogCleared, type SightShape, sightGrid } from './gridFog.ts';
import type { LevelRoom } from './levelMap.ts';

/** The way a door goes by: a plain one before a hidden one, else the first; null when no way of the pack names it (one that
 *  only may be behind it, `guess`, does not): the door then has a state of its own. The database's `private.door_open`
 *  picks the same. */
export function wayOfDoor(ties: readonly DoorTie[], door: number): string | null {
  const own = ties.filter((t) => t.door === door && !t.guess);
  return (own.find((t) => !t.hidden) ?? own[0])?.route ?? null;
}

/** A level's doors as they stand now, for the marker and the light: only one in `open` lets them through. A door the
 *  party has not found (`unfound`) is wall, whatever its state. */
export const doorsNow = (doors: readonly GridDoor[], open: ReadonlySet<number>, unfound: ReadonlySet<number>): GridDoor[] =>
  doors.map((door, i) => ({ ...door, closed: unfound.has(i) || !open.has(i) }));

/** A move, or a stand (a path of one square), as its sight reads it. */
export interface Seen {
  /** The level, its doors as they stand now (`doorsNow`). */
  level: Omit<SightShape, 'doors'> & { doors: readonly GridDoor[] };
  rooms: readonly LevelRoom[];
  /** The path's squares, the start included; one square for a group that stands. */
  path: readonly Square[];
  /** How far the group sees, in squares (`sightRadius`); null: no light, its own squares only. */
  radius: number | null;
}

/** The doors a group has in sight along a path, by number: each that touches a square the move would clear on a level
 *  never seen before (`fogCleared`: within the light, no wall or shut door between, and a room entered whole). */
export function doorsInSight({ level, rooms, path, radius }: Seen): number[] {
  const seen = new Set(fogCleared({ sight: sightGrid(level), rooms, path, radius, explored: [] }).map(([x, y]) => `${x},${y}`));
  return level.doors.flatMap((door, i) => (door.squares.some(([x, y]) => seen.has(`${x},${y}`)) ? [i] : []));
}

/** The rooms with a number that a path enters, in the order entered: one walked through counts (pts-26). `at`: the square
 *  under the number (the middle of the room's first rectangle, where the GM's map has it). */
export function roomsEntered(rooms: readonly LevelRoom[], path: readonly Square[]): { number: string; at: Square }[] {
  const entered = new Map<string, Square>();
  for (const [x, y] of path)
    for (const { key, squares } of rooms) {
      const first = squares[0];
      if (!key || !first || entered.has(key) || !squares.some((r) => x >= r.x0 && x < r.x1 && y >= r.y0 && y < r.y1)) continue;
      entered.set(key, [Math.floor((first.x0 + first.x1) / 2), Math.floor((first.y0 + first.y1) / 2)]);
    }
  return [...entered].map(([number, at]) => ({ number, at }));
}
