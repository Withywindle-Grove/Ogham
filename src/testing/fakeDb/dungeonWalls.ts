// The stand-in's copy of how a hidden door is sent as plain wall (hard rule 5): the walls of a level in one form that does
// not say where a door was. Used by dungeonDoors.ts. The copy, checked by the function-lineage check:
// mirrors: private.walls_joined from 20261223200000_m11_1791_dungeon_doors.sql
import type { GridWall } from '../../modules/expedition/dungeonMaps.ts';
import { wallPieces } from '../../modules/expedition/levelFile.ts';

type Row = Record<string, unknown>;
type End = [number, number];
const compared = (a: readonly number[], b: readonly number[]) => a[0]! - b[0]! || a[1]! - b[1]!;
const rounded = (n: number, places: number) => Number(n.toFixed(places)) + 0;

/** private.walls_joined: touching pieces of one straight line on the same squares as one, in the order of their numbers. */
export function wallsJoined(walls: readonly Pick<GridWall, 'line' | 'squares'>[]): Row[] {
  const groups = new Map<string, { squares: End[]; parts: { lo: End; hi: End }[] }>();
  for (const { line, squares } of walls) {
    const [a, b] = [line[0]!, line[1]!].map(([x, y]): End => [rounded(x, 6), rounded(y, 6)]) as [End, End];
    if (compared(a, b) === 0) continue;
    const [lo, hi] = compared(a, b) < 0 ? [a, b] : [b, a];
    const [dx, dy] = [hi[0] - lo[0], hi[1] - lo[1]];
    const long = Math.hypot(dx, dy);
    const on = squares.map(([x, y]): End => [x, y]).sort(compared);
    const key = JSON.stringify([on, rounded(dx / long, 4), rounded(dy / long, 4), rounded((lo[0] * dy - lo[1] * dx) / long, 4)]);
    const group = groups.get(key) ?? { squares: on, parts: [] };
    group.parts.push({ lo, hi });
    groups.set(key, group);
  }
  return [...groups.values()]
    .flatMap(({ squares, parts }) => {
      const runs: { lo: End; hi: End }[] = [];
      for (const part of parts.sort((a, b) => compared(a.lo, b.lo) || compared(a.hi, b.hi))) {
        const last = runs[runs.length - 1];
        if (last && compared(part.lo, last.hi) <= 0) last.hi = compared(part.hi, last.hi) > 0 ? part.hi : last.hi;
        else runs.push({ ...part });
      }
      return runs.map((run) => ({ ...run, squares }));
    })
    .sort((a, b) => compared(a.lo, b.lo) || compared(a.hi, b.hi) || JSON.stringify(a.squares).localeCompare(JSON.stringify(b.squares)))
    .map(({ lo, hi, squares }) => ({ line: [lo, hi], squares }));
}

/** private.door_wall_pieces: a door as the walls beside it are kept. */
export function doorAsWalls(door: Row, level: Row): GridWall[] {
  const line = door.line as End[];
  const parts = line.slice(1).map(([x, y], i) => ({ from: { x: line[i]![0], y: line[i]![1] }, to: { x, y } }));
  return wallPieces(parts, Number(level.width), Number(level.height));
}
