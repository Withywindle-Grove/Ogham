// The turns the pop-up "Turns of travel" suggests (#2387; mbm-4; docs/specs/big-test-repairs.md, BT8): the time from the
// party's place to a place read ahead, along the pack's open ways (`MoveOnRead.openWays`), for the group's way of
// exploring. The GM changes it freely. Pure: no reading here and no screen (src/app/useRelocate.tsx wires it).
import type { WayMode } from '../library/routes.ts';
import { toSeconds, type TimeUnits } from './clock.ts';
import { UNTIMED_WAY, type MoveOnRead, type OpenWay } from './moveOnWays.ts';
import { waysInMode } from './travelRows.ts';

/** The most turns one move takes (`public.move_between_places`). */
export const MOST_TURNS = 1000;

export interface TurnsBetween {
  turns: number;
  /** The place that the straight way's obstacle passes: its own check is the move's (`throughOf`). Null with none. */
  through: string | null;
}

/** A stretch's shortest time, an obstacle's extra turns in it; `timed` is false where the pack gives no time to read. */
function stretchOf({ route, barrier }: OpenWay, mode: WayMode, units: TimeUnits, turn: number): { seconds: number; timed: boolean } {
  const own = waysInMode(route, mode).flatMap((way) => (way === UNTIMED_WAY ? [] : (toSeconds({ value: way.value, unit: way.unit }, units) ?? [])));
  return { seconds: (own.length > 0 ? Math.min(...own) : 0) + (barrier?.extraTurns ?? 0) * turn, timed: own.length > 0 };
}

/**
 * The suggested turns to the place `to` (a pack id). A way straight there: its shortest time, or, where the pack gives it
 * none, the obstacle's extra turns alone. Else the shortest sum along the ways, a one-way link only forward, and never by
 * a way with no time, nor through a place `isOff` says the campaign has switched off. No way: 0. A part of a turn counts
 * as a whole one.
 */
export function turnsBetween(read: Pick<MoveOnRead, 'here' | 'openWays'>, to: string, mode: WayMode, units: TimeUnits, isOff: (entryId: string) => boolean = () => false): TurnsBetween {
  const turn = units.turn;
  const from = read.here.entryId;
  if (!turn || from === to) return { turns: 0, through: null };
  const inTurns = (seconds: number) => Math.min(MOST_TURNS, Math.ceil(seconds / turn));
  // Each open way as it can be taken: forward, and back unless it is one-way.
  const links = read.openWays.flatMap((way) => {
    const at = stretchOf(way, mode, units, turn);
    return [{ ...at, way, from: way.from, to: way.to }, ...(way.route.oneWay ? [] : [{ ...at, way, from: way.to, to: way.from }])];
  });

  const straight = links.filter((l) => l.from === from && l.to === to);
  const [best] = straight.sort((a, b) => Number(b.timed) - Number(a.timed) || a.seconds - b.seconds);
  if (best) return { turns: inTurns(best.seconds), through: best.way.barrier?.through ?? null };

  // The nearest place not settled yet, one at a time (Dijkstra).
  const reached = new Map([[from, 0]]);
  const settled = new Set<string>();
  for (;;) {
    const [next] = [...reached].filter(([id]) => !settled.has(id)).sort((a, b) => a[1] - b[1]);
    if (!next) return { turns: 0, through: null };
    const [at, spent] = next;
    if (at === to) return { turns: inTurns(spent), through: null };
    settled.add(at);
    for (const l of links) {
      if (l.from !== at || !l.timed || (l.to !== to && isOff(l.to))) continue;
      const sum = spent + l.seconds;
      if (sum < (reached.get(l.to) ?? Infinity)) reached.set(l.to, sum);
    }
  }
}
