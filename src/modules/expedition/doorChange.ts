// A tap on a door of the GM's dungeon map, worked out before it is sent (SB21; pts-16 to pts-19, pts-34; #1793): what the
// door is called in the log, which ways a Reveal shows, and which doors each group on the level has in sight once the
// door has changed, so that a group sees the change only where it looks. The state and what it offers are doors.ts's and
// doorsStanding.ts's. Pure. Every example is invented.
import { markersOf, type BigMapLevel, type BigMapLevels, type GridMoveRow } from './bigMap.ts';
import type { GroupDoors, Square } from './dungeonMaps.ts';
import { doorsInSight, doorsNow } from './doorSights.ts';
import { openDoors, type DoorsKept } from './doorsStanding.ts';
import { unfoundDoors } from './doorTies.ts';
import { sightRadius } from './gridFog.ts';
import { inRoom } from './levelMap.ts';

/** The rooms on the two sides of a door, by their keys, in the level's order. */
export function roomsBeside(level: Pick<BigMapLevel, 'grid' | 'rooms'>, door: number): string[] {
  const squares = level.grid?.doors[door]?.squares ?? [];
  const beside = new Set(squares.map(([x, y]) => inRoom(level, { x, y })));
  return level.rooms.map((room) => room.key).filter((key) => beside.has(key));
}

/** The room a found door leads to: of the two beside it, the one nobody has set foot in, else the later in the key. */
export function roomBeyond(level: Pick<BigMapLevel, 'grid' | 'rooms'>, door: number, explored: readonly Square[]): string | null {
  const beside = roomsBeside(level, door);
  const entered = new Set(explored.map(([x, y]) => inRoom(level, { x, y })));
  return beside.find((key) => !entered.has(key)) ?? beside.at(-1) ?? null;
}

/** A door in the GM's log: "the door between Gate hall and Long store", "the door of Gate hall", "a door of Ground floor". */
export const doorName = (rooms: readonly string[], level: string): string =>
  rooms.length > 1 ? `the door between ${rooms[0]} and ${rooms[1]}` : rooms.length === 1 ? `the door of ${rooms[0]}` : `a door of ${level}`;

/** The hidden ways a Reveal of this door shows: its own not shown yet. None: the pack doesn't say which way it is. */
export const waysToShow = ({ ties }: Pick<BigMapLevel, 'ties'>, door: number, shown: ReadonlySet<string>): string[] => [
  ...new Set(ties.filter((t) => t.door === door && t.hidden && !t.guess && !shown.has(t.route)).map((t) => t.route)),
];

/**
 * Why players still can't know of a door once the ways of its own are shown (`unfoundDoors`); null: they can.
 *   * `open way`: the map's file marks the door secret, and the pack has its way as an open one: there is none to show.
 *   * `no way`: the file marks it secret, and no way of the pack says that it is its own (one that
 *     gives no point here doesn't).
 *   * `held`: other hidden ways not shown give no point on the map, so any of them may be this door. Their ids.
 */
export type StaysHidden = { why: 'held'; ways: string[] } | { why: 'open way' } | { why: 'no way' };

export function staysHidden({ grid, ties }: Pick<BigMapLevel, 'grid' | 'ties'>, door: number, shown: ReadonlySet<string>): StaysHidden | null {
  const own = ties.filter((t) => t.door === door);
  // First, because no other way shown finds such a door: to send the GM to one would give that one away for nothing.
  const named = own.filter((t) => !t.guess);
  if (grid?.doors[door]?.secret && !named.some((t) => t.hidden)) return { why: named.length > 0 ? 'open way' : 'no way' };
  const held = own.filter((t) => t.hidden && t.guess && !shown.has(t.route)).map((t) => t.route);
  return held.length > 0 ? { why: 'held', ways: [...new Set(held)] } : null;
}

/** The doors each group that stands on the level has in sight once a door has changed: `stands` open or shut, or the ways
 *  of `reveals` shown. */
export function sightsAfter({ dungeon, level, kept, moves, radii, door, stands, reveals = [] }: {
  dungeon: Pick<BigMapLevels, 'packDoors' | 'shownWays'>;
  level: BigMapLevel;
  kept: DoorsKept;
  moves: readonly GridMoveRow[];
  /** The radius text of each lit light, by group. */
  radii: ReadonlyMap<number, readonly (string | null)[]>;
  door: number;
  /** Whether the door lets the light through now; left out: as it stood. */
  stands?: boolean;
  reveals?: readonly string[];
}): GroupDoors[] {
  const { grid, rooms, ties } = level;
  if (!grid) return [];
  const open = openDoors(level, dungeon.packDoors, kept);
  if (stands === true) open.add(door);
  if (stands === false) open.delete(door);
  const unfound = reveals.length > 0 ? unfoundDoors(grid.doors, ties, new Set([...dungeon.shownWays, ...reveals])) : level.unfound;
  const lit = { ...grid, doors: doorsNow(grid.doors, open, unfound) };
  return markersOf(moves)
    .filter((m) => m.gridId === grid.id)
    .map((m) => ({ group: m.group, grid: grid.id, doors: doorsInSight({ level: lit, rooms, path: [m.at], radius: sightRadius(radii.get(m.group) ?? [], grid.feet) }) }));
}
