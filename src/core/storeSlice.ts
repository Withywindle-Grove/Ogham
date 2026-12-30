// One screen's slice in the campaign store (src/core/campaignStore.ts): its content, its read and its waits. Kept in a
// file of its own so the store stays within cs-10's 400 lines (review of PR 1381, finding 2 added `watchShown`).
import type { AskAgain } from './storeAskAgain.ts';
import type { FirstReads, SmallReads } from './storeFirst.ts';
import type { Predictions, ReadWaits } from './storeHeld.ts';
import type { Db } from './supabase.ts';

/** A read's answer: the value, its tick and what the device copy keeps when not the value; 'refused'; null (none). */
export type StoreAnswer<T> = { value: T; tick: number; kept?: unknown } | 'refused' | null;

/** A screen's read function, under the reader's own rights; `fromKept` makes its value again from a copy's `kept`. */
export type StoreReader<T> = ((db: Db, campaignId: string) => Promise<StoreAnswer<T>>) & { fromKept?: (kept: unknown, campaignId: string) => T | null; first?: SmallReads<T> };

/** What a screen shows of its slice. The same object until the slice changes (useSyncExternalStore's snapshot). */
export interface ScreenState<T> {
  /** 'unread' before the first answer (and after a clear); 'read' while it holds content; 'refused' once emptied. */
  status: 'unread' | 'read' | 'refused';
  value: T | null;
  /** The newest read got no answer: `value`, if any, is the last one read. */
  failed: boolean;
}

/** A slice with nothing read. */
export const UNREAD: ScreenState<never> = Object.freeze({ status: 'unread', value: null, failed: false });

export interface Slice {
  screen: string;
  reader: StoreReader<unknown>;
  state: ScreenState<unknown>;
  listeners: Set<() => void>;
  /** The tick the last answer was read at (-1: none). */
  tick: number;
  reading: boolean;
  /** The read out was sent at a wake, then (ms since the epoch): another wake signal of the same return adds nothing. Null: not at one. */
  wakeRead: number | null;
  /** One more read is wanted after this one, up to this tick (Infinity: unknown); null: none. */
  again: number | null;
  /** That one more read was asked for by a person or a wake: sent at once even after no answer. A change alone waits (#2317). */
  againAtOnce: boolean;
  /** Asks again by itself after no answer. */
  askAgain: AskAgain;
  /** The small reads that a change brings first, where its reader has them (#2318). */
  first: FirstReads;
  /** Ticks went unheard (nothing listened): read again when it is next shown; until a read then answers, from before. */
  stale: boolean;
  /** A read with last content on screen has been out for CATCHING_UP_AFTER (pst-3). */
  catchingUp: boolean;
  /** The second counting towards `catchingUp`, from the read's start; null: none counting. */
  slowTimer: ReturnType<typeof setTimeout> | null;
  /** When the newest read got no answer (ms since the epoch; 0: none), each one a new time. */
  noAnswerAt: number;
  /** When the read of the newest whole answer was sent (ms since the epoch; 0: none). A small answer over it leaves it (#2687). */
  readAt: number;
  /** The taps' predictions (P7a), and what the screen shows: `state` with them made (the same object until either changes). */
  held: Predictions;
  shown: ScreenState<unknown>;
  /** The number of the newest read that answered (0: none), and the waits for a read sent after a mark (afterRead). */
  answeredSeq: number;
  /** Reads up to this number are dropped when they answer: a small read was refused after they were sent (#2318). */
  dropped: number;
  afters: ReadWaits;
  /** The content is the device copy's, not yet replaced by an answer (dc-1). */
  fromCopy: boolean;
}
