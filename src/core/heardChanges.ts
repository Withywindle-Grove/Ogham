// What a device heard of the campaign's changes, and whether the lines of the log explain them all (#2328). A tick says
// that something changed and nothing more (pa-1). A line says what, but the reader hears only the lines they may read:
// what the GM hides or shows makes a tick with no line. So a change may wait only when every tick since the last answer
// is explained; one that is not is read at once, as before, and nothing hidden stays longer than it did.
//
// A tick and its lines belong together by the time their change was committed, which Realtime sends with each row and
// which is the same on every row of one change. So a line that comes late never explains a newer tick. Two changes
// committed at the same time need as many requests among their lines as they have ticks.
import type { LoggedChange } from './events.ts';
import type { Db } from './supabase.ts';

/** Whether this line's change may wait, given what the screen holds (its last answer). Pure. */
export type MayWait = (line: LoggedChange, held: unknown) => boolean;

type Hear = (line: LoggedChange) => void;
const hearers = new WeakMap<Db, Map<string, Set<Hear>>>();

/** A line of the campaign's log came over the live connection (core/events.ts, `watchLog`). */
export function lineHeard(db: Db, campaignId: string, line: LoggedChange): void {
  for (const hear of [...(hearers.get(db)?.get(campaignId) ?? [])]) hear(line);
}

/** Calls `hear` with each line heard of the campaign, on whichever channel. Gives back the function that stops it. */
export function onLineHeard(db: Db, campaignId: string, hear: Hear): () => void {
  const byCampaign = hearers.get(db) ?? new Map<string, Set<Hear>>();
  hearers.set(db, byCampaign);
  const set = byCampaign.get(campaignId) ?? new Set<Hear>();
  byCampaign.set(campaignId, set.add(hear));
  return () => void set.delete(hear);
}

/** How many ticks, and how many changes' lines, are remembered: more in one wait than this is read at once. */
const KEPT = 200;

function keep<K, V>(map: Map<K, V>, key: K, value: V): void {
  map.set(key, value);
  if (map.size > KEPT) map.delete(map.keys().next().value!);
}

export class HeardChanges {
  /** When each tick's change was committed, by its number. */
  private readonly ticks = new Map<number, string>();
  /** The lines heard, by when their change was committed. */
  private readonly lines = new Map<string, LoggedChange[]>();

  /** The campaign's tick moved to `tick`. */
  tick(tick: number, committedAt: string | undefined): void {
    if (Number.isFinite(tick) && committedAt) keep(this.ticks, tick, committedAt);
  }

  line(line: LoggedChange): void {
    if (line.committedAt) keep(this.lines, line.committedAt, [...(this.lines.get(line.committedAt) ?? []), line]);
  }

  /** Whether each tick after `after`, up to `upTo`, was heard and is explained by lines that may all wait. */
  explained(after: number, upTo: number, mayWait: (line: LoggedChange) => boolean): boolean {
    if (after < 0 || upTo - after > KEPT) return false;
    const times = new Set<string>();
    for (let tick = after + 1; tick <= upTo; tick += 1) {
      const at = this.ticks.get(tick);
      if (at === undefined) return false;
      times.add(at);
    }
    return [...times].every((at) => {
      const lines = this.lines.get(at) ?? [];
      const requests = new Set(lines.map((line) => line.requestId));
      const ticks = [...this.ticks.values()].filter((time) => time === at).length;
      return !requests.has(undefined) && requests.size === ticks && lines.every(mayWait);
    });
  }
}
