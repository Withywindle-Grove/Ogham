// What a slice of the campaign store holds for the taps shown at once (perf P7a, #730; docs/specs/performance-store.md,
// Taps shown at once): the taps' predictions, made over each new answer so a read's answer never overwrites one, and the
// waits for a read sent after a mark. src/core/campaignStore.ts keeps one of each per slice; src/core/commandQueue.ts
// drives them.
import type { ScreenState, StoreAnswer } from './campaignStore.ts';

/** A change shown before the database agrees: the slice's value with the change made. Pure. */
export type StorePrediction = (value: unknown) => unknown;

/** A prediction on a slice, as its tap's command answers. */
export interface HeldPrediction {
  /** Agreed: kept until the answer of a read sent from now on, which holds the change. */
  keep(): void;
  /** Refused or no answer: the value goes back now. */
  drop(): void;
}

/** A read's answer: its number among the store's reads (in the order sent), and what it said (null: no answer). */
export interface ReadAnswer {
  seq: number;
  answer: StoreAnswer<unknown>;
}

export const NOT_HELD: HeldPrediction = Object.freeze({ keep: () => undefined, drop: () => undefined });

/** A prediction made over a value; one that cannot be made on it (a shape it does not know) leaves the value as it is. */
function made(apply: StorePrediction, value: unknown): unknown {
  try {
    return apply(value);
  } catch {
    return value;
  }
}

interface Held {
  apply: StorePrediction;
  /** null: waiting for its command's answer; else the reads sent by its answer (a later read's answer ends it). */
  keptUntil: number | null;
}

/** The taps' predictions on one slice, in the order tapped. */
export class Predictions {
  private held: Held[] = [];

  /** Told when the predictions change, so what the slice shows may have (a plain field: Node's type stripping runs this). */
  private readonly changed: () => void;
  constructor(changed: () => void) {
    this.changed = changed;
  }

  /** Whether a tap's change is shown and not yet read. */
  get any(): boolean {
    return this.held.length > 0;
  }

  /** A tap's prediction; `readsSent` gives the store's count of reads sent, read when it is kept. */
  add(apply: StorePrediction, readsSent: () => number): HeldPrediction {
    const held: Held = { apply, keptUntil: null };
    this.held.push(held);
    this.changed();
    return {
      keep: () => {
        if (this.held.includes(held) && held.keptUntil === null) held.keptUntil = readsSent();
      },
      drop: () => {
        if (!this.held.includes(held)) return;
        this.held = this.held.filter((h) => h !== held);
        this.changed();
      },
    };
  }

  /** Read number `seq` answered with a value: each kept prediction it holds (kept before it was sent) ends. */
  answered(seq: number) {
    this.held = this.held.filter((held) => held.keptUntil === null || held.keptUntil >= seq);
  }

  clear() {
    this.held = [];
  }

  /** `state` with the predictions made, in order; a slice not read shows none (a new object only when there are some). */
  over(state: ScreenState<unknown>): ScreenState<unknown> {
    if (state.status !== 'read' || this.held.length === 0) return state;
    return { ...state, value: this.held.reduce((value, held) => made(held.apply, value), state.value) };
  }
}

/** The waits on one slice for the answer of the first read sent after a mark. */
export class ReadWaits {
  private waits: { after: number; done: (read: ReadAnswer | null) => void }[] = [];
  /** The number of the slice's newest read sent (0: none). */
  lastSent = 0;

  /** Whether somebody waits for a read. */
  get any(): boolean {
    return this.waits.length > 0;
  }

  /** Read number `seq` of the slice was sent. */
  sent(seq: number) {
    this.lastSent = seq;
  }

  /** Resolves with the answer of the first read numbered above `after`; null if cleared or `signal` aborts first. */
  add(after: number, signal?: AbortSignal): Promise<ReadAnswer | null> {
    if (signal?.aborted) return Promise.resolve(null);
    return new Promise((resolve) => {
      const wait = {
        after,
        done: (read: ReadAnswer | null) => {
          signal?.removeEventListener('abort', stop);
          resolve(read);
        },
      };
      const stop = () => {
        this.waits = this.waits.filter((w) => w !== wait);
        wait.done(null);
      };
      signal?.addEventListener('abort', stop);
      this.waits.push(wait);
    });
  }

  /** Read number `seq` answered: each wait for a read sent after a mark below it ends with this answer. */
  answered(seq: number, answer: StoreAnswer<unknown>) {
    const due = this.waits.filter((wait) => wait.after < seq);
    this.waits = this.waits.filter((wait) => wait.after >= seq);
    for (const wait of due) wait.done({ seq, answer });
  }

  /** The store was cleared: every wait ends with null. */
  clear() {
    const waits = this.waits;
    this.waits = [];
    for (const wait of waits) wait.done(null);
  }
}
