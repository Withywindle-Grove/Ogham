// What "the whole level" shows players (#1785; pts-22, Francis, 22 Dec 2026): the squares a party can reach from the
// dungeon's ways in without a secret door or a hidden way not found yet. The GM reveals the rest by hand, room by room.
//   * The ways in: each route from outside the dungeon onto one of its levels. From there the walk goes through every
//     door but an unfound secret one, and along the open ways from level to level, so a stair in a hidden part opens
//     nothing on the next level.
//   * With no way in marked, the walk starts where the party first stood in the dungeon; a level that is still not
//     reached is walked from where the party first stood on it. One square each time, so the walk never holds both sides
//     of an unfound secret door. With neither, nothing of the level is open.
// Pure: the levels, their links and the live moves in, squares out. Every example is invented.
import { unfoundSecrets, type BigMapLevels, type GridMoveRow } from './bigMap.ts';
import type { Square } from './dungeonMaps.ts';
import { canStep, walkGrid } from './gridPath.ts';
import type { LinkEnd } from './levelLinks.ts';

/** The most squares one reveal may hold (the database's `grid_reveals.squares`, 1 to 20000). */
export const REVEAL_MOST_SQUARES = 20000;

/** The squares of level `index` to show as the whole level, row by row; null (all of it) when no secret door or hidden
 *  way of the dungeon is left to find; none when no open way into the level is known. `moves`: oldest first. */
export function openSquares(dungeon: Pick<BigMapLevels, 'levels' | 'links'>, index: number, moves: readonly GridMoveRow[]): Square[] | null {
  const unfound = dungeon.levels.map((l) => (l.grid ? unfoundSecrets(l.grid.doors, l.found) : new Set<number>()));
  if (unfound.every((doors) => doors.size === 0) && !dungeon.links.some((l) => l.hidden)) return null;
  const grids = dungeon.levels.map((l, i) => (l.grid ? walkGrid(l.grid, unfound[i]!) : null));
  const seen = grids.map((g) => new Uint8Array(g ? g.width * g.height : 0));
  const queue: { level: number; square: Square }[] = [];
  const reach = (level: number, square: Square) => {
    const grid = grids[level];
    const [x, y] = square;
    if (!grid || x < 0 || y < 0 || x >= grid.width || y >= grid.height || seen[level]![y * grid.width + x]) return;
    seen[level]![y * grid.width + x] = 1;
    queue.push({ level, square });
  };
  const arrive = ({ level, square }: LinkEnd) => square && reach(level, square);

  // The open ways, each in the directions it goes, by the square it leaves from; from outside, a way in.
  const onward = new Map<string, LinkEnd[]>();
  const at = (level: number, [x, y]: Square) => `${level}:${x},${y}`;
  for (const link of dungeon.links) {
    if (link.hidden) continue;
    for (const [from, to] of link.oneWay ? [[link.from, link.to]] : [[link.from, link.to], [link.to, link.from]]) {
      if (!to) continue;
      if (!from) arrive(to);
      else if (from.square) onward.set(at(from.level, from.square), [...(onward.get(at(from.level, from.square)) ?? []), to]);
    }
  }
  const walk = () => {
    for (let next = queue.pop(); next; next = queue.pop()) {
      const { level, square } = next;
      for (let dy = -1; dy <= 1; dy += 1)
        for (let dx = -1; dx <= 1; dx += 1) {
          const to: Square = [square[0] + dx, square[1] + dy];
          if (canStep(grids[level]!, square, to)) reach(level, to);
        }
      onward.get(at(level, square))?.forEach(arrive);
    }
  };
  const levelOfMove = (m: GridMoveRow) => dungeon.levels.findIndex((l) => l.grid?.id === m.grid_id);
  const walkFromFirst = (on: (level: number) => boolean) => {
    const first = moves.find((m) => !m.undone && on(levelOfMove(m)));
    if (first) reach(levelOfMove(first), first.at);
    walk();
  };
  walk();
  if (!seen.some((s) => s.includes(1))) walkFromFirst((level) => level >= 0);
  if (!seen[index]!.includes(1)) walkFromFirst((level) => level === index);
  const width = grids[index]?.width ?? 1;
  return [...seen[index]!].flatMap((s, i): Square[] => (s ? [[i % width, Math.floor(i / width)]] : []));
}
