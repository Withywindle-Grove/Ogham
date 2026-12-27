// The campaign store (perf P2, #725; docs/specs/performance-store.md, The store; rulings pa-1 to pa-3 and pa-9 of
// docs/design/rulings/performance-architecture-2026-12-06.md): one store per open campaign and person, in memory only.
//
// A screen part reads its screen's slice here, not the database. A slice is filled by one read function (for the
// players' Scene, public.scene_for_players) and read again when the database ticks: a row of public.campaign_ticks,
// which carries no values, changes whenever anything of the campaign changes (the campaign's row), or whenever the
// person's own membership or role in it does (their own row). So a device learns that something changed, and nothing
// more (pa-1), and asks again under its own rights.
//
//   - Ticks settle for a moment (TICK_SETTLE) before they read, so a command of several requests, a tick each, reads
//     once (the spec's "the settle"). One read at a time per screen: ticks during a read make one more read, not one per
//     tick; a tick the last answer already covers (its number is the answer's or lower) makes none.
//   - A refused read (no right) empties the screen; no answer (an error, a cut connection) keeps the last content and
//     marks it failed. A read with no answer is sent again by itself after a wait, three times at most; a change heard
//     while it was out waits with it (#2317; storeAskAgain.ts). A read asked for by a tap, Try again or a wake is sent at once.
//   - A change that the heard lines prove to be another character's alone waits 20 to 40 s for a screen that lets it
//     (`letWait`, #2328; storePatience.ts): one read then serves all of them.
//   - A device that comes back (visible, focused, online) reads again at once, in the wake's own event, so the read is
//     sent before a tap can be made.
//   - Ticks are heard only while a screen of the store is shown; a screen shown again shows its last content at once
//     and reads again. A slice read ahead (SB-4) shows its answer when first shown, and reads only if a tick came.
//   - Sign-out, or another person signing in, clears the stores (clearCampaignStores, from App.tsx).
//   - A read out for a second while the screen shows its last content marks the slice catching up (pst-3, P8), until
//     an answer, no answer or a refusal ends it. A signal of its own, beside the snapshot, so the screens' slices stay
//     the same object while they wait; a read that follows at once (one more after ticks) carries the second on.
//   - A tap shown at once (P7a, #730) holds predictions and waits for a read (src/core/storeHeld.ts, commandQueue.ts).
//
//   - The device copy (DC2, #886; dc-1; storeCopy.ts): each slice starts from this device's stored answer, if any (status
//     `read`, from the copy) and reads at once; the first answer replaces it. Only answers are written to the copy.
//
// The React hook is src/app/useCampaignStore.ts (core never imports React).
import type { MayWait } from './heardChanges.ts';
import { AskAgain } from './storeAskAgain.ts';
import { CopyKeeper } from './storeCopy.ts';
import { listenToCampaign } from './storeTicks.ts';
import { NOT_HELD, Predictions, ReadWaits, type HeldPrediction, type ReadAnswer, type StorePrediction } from './storeHeld.ts';
import { Patience } from './storePatience.ts';
import { UNREAD, type ScreenState, type Slice, type StoreAnswer, type StoreReader } from './storeSlice.ts';
import type { Db } from './supabase.ts';
import { forgetTapsOf } from './tapUndo.ts';

export type { ScreenState, StoreAnswer, StoreReader };

/** How long the first of a burst of ticks waits for the others before the screens read (ms): from that first tick, never pushed back. */
export const TICK_SETTLE = 150;

/** How long a read with last content on screen is out before the screen says it is catching up (ms; pst-3, ⚑ 12). */
export const CATCHING_UP_AFTER = 1000;

export class CampaignStore {
  private readonly slices = new Map<string, Slice>();
  /**
   * Told when a screen starts or stops catching up, or a read of it gets no answer, by screen (kept apart from the
   * slices: watching shows nothing).
   */
  private readonly waiters = new Map<string, Set<() => void>>();
  /** Who looks at a slice's content without showing it (`watchShown`). */
  private readonly lookers = new Map<string, Set<() => void>>();
  private shown = 0;
  private stopListening: (() => void) | null = null;
  /** Raised by a clear: an answer to a read sent before it is dropped. */
  private generation = 0;
  /** Ticks heard and settling: the highest tick wanted (Infinity: any), and the timer that reads for them. */
  private settling: { upTo: number; timer: ReturnType<typeof setTimeout> } | null = null;
  /** Lets another character's changes wait (#2328). */
  private readonly patience = new Patience(this.slices, (slice) => this.request(slice, Infinity, 'asked'));
  private reads = 0; // reads sent, over every screen (each read's number is the count when it was sent)
  /** The device copy of this person and campaign (dc-1). */
  private readonly copy: CopyKeeper;

  // Plain fields, not parameter properties: Node's type stripping runs this file for the pack checker (via commands.ts).
  private readonly db: Db;
  private readonly campaignId: string;
  constructor(db: Db, campaignId: string, userId = '') {
    [this.db, this.campaignId] = [db, campaignId];
    this.copy = new CopyKeeper(userId, campaignId);
    this.copy.load(() => {
      for (const slice of this.slices.values()) this.startFromCopy(slice);
    });
  }

  /** Shows a screen: `listener` is told each time its slice changes. Gives back the function that stops showing it. */
  subscribe<T>(screen: string, reader: StoreReader<T>, listener: () => void): () => void {
    const slice = this.slice(screen, reader);
    slice.listeners.add(listener);
    this.shown += 1;
    if (this.shown === 1) this.listen();
    if (slice.listeners.size === 1 && (((slice.state.status === 'unread' || slice.fromCopy) && !slice.reading) || slice.stale)) this.request(slice, Infinity, 'asked');
    return () => {
      if (!slice.listeners.delete(listener)) return;
      if (slice.listeners.size === 0) {
        slice.stale = true;
        slice.askAgain.startAnew();
      }
      this.shown -= 1;
      if (this.shown === 0) this.quiet();
    };
  }

  /** Sends a slice's first read before its screen shows (SB-4): only a slice never read, with no read out or screen. */
  readAhead<T>(screen: string, reader: StoreReader<T>): void {
    const slice = this.slice(screen, reader);
    if ((slice.state.status !== 'unread' && !slice.fromCopy) || slice.state.failed || slice.reading || slice.listeners.size > 0) return;
    this.read(slice, false);
  }

  /** The screen's slice as it stands, with the taps' predictions made. */
  snapshot<T>(screen: string): ScreenState<T> {
    return (this.slices.get(screen)?.shown ?? UNREAD) as ScreenState<T>;
  }

  /** Shows a tap's change on the screen's slice at once, over each new answer, until its command answers (P7a). */
  predict(screen: string, apply: StorePrediction): HeldPrediction {
    return this.slices.get(screen)?.held.add(apply, () => this.reads) ?? NOT_HELD;
  }

  /** How many reads the store has sent so far (a mark for `afterRead`), and the numbers of the screen's newest answered and sent. */
  readsSent = (): number => this.reads;
  answeredSeq = (screen: string): number => this.slices.get(screen)?.answeredSeq ?? 0;
  sentSeq = (screen: string): number => this.slices.get(screen)?.afters.lastSent ?? 0;
  /** Whether the content was kept while nothing showed it, not read again since (an answer got while shown, or the device copy, is current: dc-1). */
  fromBefore = (screen: string): boolean => (this.slices.get(screen)?.stale ?? false) && this.snapshot(screen).status === 'read' && !this.showsCopy(screen);

  /**
   * The answer of the screen's first read sent after mark `after` (default: now); `ask`: send one (else none is added).
   * Null if cleared, never shown or aborted.
   */
  afterRead(screen: string, options: { after?: number; ask?: boolean; signal?: AbortSignal } = {}): Promise<ReadAnswer | null> {
    const slice = this.slices.get(screen);
    if (!slice) return Promise.resolve(null);
    const read = slice.afters.add(options.after ?? this.reads, options.signal);
    if (options.ask && !options.signal?.aborted) this.request(slice, Infinity, 'asked');
    return read;
  }

  /** Whether the screen shows the device copy, not yet replaced by an answer (dc-1); `copyShown`: it, with no tap made. */
  showsCopy(screen: string): boolean {
    return this.slices.get(screen)?.fromCopy ?? false;
  }
  copyShown = (screen: string): unknown => (this.showsCopy(screen) ? this.slices.get(screen)?.state.value : undefined);

  /** Whether the screen's read has been out for a second while it shows its last content (pst-3). */
  catchingUp(screen: string): boolean {
    return this.slices.get(screen)?.catchingUp ?? false;
  }

  /**
   * When the screen's newest read got no answer (ms since the epoch; 0: none). Each no answer is a new time, a second
   * in a row too, which the snapshot does not show: a screen can tell one that came after the device was back online
   * from one that came while it was offline.
   */
  noAnswerAt(screen: string): number {
    return this.slices.get(screen)?.noAnswerAt ?? 0;
  }

  /**
   * `listener` is told each time the screen starts or stops catching up, or a read of it gets no answer. It does not
   * show the screen (no read). Gives back the function that stops it.
   */
  watchReads(screen: string, listener: () => void): () => void {
    const waiters = this.waiters.get(screen) ?? new Set<() => void>();
    this.waiters.set(screen, waiters.add(listener));
    return () => void waiters.delete(listener);
  }

  /**
   * `listener` is told each time what the screen shows changes (an answer, a prediction, a clear). It does not show the
   * screen (no read): a part that only looks at another tab's slice is drawn again when that slice answers. Gives back
   * the function that stops it.
   */
  watchShown(screen: string, listener: () => void): () => void {
    const lookers = this.lookers.get(screen) ?? new Set<() => void>();
    this.lookers.set(screen, lookers.add(listener));
    return () => void lookers.delete(listener);
  }

  /** Reads the screen again (a Try again). */
  refresh(screen: string): void {
    const slice = this.slices.get(screen);
    if (slice) this.request(slice, Infinity, 'asked');
  }

  /** Lets the screen's reads wait for the changes `mayWait` says may; null: none may, and one that waits is read now (#2328). */
  letWait = (screen: string, mayWait: MayWait | null): void => this.patience.let(screen, mayWait);

  /** Forgets everything read; an answer still out is dropped. */
  clear(): void {
    this.generation += 1;
    this.unsettle();
    this.copy.clear();
    for (const slice of this.slices.values()) {
      slice.fromCopy = false;
      slice.reading = false;
      slice.again = null;
      slice.askAgain.startAnew();
      slice.tick = -1;
      slice.held.clear();
      slice.afters.clear();
      this.caughtUp(slice);
      this.set(slice, UNREAD);
    }
  }

  private slice(screen: string, reader: StoreReader<unknown>): Slice {
    let slice = this.slices.get(screen);
    if (!slice) {
      const made: Slice = { screen, reader, state: UNREAD, listeners: new Set(), tick: -1, reading: false, wakeRead: false, again: null, againAtOnce: false, askAgain: new AskAgain(() => this.read(made, false, true)), stale: false, catchingUp: false, slowTimer: null, noAnswerAt: 0, held: new Predictions(() => this.set(made)), shown: UNREAD, answeredSeq: 0, afters: new ReadWaits(), fromCopy: false };
      slice = made;
      this.slices.set(screen, slice);
      this.startFromCopy(slice);
    }
    return slice;
  }

  /** A slice with no answer yet (a read with none keeps its mark) starts from its copy, if any: shown as content (dc-1). */
  private startFromCopy(slice: Slice) {
    const copied = this.copy.stored(slice.screen, slice.reader.fromKept);
    if (copied === undefined || slice.state.status !== 'unread') return;
    slice.fromCopy = true;
    this.set(slice, { status: 'read', value: copied, failed: slice.state.failed });
    // A read already out counts its second from now, as over any last content (pst-3).
    if (slice.reading) this.waiting(slice);
  }

  /** The slice's last content (unchanged by default) and what it shows, the predictions made; its screens are told of a change. */
  private set(slice: Slice, state: ScreenState<unknown> = slice.state) {
    slice.state = state;
    const shown = slice.held.over(slice.state);
    if (shown === slice.shown) return;
    slice.shown = shown;
    for (const listener of [...slice.listeners]) listener();
    for (const looker of [...(this.lookers.get(slice.screen) ?? [])]) looker();
  }

  /** A read is wanted, for a change up to tick `upTo` (Infinity: any), or `asked` by a person, or by a `wake`: the device came back. */
  private request(slice: Slice, upTo: number, why: 'change' | 'asked' | 'wake' = 'change') {
    if (slice.reading) {
      if (why === 'wake' && slice.wakeRead) return;
      slice.againAtOnce ||= why !== 'change';
      slice.again = Math.max(slice.again ?? -1, upTo);
      return;
    }
    if (upTo <= slice.tick) return;
    if (why === 'change' && this.patience.waits(slice, upTo)) return;
    this.read(slice, why === 'wake');
  }

  /** The read just sent: with last content on screen, a second starts counting, unless one already counts (pst-3). */
  private waiting(slice: Slice) {
    if (slice.state.status !== 'read' || slice.slowTimer !== null || slice.catchingUp) return;
    slice.slowTimer = setTimeout(() => {
      slice.slowTimer = null;
      slice.catchingUp = true;
      this.tellWaiters(slice);
    }, CATCHING_UP_AFTER);
  }

  /** No read out any more: the second stops, and a screen that was catching up is not any more. */
  private caughtUp(slice: Slice) {
    if (slice.slowTimer !== null) clearTimeout(slice.slowTimer);
    slice.slowTimer = null;
    if (!slice.catchingUp) return;
    slice.catchingUp = false;
    this.tellWaiters(slice);
  }

  private tellWaiters(slice: Slice) {
    for (const waiter of [...(this.waiters.get(slice.screen) ?? [])]) waiter();
  }

  /** Sends the read; `byItself`: again, after one that got no answer (any other read starts those waits anew). */
  private read(slice: Slice, wake: boolean, byItself = false) {
    if (!byItself) slice.askAgain.startAnew();
    this.waiting(slice);
    slice.reading = true;
    slice.wakeRead = wake;
    slice.again = null;
    slice.againAtOnce = false;
    const generation = this.generation;
    const seq = ++this.reads;
    slice.afters.sent(seq);
    let sent: Promise<StoreAnswer<unknown>>;
    try {
      sent = slice.reader(this.db, this.campaignId);
    } catch {
      sent = Promise.resolve(null);
    }
    void sent
      .catch(() => null)
      .then((answer) => {
        if (generation !== this.generation) return;
        slice.reading = false;
        slice.answeredSeq = Math.max(slice.answeredSeq, seq);
        if (answer !== null && slice.listeners.size > 0) slice.stale = false;
        if (answer !== null) slice.fromCopy = false;
        if (answer === 'refused') {
          slice.tick = -1;
          this.copy.refused();
          this.set(slice, { status: 'refused', value: null, failed: false });
        } else if (answer === null) {
          slice.noAnswerAt = Date.now();
          if (!slice.state.failed) this.set(slice, { ...slice.state, failed: true });
          this.tellWaiters(slice);
        } else {
          slice.tick = answer.tick;
          slice.held.answered(seq);
          this.set(slice, { status: 'read', value: answer.value, failed: false });
          // Only an answer, if still the slice's own state when written (never `shown`, the taps' predictions).
          this.copy.answered(slice.screen, answer, () => slice.state.value === answer.value && !slice.fromCopy);
        }
        slice.afters.answered(seq, answer);
        const again = slice.again;
        slice.again = null;
        // No answer or a refusal ends the wait (the Error line or the emptied screen takes over); a read that follows
        // an answer at once carries its second on; with none, it ends.
        if (answer === null || answer === 'refused') this.caughtUp(slice);
        if (answer !== null) slice.askAgain.startAnew();
        if (slice.listeners.size > 0) {
          if (answer === null && !slice.againAtOnce) slice.askAgain.noAnswer(again !== null);
          else if (again !== null) this.request(slice, again);
        }
        if (!slice.reading) this.caughtUp(slice);
      });
  }

  /** Every shown screen wants a read: up to `tick` for the campaign's row; any for a person's row or a wake. */
  private changed(upTo: number, wake = false) {
    for (const slice of this.slices.values()) if (slice.listeners.size > 0) this.request(slice, upTo, wake ? 'wake' : 'change');
    for (const slice of this.slices.values()) if (slice.listeners.size === 0) slice.stale = true;
  }

  /** A tick: the screens read once the burst it starts has settled. */
  private ticked(upTo: number) {
    if (this.settling) {
      this.settling.upTo = Math.max(this.settling.upTo, upTo);
      return;
    }
    const settling = {
      upTo,
      timer: setTimeout(() => {
        this.settling = null;
        this.changed(settling.upTo);
      }, TICK_SETTLE),
    };
    this.settling = settling;
  }

  private unsettle() {
    if (this.settling) clearTimeout(this.settling.timer);
    this.settling = null;
  }

  private listen() {
    // Coming back (A12): the ticks are listened to afresh, and every shown screen reads at once (storeTicks.ts).
    const stopLines = this.patience.listen(this.db, this.campaignId);
    const heard = (upTo: number, committedAt?: string) => {
      this.patience.heard.tick(upTo, committedAt);
      this.ticked(upTo);
    };
    const stopTicks = listenToCampaign(this.db, this.campaignId, heard, () => {
      this.unsettle();
      this.changed(Infinity, true);
    });
    this.stopListening = () => (stopLines(), stopTicks());
  }

  private quiet() {
    for (const slice of this.slices.values()) slice.stale = true;
    this.unsettle();
    this.stopListening?.();
    this.stopListening = null;
  }
}

// One store per database connection, person and campaign. Keyed by the connection first, so two connections (the
// tests' worlds) never share one.
const stores = new WeakMap<Db, Map<string, { userId: string; store: CampaignStore }>>();

/** The store of this person and campaign (made on first use). */
export function campaignStore(db: Db, userId: string, campaignId: string): CampaignStore {
  const byKey = stores.get(db) ?? new Map<string, { userId: string; store: CampaignStore }>();
  stores.set(db, byKey);
  const key = `${userId}\n${campaignId}`;
  const found = byKey.get(key) ?? { userId, store: new CampaignStore(db, campaignId, userId) };
  byKey.set(key, found);
  return found.store;
}

/**
 * Sign-out (`keep` null) clears every store of the connection, kept taps and all (review B11); another person signing
 * in (`keep` their id) clears everyone else's. As the device's setting rules are released and claimed (App.tsx). */
export function clearCampaignStores(db: Db, keep: string | null): void {
  const byKey = stores.get(db);
  for (const [key, { userId, store }] of byKey ?? []) {
    if (userId === keep) continue;
    store.clear();
    forgetTapsOf(store);
    byKey?.delete(key);
  }
}
