// What a way on says and does, from the GM's read (`loadMoveOn`, moveOnWays.ts; piece 5b-0 of
// docs/plans/dec-7-5-place-page-and-map.md): the way a tap names, its check, its change of method and the words of its
// step. The GM's rows are travelRows.ts's; `areaSections` is the players' (playersWays.ts). No reading here and no screen.

import type { Barrier, RouteWay } from '../library/routes.ts';
import { crossingOf, type ChainPlace } from './areas.ts';
import type { Check, Mode } from './modes.ts';
import { obstacleExtraWords, obstacleNameOf, takesWords, thenWords, throughCheckOf, type MoveCheck } from './moveOn.ts';
import { UNTIMED_WAY, wayKeyOf, type MoveOnRead, type WayFromHere } from './moveOnWays.ts';
import { WAY_WORDS } from './wayStates.ts';
import { placeCheckOf } from './placeRules.ts';
import { keyedName } from './placeTree.ts';

/** One heading's rows (WT1): its key, the heading (null where the list has one section only), its rows in order. */
export interface AreaSection<T> {
  key: string | null;
  heading: string | null;
  rows: T[];
}

/**
 * Rows grouped under their Areas (WT1, ⚑ 8: "where two Areas mix, each Area's name stands over its rows"), their order
 * within each kept: rows of no Area first, then `first` (the Area the party stands in), the others in the order their
 * first row comes, `last` ("Elsewhere") last. One section only: it has no heading (WT1 C). Rows of no Area have none.
 */
export function areaSections<T>(rows: readonly T[], keyOf: (row: T) => string | null, order: { first?: string | null; last?: string } = {}): AreaSection<T>[] {
  const groups = new Map<string | null, T[]>();
  for (const row of rows) {
    const key = keyOf(row);
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  const rank = (key: string | null) => (key === null ? 0 : key === order.first ? 1 : key === order.last ? 3 : 2);
  const sections = [...groups.entries()].sort(([a], [b]) => rank(a) - rank(b));
  return sections.map(([key, rows]) => ({ key, heading: sections.length > 1 ? key : null, rows }));
}

/**
 * A way's word on its button: the way's name as the pack writes it (4a, departure 4); a link that gives one amount and
 * names no way says Move, the sheet's own word for going.
 */
export const wayWordOf = (way: Pick<RouteWay, 'name'>): string => way.name || 'Move';

/** The name of the place a crossing passes, from the read; null without one. */
export const throughNameOf = (read: MoveOnRead, through: string | null): string | null => (through ? (read.throughs.get(through)?.[0]?.name ?? null) : null);

/** A shut lock's name (EB1: "the block reads 'Locked:' with the barrier's name"): its obstacle's, else none. */
export const lockNameOf = (read: MoveOnRead, barrier: Barrier | null): string | null => (barrier ? obstacleNameOf(barrier, throughNameOf(read, barrier.through)) : null);

/** The far end's name, from the read (the id when the pack has no such place). */
const farNameOf = (read: MoveOnRead, id: string): string => read.farEnds.get(id)?.name ?? id;

/** The link and the way a button names; null when the read has no such way. */
export function wayOf(read: MoveOnRead, destinationId: string, key: string): { link: WayFromHere; way: RouteWay } | null {
  for (const link of read.ways) {
    if (link.farEnd !== destinationId) continue;
    const way = link.route.ways.find((w) => wayKeyOf(link.route.id, w) === key);
    if (way) return { link, way };
    // A route with no time for the group's way of exploring (SB10).
    if (key === wayKeyOf(link.route.id, UNTIMED_WAY)) return { link, way: UNTIMED_WAY };
  }
  return null;
}

/**
 * The check of the place a crossing passes, when that place has its own (`throughCheckOf`): its words for the Then
 * line and the check itself for the move's encounter check; null otherwise.
 */
export function throughOf(read: MoveOnRead, through: string | null): { words: { placeName: string; chance: Check['chance'] }; check: Check } | null {
  const chain = through ? read.throughs.get(through) : undefined;
  if (!through || !chain) return null;
  const words = throughCheckOf(chain, read.here.packId, through, read.switches);
  const found = placeCheckOf(chain, read.switches);
  return words && found ? { words, check: found.check } : null;
}

/**
 * Whether the place a move goes into has its "none" in force (G-27, dg-4: "Move on's 'Then' line into such a place has no
 * check line"): read from the far end's own chain, so a place inside a "none" place is quiet too, and the GM's switch
 * puts the check back. The place the party leaves doesn't decide it.
 */
export function intoNoneOf(read: Pick<MoveOnRead, 'farChains' | 'switches'>, destinationId: string): boolean {
  const found = placeCheckOf(read.farChains.get(destinationId) ?? [], read.switches);
  return found?.inForce === true && found.none;
}

/**
 * The expedition's method now and the methods it may change to (EB7), as the time strip shares them with Move on
 * (sceneMove.tsx): `current` the expedition's mode id, `modes` the campaign's (`readExploration`), `methods` the
 * methods offered with their names (`methodsOf`).
 */
export interface MethodNow {
  current: string;
  modes: readonly Mode[];
  methods: readonly Pick<Mode, 'id' | 'name'>[];
}

/** A crossing's change, as the step and the move need it: the method's id and name, and the Area that plays it. */
export interface MethodChange {
  id: string;
  name: string;
  area: string;
}

/**
 * The method a move to `destinationId` changes to (EB7, elb-2 C; `crossingOf`): only when the far end sits in another
 * Area, with a `mode`, played by a method other than the expedition's, and that method is one the campaign offers.
 * Null otherwise, and without the strip's method (`method` null).
 */
export function methodChangeOf(read: { hereChain: readonly ChainPlace[]; farChains: ReadonlyMap<string, readonly ChainPlace[]> }, destinationId: string, method: MethodNow | null): MethodChange | null {
  if (!method) return null;
  const crossing = crossingOf(read.hereChain, read.farChains.get(destinationId) ?? [], method.modes, method.current);
  const offered = crossing ? method.methods.find((m) => m.id === crossing.method) : undefined;
  return crossing && offered ? { id: offered.id, name: offered.name, area: crossing.area } : null;
}

/**
 * What one way's step says (MoveOnParts' `WayMove`), as frames 12 and 13 have it, redrawn by page 24's WY1a (B9): the
 * title is the way's word and where to, "Row to 1. The Jetty" (the title says where, so there is no Where line). A
 * crossing adds its line under "Then" (EB7; 69-18 A): "Changes to Wilderness, as The Shingle Beach is played."
 */
export function wayMoveOf(read: MoveOnRead, destinationId: string, key: string, check: MoveCheck | null, method: MethodNow | null = null) {
  const found = wayOf(read, destinationId, key);
  const to = keyedName(read.farEnds.get(destinationId)?.number, farNameOf(read, destinationId));
  if (!found) return { title: `To ${to}`, takes: '', then: null, changes: null, obstacle: null, opens: null };
  const { link, way } = found;
  const barrier = link.barrier;
  const throughName = throughNameOf(read, barrier?.through ?? null);
  const through = throughOf(read, barrier?.through ?? null)?.words ?? null;
  // Into a "none" place the move asks for no check (dg-4), unless the way passes a place with its own (the move rolls that).
  const quiet = intoNoneOf(read, destinationId) && !through;
  return {
    title: `${wayWordOf(way)} to ${to}`,
    takes: takesWords(way, barrier),
    then: thenWords(quiet ? null : check, through),
    changes: changesWords(methodChangeOf(read, destinationId, method)),
    obstacle: link.locked ? lockedObstacleOf(read, link.route.locked ?? null, barrier, throughName) : barrier ? { name: obstacleNameOf(barrier, throughName), extra: obstacleExtraWords(barrier), note: barrier.note, needsApproval: barrier.needsApproval } : null,
    // A shut lock's Yes leaves it open for the campaign, in the move's own request (EB8, elb-6 A).
    opens: link.locked ? { route: link.route.id, label: barrier ? obstacleNameOf(barrier, throughName) : null } : null,
  };
}

/**
 * A shut lock's block on the step (EB8; 69-10, 69-11 B, C, F): "Locked: <the obstacle's name>", the key the pack names
 * ("Opens with the Iron key.") and who carries it ("Wren carries it.", "No one in the party carries it."), then the lock's
 * note and the obstacle's. A lock that names no key (or a key no pack has) shows the lock and the notes only. Always the
 * GM's question, "Do they get through?" (`obstacleOf`).
 */
function lockedObstacleOf(read: MoveOnRead, lock: { keyItemId: string | null; note: string } | null, barrier: Barrier | null, throughName: string | null) {
  const key = lock?.keyItemId ? read.keys.get(lock.keyItemId) : undefined;
  return {
    name: barrier ? obstacleNameOf(barrier, throughName) : null,
    extra: barrier ? obstacleExtraWords(barrier) : '',
    note: barrier?.note ?? '',
    needsApproval: true,
    lock: { key: key?.name ?? null, carriers: key?.name ? WAY_WORDS.carriers(key.carriers) : null, note: lock?.note ?? '' },
  };
}

/**
 * The step's "Changes" line (EB7; 69-18 A): "to Wilderness, as The Shingle Beach is played."; null with no change. The
 * method's and the Area's names are the packs'; the toast's and the log's words are core's (`METHOD_WORDS`).
 */
export function changesWords(change: MethodChange | null): string | null {
  return change ? `to ${change.name}, as ${change.area} is played.` : null;
}
