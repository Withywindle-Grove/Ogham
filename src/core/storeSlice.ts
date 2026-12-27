// One screen's slice in the campaign store (src/core/campaignStore.ts): its content, its read and its waits. Kept in a
// file of its own so the store stays within cs-10's 400 lines (review of PR 1381, finding 2 added `watchShown`).
import type { ScreenState, StoreReader } from './campaignStore.ts';
import type { AskAgain } from './storeAskAgain.ts';
import type { Predictions, ReadWaits } from './storeHeld.ts';

export interface Slice {
  screen: string;
  reader: StoreReader<unknown>;
  state: ScreenState<unknown>;
  listeners: Set<() => void>;
  /** The tick the last answer was read at (-1: none). */
  tick: number;
  reading: boolean;
  /** The read out was sent at a wake: another wake signal of the same return adds nothing. */
  wakeRead: boolean;
  /** One more read is wanted after this one, up to this tick (Infinity: unknown); null: none. */
  again: number | null;
  /** That one more read was asked for by a person or a wake: sent at once even after no answer. A change alone waits (#2317). */
  againAtOnce: boolean;
  /** Asks again by itself after no answer. */
  askAgain: AskAgain;
  /** Ticks went unheard (nothing listened): read again when it is next shown; until a read then answers, from before. */
  stale: boolean;
  /** A read with last content on screen has been out for CATCHING_UP_AFTER (pst-3). */
  catchingUp: boolean;
  /** The second counting towards `catchingUp`, from the read's start; null: none counting. */
  slowTimer: ReturnType<typeof setTimeout> | null;
  /** When the newest read got no answer (ms since the epoch; 0: none), each one a new time. */
  noAnswerAt: number;
  /** The taps' predictions (P7a), and what the screen shows: `state` with them made (the same object until either changes). */
  held: Predictions;
  shown: ScreenState<unknown>;
  /** The number of the newest read that answered (0: none), and the waits for a read sent after a mark (afterRead). */
  answeredSeq: number;
  afters: ReadWaits;
  /** The content is the device copy's, not yet replaced by an answer (dc-1). */
  fromCopy: boolean;
}
