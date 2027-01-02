// An adventure's routes (07 Adventure packs §3): the links between its places, the GM's (library kind `route`).
// December step 4, piece a (docs/plans/dec-4-point-travel.md; ruled pt-f1, 2026-11-11): a route's `travel` is one
// amount, as before, or a list of ways of moving, each with its own time. Pure: reads an entry's data, never guesses.

import { readDoorPoint, readSquare } from '../expedition/levelMap.ts';
import type { SquarePoint } from '../expedition/vttReader.ts';
import { REMIND_UNITS } from './hooks.ts';

/** One way of moving along a route: `by` a short id, `name` its words (both on the link), and its time. */
export interface RouteWay {
  /** The way's short id ("row", "swim"); empty for a route that gives one amount. */
  by: string;
  /** Its words ("Rowing"); empty for a route that gives one amount. */
  name: string;
  /** A whole number of `unit`s, 0 or more. */
  value: number;
  /** One of ROUTE_UNITS ("turn", "hour", "day"…). */
  unit: string;
  /**
   * The icon the pack names for this way (pf-25), as written, trimmed: a name meant to be in the app's set. Absent
   * when the pack names none. No screen draws it now: Travel's rows have footprints or a door. The GM's read only: what a
   * player's device is sent (`campaign_ways_on`) has by, name, value, unit and mode, and no icon.
   */
  icon?: string;
  /**
   * Who can use this way, as the pack's one word ("wings"; F6, G-230): the GM's call, kept as written, trimmed. Absent
   * when the pack names none. The GM's read only: a player's device is sent by, name, value, unit and mode, and no word.
   */
  requires?: string;
  /**
   * The exploration mode this way's time is for (PF3 of spec pack-format-for-the-scene, G-308): one of WAY_MODES, as
   * written. Absent when the pack names none, or another word (pack:check names it). Read by `travelFor`. Players' ways on
   * carry it too (#1661).
   */
  mode?: WayMode;
}

/** The exploration modes a way's time may be for (PF3, G-308): the three the spec names (pack-format-for-the-scene, PF3). */
export const WAY_MODES = ['dungeon', 'wilderness', 'waterborne'] as const;
export type WayMode = (typeof WAY_MODES)[number];

/** A way's mode as its own field, or no field: only one of the three, written exactly so (private.route_ways too). */
export const wayModeOf = (raw: unknown): { mode?: WayMode } => {
  const mode = WAY_MODES.find((known) => known === raw);
  return mode ? { mode } : {};
};

/** A route as the app reads it. */
export interface Route {
  id: string;
  from: string;
  to: string;
  /** The GM's throughout (pt-f3). */
  hidden: boolean;
  /** Listed only from `from` (pt-f3). */
  oneWay: boolean;
  /** The ways of moving along it, in the pack's order; empty when the route gives no time. */
  ways: RouteWay[];
  /**
   * The id of the place that must be visited before the route is offered (F5, G-229). Absent when the pack gives none
   * (always open): a route without it reads exactly as before #311.
   */
  opensAfter?: string;
  /**
   * The Pack Creator drew this link where the book draws none (lb-21; spec adventure-format, B2, #373): present, and
   * true, only when the pack writes `added: true`. The GM's alone: the players' ways on (`campaign_ways_on`) send no
   * route field beyond its ways. Nothing in the app reads it yet ("Added, not in the book" waits for its page).
   */
  added?: true;
  /**
   * A lock (07 `locked`, G-173, EB1; Francis kept the name at sitting B, 8 Dec 2026): the item that opens it (its bare
   * id, null when the pack names none) and the pack's note ('' when none). Absent: not locked. A locked route's
   * obstacle is always one the GM decides (`obstacleOf`). The GM's alone: the players' ways on send no route field beyond
   * its ways.
   */
  locked?: RouteLock;
  /**
   * A door the book calls stuck (07 `stuck`, G-314; pts-18, #1791): present, and true, only when a door's or a secret
   * way's route writes `stuck: true`. A door with neither this nor `locked` is open (`doorIs`). The GM's alone.
   */
  stuck?: true;
  /**
   * A way that waits for the GM to open it (07 `onlyAfter`, G-177, EB1): the pack's words for what opens it ('' when
   * none). Absent: as built (`hidden`, `opensAfter`). Closed until opened (`routeOpen`); the opening is EB8's.
   */
  onlyAfter?: { note: string };
  /**
   * A secret door's place on its level's map (07 `door`, DM2): the door's middle in squares from the grid's top-left,
   * on the level of the route's `from`; `doorOfRoute` finds the file's door there. Absent when the pack writes none.
   */
  door?: SquarePoint;
  /** A way between levels (07 `fromSquare`, `toSquare`, DM2): its whole square on the `from` level's map. */
  fromSquare?: SquarePoint;
  /** Its whole square on the `to` level's map. */
  toSquare?: SquarePoint;
  /**
   * The lines of the book's text that describe the way (07 `rows`, BT7, #2437): the id of a block of the `from` place's
   * text, and of the `to` place's. A line's eye shows a hidden way with it (`waysOfLine`). Absent when the pack writes
   * neither. The GM's alone.
   */
  rows?: { from?: string; to?: string };
}

/** A route's lock as the app reads it (07 `locked`, G-173's shape `{ keyItemId?, note? }`). */
export interface RouteLock {
  keyItemId: string | null;
  note: string;
}

/** The time units a route's `travel` may use: the clock's units, as reminders use them (07 Adventure packs §3). */
export const ROUTE_UNITS: readonly string[] = REMIND_UNITS;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const words = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** One amount `{ value, unit }`, or null when it isn't one (a whole number of one of ROUTE_UNITS). */
function amount(raw: unknown): { value: number; unit: string } | null {
  if (!isRecord(raw)) return null;
  const unit = words(raw.unit);
  return Number.isInteger(raw.value) && (raw.value as number) >= 0 && ROUTE_UNITS.includes(unit) ? { value: raw.value as number, unit } : null;
}

/**
 * A route's ways of moving: one amount gives one way with no id or name; a list gives each way that has a `by` and a
 * whole-number time (a way named twice keeps its first). Anything else gives none (pack:check says why). A way in a
 * list keeps the `icon` it names (pf-25); an `icon` that isn't words is left out, never guessed.
 */
export function routeWays(travel: unknown): RouteWay[] {
  if (Array.isArray(travel)) {
    const seen = new Set<string>();
    return travel.flatMap((raw) => {
      const time = amount(raw);
      const by = isRecord(raw) ? words(raw.by) : '';
      if (!time || !by || seen.has(by)) return [];
      seen.add(by);
      const icon = words((raw as Record<string, unknown>).icon);
      const requires = words((raw as Record<string, unknown>).requires);
      return [{ by, name: words((raw as Record<string, unknown>).name) || by, ...time, ...(icon ? { icon } : {}), ...(requires ? { requires } : {}), ...wayModeOf((raw as Record<string, unknown>).mode) }];
    });
  }
  const time = amount(travel);
  return time ? [{ by: '', name: '', ...time }] : [];
}

/**
 * A route's time in one exploration mode (PF3, G-308): the way for that mode; else the first way with no mode; else
 * nothing ("no time for this mode"). A route with one amount reads as one way with no mode, so its amount answers every
 * mode. Ways keep the pack's order, so of two ways for one mode the first answers (pack:check names the second).
 */
export function travelFor(route: Pick<Route, 'ways'>, mode: WayMode): RouteWay | null {
  return route.ways.find((way) => way.mode === mode) ?? route.ways.find((way) => way.mode === undefined) ?? null;
}

/** A way's `type` as the pack means it: without blanks, in small letters (#1955); '' for none. */
export const wayType = (data: Record<string, unknown>): string => (typeof data.type === 'string' ? data.type.trim().toLowerCase() : '');

/** A route entry's data as the app reads it; null without an id, a `from` or a `to`. */
export function readRoute(id: string, data: Record<string, unknown>): Route | null {
  const from = words(data.from);
  const to = words(data.to);
  if (!id || !from || !to) return null;
  const opensAfter = words(data.opensAfter);
  const locked = isRecord(data.locked) ? { keyItemId: words(data.locked.keyItemId) || null, note: words(data.locked.note) } : null;
  const onlyAfter = isRecord(data.onlyAfter) ? { note: words(data.onlyAfter.note) } : null;
  const door = readDoorPoint(data.door);
  const fromSquare = readSquare(data.fromSquare);
  const toSquare = readSquare(data.toSquare);
  const [rowFrom, rowTo] = isRecord(data.rows) ? [words(data.rows.from), words(data.rows.to)] : ['', ''];
  return {
    id,
    from,
    to,
    hidden: data.hidden === true,
    oneWay: data.oneWay === true,
    ways: routeWays(data.travel),
    ...(opensAfter ? { opensAfter } : {}),
    ...(data.added === true ? { added: true as const } : {}),
    ...(locked ? { locked } : {}),
    ...(data.stuck === true && ['door', 'secret'].includes(wayType(data)) ? { stuck: true as const } : {}),
    ...(onlyAfter ? { onlyAfter } : {}),
    ...(door ? { door } : {}),
    ...(fromSquare ? { fromSquare } : {}),
    ...(toSquare ? { toSquare } : {}),
    ...(rowFrom || rowTo ? { rows: { ...(rowFrom ? { from: rowFrom } : {}), ...(rowTo ? { to: rowTo } : {}) } } : {}),
  };
}

/**
 * Whether a route is offered yet (F5, G-229): a route with `opensAfter` is closed until the place it names (its pack
 * id) is among `visited`, the pack ids of the places the campaign's party has been at; a route with `onlyAfter` (EB1,
 * G-177) is closed until the GM opens it, its id among `opened` (EB8 records it; until then, none is); any other route
 * is open.
 */
export function routeOpen(route: Pick<Route, 'id' | 'opensAfter' | 'onlyAfter'>, visited: ReadonlySet<string>, opened: ReadonlySet<string> = NONE_OPENED): boolean {
  if (route.onlyAfter && !opened.has(route.id)) return false;
  return !route.opensAfter || visited.has(route.opensAfter);
}

const NONE_OPENED: ReadonlySet<string> = new Set();

/**
 * A link's obstacle (pf-12: `barrier: { name?, extraTurns, needsApproval, through?, note }`, `name` added by pf-12f;
 * "Obstacle" on screen, mc-41):
 * the extra turns crossing it takes, whether the GM decides if the party gets through, the place a crossing passes
 * (whose own chances then apply) and the book's note. The GM's alone (mc-28a, dp-5): its note, its need for the GM's
 * approval, its extra time and the place it passes are never a player's.
 */
export interface Barrier {
  /** Its own name (pf-12f), as the pack writes it; null when it gives none (`obstacleNameOf` then falls back). */
  name: string | null;
  /** Whole turns more for the crossing, 0 or more. */
  extraTurns: number;
  /** The GM decides whether the party gets through ("Do they get through?"). */
  needsApproval: boolean;
  /** The id of the place a crossing passes; null when the pack names none. */
  through: string | null;
  /** The book's note, the GM's to read; empty when the pack gives none. */
  note: string;
}

/**
 * A route's `barrier` as `viewer` may have it. The GM gets it whole (null when there is none, when it isn't an object,
 * or when its extra time isn't a whole number from 0; a missing extra time is 0). A player gets nothing of it,
 * whatever the pack says, its name included: the name is the one thing a player may ever learn of an obstacle, and
 * only after the GM's No (dp-5), as a record of play (piece 4b), never from the pack's barrier. Routes are the GM's kind besides (pt-f3), so a player's device never holds one.
 */
export function readBarrier(raw: unknown, viewer: 'gm' | 'player'): Barrier | null {
  if (viewer !== 'gm' || !isRecord(raw)) return null;
  const extra = raw.extraTurns ?? 0;
  if (!Number.isInteger(extra) || (extra as number) < 0) return null;
  const through = words(raw.through);
  const name = words(raw.name);
  return { name: name || null, extraTurns: extra as number, needsApproval: raw.needsApproval === true, through: through || null, note: words(raw.note) };
}

/**
 * A route's obstacle as the GM's readers take it (EB1): a locked route's barrier is always one the GM decides ("Do they
 * get through?"), whatever its `needsApproval` says. A lock with no barrier stays no barrier here: its own block on Move
 * on (the lock line, its key and carrier, the question) is EB8's. Any other route's barrier is as read.
 */
export function obstacleOf(route: Pick<Route, 'locked'>, barrier: Barrier | null): Barrier | null {
  return route.locked && barrier ? { ...barrier, needsApproval: true } : barrier;
}
