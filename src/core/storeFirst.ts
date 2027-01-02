// The small reads that a change brings first (#2318, #2336; docs/specs/performance-store.md, The store). A change of the
// campaign makes every device read at the same moment, and the players' Scene is a large read. So a reader may have two
// small ones beside it (`SmallReads`), and a slice of src/core/campaignStore.ts then goes these steps on a tick:
//
//   1. The small read, at once. Its answer is laid over the last whole one, and the screen shows it.
//   2. Its two numbers say what the rest needs (the kinds are private.tick_campaign_row's, in the database):
//      - something but the clock and the place changed since the whole answer: the whole read, after a random wait;
//      - the place did: the read of what a move changes (`moved`), at once;
//      - neither: nothing more. The small answer over the whole one is then what a whole read gives.
//
// The whole read goes at once, with no small one, wherever somebody waits for it: the first read, a return to the app, Try
// again, the person's own row (a tick with no number), a change shown at once, and a write of this device just now.
// A small answer is no answer of a read: it ends no tap's prediction and is not kept on the device by itself.
import { wroteLately } from './ownWrites.ts';
import type { StoreAnswer } from './storeSlice.ts';
import type { Db } from './supabase.ts';

/** A small read's answer: the tick it was read at, the ticks of the last change of the two kinds, and what was sent. */
export interface SmallAnswer {
  tick: number;
  /** When the place last changed, and when anything but the clock and the place did; null: not told. */
  placeAt: number | null;
  restAt: number | null;
  sent: unknown;
}

/** The small reads beside a reader's whole one, all under the reader's own rights. */
export interface SmallReads<T> {
  /** What a change brings first. */
  now(db: Db, campaignId: string): Promise<SmallAnswer | 'refused' | null>;
  /** The parts of the whole answer that `now` leaves out and a move changes. */
  moved(db: Db, campaignId: string): Promise<SmallAnswer | 'refused' | null>;
  /**
   * The whole answer as sent (`whole`) with a newer small one over it, and with `moved`'s where there is one. Without
   * it, `placeChanged` says that the place changed since the whole answer: its parts must not show under the new place.
   * `lacks`: they are left out, so this is not what a whole read gives.
   */
  over(whole: unknown, now: unknown, moved: { sent: unknown } | null, placeChanged: boolean, campaignId: string): { value: T; kept: unknown; lacks: boolean };
  /**
   * `value` was read at the very tick of `shown`, the small answer on the screen: what both hold is the same, so `value`,
   * which nobody has yet, takes those pieces from `shown`. A screen that reads something beside a piece then reads it once.
   */
  keep(shown: T, value: T): void;
}

/** The random wait before the whole read (ms), so the devices do not all ask at once, and the longest from the first change. */
export const WHOLE_WAIT = { least: 500, most: 2000, fromFirstChange: 3000 } as const;

/** What the slice does for its small reads. */
export interface FirstReadsHost {
  /** A whole read is out. */
  wholeOut(): boolean;
  /** A tap's change is shown, or somebody waits for a read. */
  tapWaits(): boolean;
  readWhole(): void;
  /** A small read went out, or none is out any more (the second of pst-3). */
  out(out: boolean): void;
  refused(): void;
  show(value: unknown): void;
  /** The small answers and the whole one together are what a whole read gives at this tick; `sentAt`: when the small one was sent. */
  complete(answer: Exclude<StoreAnswer<unknown>, 'refused' | null>, sentAt: number): void;
}

export class FirstReads {
  /** The last whole answer as sent, and its tick; null: none to lay a small one over. */
  private whole: { tick: number; kept: unknown } | null = null;
  /** The newest small answer, newer than the whole one; and the newest of what a move changes, waiting for a small one. */
  private now: SmallAnswer | null = null;
  private moved: SmallAnswer | null = null;
  /** The small answer on the screen, and its tick (`keep`). */
  private shown: { tick: number; value: unknown } | null = null;
  /** The newest change that a small read was sent for: until an answer holds it, there is more to read. */
  private wanted = -1;
  private nowOut = false;
  /** When the read of `now` was sent (ms since the epoch). */
  private nowSentAt = 0;
  private nowAgain = false;
  private movedOut = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** When the first change came that no whole answer holds yet (ms since the epoch). */
  private changedAt: number | null = null;
  /** Raised by a stop: an answer to a small read sent before it is dropped. */
  private generation = 0;

  // Plain fields, not parameter properties: Node's type stripping runs this file for the pack checker.
  private readonly reads: SmallReads<unknown> | undefined;
  private readonly db: Db;
  private readonly campaignId: string;
  private readonly host: FirstReadsHost;
  constructor(reads: SmallReads<unknown> | undefined, db: Db, campaignId: string, host: FirstReadsHost) {
    [this.reads, this.db, this.campaignId, this.host] = [reads, db, campaignId, host];
  }

  /** Whether a change is known that the whole answer does not hold. */
  get ahead(): boolean {
    return this.now !== null || (this.whole !== null && this.wanted > this.whole.tick);
  }

  /** A change up to tick `upTo`: whether the small read takes it (else the whole read goes, as for any slice). */
  takes(upTo: number): boolean {
    if (!this.reads || !this.whole || !Number.isFinite(upTo) || this.host.tapWaits() || wroteLately()) return false;
    if (upTo <= Math.max(this.whole.tick, this.now?.tick ?? -1)) return true;
    this.changedAt ??= Date.now();
    this.wanted = Math.max(this.wanted, upTo);
    this.sendNow();
    return true;
  }

  /** Somebody asked for a read: its answer keeps no piece, so what the screen reads beside one is read again too. */
  asked(): void {
    this.shown = null;
  }

  /** A whole read was sent: the one that waited is not needed. */
  wholeSent(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.changedAt = null;
  }

  /** A whole answer: the value to show, which is its own but for a small answer that is newer. */
  over(answer: { value: unknown; tick: number; kept?: unknown }): unknown {
    if (!this.reads) return answer.value;
    this.whole = { tick: answer.tick, kept: answer.kept };
    if (this.now && this.now.tick <= answer.tick) this.now = null;
    if (this.moved && this.moved.tick <= answer.tick) this.moved = null;
    return this.now ? this.kept(this.laid(null).value, this.now.tick) : this.kept(answer.value, answer.tick);
  }

  /** Forgets every answer, and stops every read that is out or waits (sign-out, a refusal, a screen closed). */
  stop(): void {
    this.wholeSent();
    this.generation += 1;
    [this.whole, this.now, this.moved, this.shown, this.wanted] = [null, null, null, null, -1];
    [this.nowOut, this.nowAgain, this.movedOut] = [false, false, false];
  }

  /** What the newest small answer still needs; `failed`: a small read got no answer, so the whole one tells. */
  next(failed = false): void {
    if (!this.whole || this.host.wholeOut()) return;
    if (failed) return this.wholeLater();
    if (!this.now) {
      // A small read got no answer while the whole one was out, and that one is older than the change.
      if (this.ahead && !this.nowOut) this.wholeLater();
      return;
    }
    if (this.host.tapWaits()) return this.host.readWhole();
    const { now, whole, moved } = this;
    if (now.restAt === null || now.placeAt === null || now.restAt > whole.tick) return this.wholeLater();
    if (now.placeAt > Math.max(whole.tick, moved?.tick ?? -1)) return this.sendMoved();
    // What a move changes was read after another change of the place, or of the rest: the small read goes first again.
    if (moved && !(Math.max(moved.placeAt ?? Infinity, moved.restAt ?? Infinity) <= now.tick)) return this.sendNow();
    const { value, kept, lacks } = this.laid(moved);
    if (lacks) return this.sendMoved();
    this.kept(value, now.tick);
    this.whole = { tick: now.tick, kept };
    [this.now, this.moved, this.changedAt] = [null, null, null];
    this.host.complete({ value, tick: now.tick, kept }, this.nowSentAt);
  }

  /** The value as it is to show: with the pieces of the small answer on the screen, where that one is of the same tick. */
  private kept(value: unknown, tick: number): unknown {
    if (this.shown?.tick === tick && this.shown.value !== value) this.reads!.keep(this.shown.value, value);
    return value;
  }

  private laid(moved: SmallAnswer | null) {
    return this.reads!.over(this.whole!.kept, this.now!.sent, moved, (this.now!.placeAt ?? 0) > this.whole!.tick, this.campaignId);
  }

  private sendNow() {
    if (this.nowOut) {
      this.nowAgain = true;
      return;
    }
    this.nowOut = true;
    const sentAt = Date.now();
    this.send(this.reads!.now, (answer) => {
      this.nowOut = false;
      const again = this.nowAgain;
      this.nowAgain = false;
      // An older answer than one that is shown changes nothing.
      if (answer && answer.tick > Math.max(this.whole?.tick ?? Infinity, this.now?.tick ?? -1)) {
        [this.now, this.nowSentAt] = [answer, sentAt];
        this.shown = { tick: answer.tick, value: this.laid(null).value };
        this.host.show(this.shown.value);
      }
      if (again) this.sendNow();
    });
  }

  private sendMoved() {
    if (this.movedOut) return;
    this.movedOut = true;
    this.send(this.reads!.moved, (answer) => {
      this.movedOut = false;
      if (answer && answer.tick > (this.whole?.tick ?? Infinity)) this.moved = answer;
    });
  }

  /** Sends a small read; `answered` takes its answer (null: none), and what is needed next follows. */
  private send(read: SmallReads<unknown>['now'], answered: (answer: SmallAnswer | null) => void) {
    const generation = this.generation;
    this.host.out(true);
    void read(this.db, this.campaignId)
      .catch(() => null)
      .then((answer) => {
        if (generation !== this.generation) return;
        if (answer === 'refused') {
          this.host.out(false);
          this.host.refused();
          return;
        }
        answered(answer);
        this.next(answer === null);
        if (!this.nowOut && !this.movedOut && !this.host.wholeOut()) this.host.out(false);
      });
  }

  /** The whole read, after a random wait. One that waits already keeps its time. */
  private wholeLater() {
    if (this.timer !== undefined) return;
    const wait = WHOLE_WAIT.least + Math.random() * (WHOLE_WAIT.most - WHOLE_WAIT.least);
    const left = (this.changedAt ?? Date.now()) + WHOLE_WAIT.fromFirstChange - Date.now();
    this.timer = setTimeout(() => this.host.readWhole(), Math.max(0, Math.min(wait, left)));
  }
}
