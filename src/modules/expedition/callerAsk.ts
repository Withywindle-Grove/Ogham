// The GM's side of the caller's ask (sl-1; docs/specs/scene-loop.md SC1, #911; page 81, frame 81-3 C): which of the
// GM's ways the ask names, and the card's words. Pure: the reads are `loadMoveOn` (moveOnWays.ts) and the requests'.
import type { MoveOnPrompt } from '../requests/moveOnAsk.ts';
import { UNTIMED_WAY, wayKeyOf, type MoveOnRead } from './moveOnWays.ts';
import { keyedName } from './placeTree.ts';

/** The GM's row and way button an ask names (`TravelRow`'s ids: the far end's pack id, and the way's key). */
export interface AskedWay {
  destinationId: string;
  key: string;
}

/** The row of the route an ask names: the first half of its prompt's `way`. */
export const askedRowOf = (prompt: Pick<MoveOnPrompt, 'way'>): string => prompt.way.split('|')[0]!;

/**
 * The GM's way an ask names: its prompt's `way` is "<route row id>|<by>", the key of the players' read
 * of the ways, turned into the GM's key ("<route pack id>|<by>") through the read's `routeRows`. Null
 * when no open way from here matches (the pack changed, or the party is somewhere else now). A way the pack gives no
 * time is asked for with no `by`, also one timed for another way of exploring only (#2288): its key is Travel's row's.
 */
export function askedWayOf(read: Pick<MoveOnRead, 'ways' | 'routeRows'>, prompt: Pick<MoveOnPrompt, 'way' | 'by'>): AskedWay | null {
  const bar = prompt.way.indexOf('|');
  const by = bar < 0 ? prompt.by : prompt.way.slice(bar + 1);
  const routeId = read.routeRows.get(askedRowOf(prompt));
  if (!routeId) return null;
  for (const link of read.ways) {
    if (link.route.id !== routeId || link.closed) continue;
    const untimed = by === UNTIMED_WAY.by && link.route.ways.every((w) => w.mode !== undefined) ? UNTIMED_WAY : undefined;
    const way = link.route.ways.find((w) => w.by === by) ?? untimed;
    if (way) return { destinationId: link.farEnd, key: wayKeyOf(routeId, way) };
  }
  return null;
}

/** The place an ask names, as the GM's list names it ("4. The Miller's Loft"); the players' read of it when not found. */
export function askedPlaceOf(read: Pick<MoveOnRead, 'farEnds'> | null, asked: AskedWay | null, prompt: Pick<MoveOnPrompt, 'place'>): string {
  const far = read && asked ? read.farEnds.get(asked.destinationId) : undefined;
  return far ? keyedName(far.number, far.name) : prompt.place;
}

/** A name's first word ("Wenna" of "Wenna Rook"), as 81-3 names the caller; the name whole when it has one word. */
export const firstNameOf = (name: string): string => name.trim().split(/\s+/)[0] || name;

/** A way's word inside a sentence: "climbing" of "Climbing". */
const inLine = (word: string) => word.charAt(0).toLocaleLowerCase() + word.slice(1);

/** The words of the GM's card and toast for the caller's ask (81-3 C; SC1). */
export const CALLER_ASK_WORDS = {
  /** The card's title: "Wenna, the caller: move on". */
  title: (caller: string) => `${firstNameOf(caller)}, the caller: move on`,
  /** Its line: "To 4. The Miller's Loft, climbing, 2 turns."; a way with no word, its time alone. */
  line: (place: string, word: string, time: string) => `To ${[place, word ? inLine(word) : '', time].filter(Boolean).join(', ')}.`,
  /** The GM's toast when an ask comes, no Undo (SC1; critique finding 3). */
  toast: (caller: string) => `${firstNameOf(caller)} asks to move on`,
  /** Move on an ask whose way is no longer on from here. */
  gone: "That way isn't on from here any more.",
  notNow: 'Not now',
  move: 'Move',
};
