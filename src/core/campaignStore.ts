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
//     marks it failed.
//   - A device that comes back (visible, focused, online) reads again at once, in the wake's own event, so the read is
//     sent before a tap can be made.
//   - Ticks are heard only while a screen of the store is shown; a screen shown again shows its last content at once
//     and reads again.
//   - Sign-out, or another person signing in, clears the stores (clearCampaignStores, from App.tsx).
//
// No disk copy in this loop (pa-3): one can be added under `answer` later with no change to a screen. The React hook is
// src/app/useCampaignStore.ts (core never imports React).
import { readsChanged } from './readFetch.ts';
import type { Db } from './supabase.ts';

/** A read function's answer: the screen's value and the tick it was read at; 'refused' (no right); null (no answer). */
export type StoreAnswer<T> = { value: T; tick: number } | 'refused' | null;

/** A screen's read function. It runs under the reader's own rights. */
export type StoreReader<T> = (db: Db, campaignId: string) => Promise<StoreAnswer<T>>;

/** What a screen shows of its slice. The same object until the slice changes (useSyncExternalStore's snapshot). */
export interface ScreenState<T> {
  /** 'unread' before the first answer (and after a clear); 'read' while it holds content; 'refused' once emptied. */
  status: 'unread' | 'read' | 'refused';
  value: T | null;
  /** The newest read got no answer: `value`, if any, is the last one read. */
  failed: boolean;
}

/** How long the first of a burst of ticks waits for the others before the screens read (ms): from that first tick, never pushed back. */
export const TICK_SETTLE = 150;

const UNREAD: ScreenState<never> = Object.freeze({ status: 'unread', value: null, failed: false });

interface Slice {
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
  /** Ticks went unheard (nothing listened): read again when it is next shown. */
  stale: boolean;
}

export class CampaignStore {
  private readonly slices = new Map<string, Slice>();
  private shown = 0;
  private stopListening: (() => void) | null = null;
  /** Raised by a clear: an answer to a read sent before it is dropped. */
  private generation = 0;
  /** Ticks heard and settling: the highest tick wanted (Infinity: any), and the timer that reads for them. */
  private settling: { upTo: number; timer: ReturnType<typeof setTimeout> } | null = null;

  constructor(
    private readonly db: Db,
    private readonly campaignId: string,
  ) {}

  /** Shows a screen: `listener` is told each time its slice changes. Gives back the function that stops showing it. */
  subscribe<T>(screen: string, reader: StoreReader<T>, listener: () => void): () => void {
    const slice = this.slice(screen, reader);
    slice.listeners.add(listener);
    this.shown += 1;
    if (this.shown === 1) this.listen();
    if (slice.listeners.size === 1 && (slice.state.status === 'unread' || slice.stale)) {
      slice.stale = false;
      this.request(slice, Infinity);
    }
    return () => {
      if (!slice.listeners.delete(listener)) return;
      if (slice.listeners.size === 0) slice.stale = true;
      this.shown -= 1;
      if (this.shown === 0) this.quiet();
    };
  }

  /** The screen's slice as it stands. */
  snapshot<T>(screen: string): ScreenState<T> {
    return (this.slices.get(screen)?.state ?? UNREAD) as ScreenState<T>;
  }

  /** Reads the screen again (a Try again). */
  refresh(screen: string): void {
    const slice = this.slices.get(screen);
    if (slice) this.request(slice, Infinity);
  }

  /** Forgets everything read; an answer still out is dropped. */
  clear(): void {
    this.generation += 1;
    this.unsettle();
    for (const slice of this.slices.values()) {
      slice.reading = false;
      slice.again = null;
      slice.tick = -1;
      this.set(slice, UNREAD);
    }
  }

  private slice(screen: string, reader: StoreReader<unknown>): Slice {
    let slice = this.slices.get(screen);
    if (!slice) {
      slice = { reader, state: UNREAD, listeners: new Set(), tick: -1, reading: false, wakeRead: false, again: null, stale: false };
      this.slices.set(screen, slice);
    }
    return slice;
  }

  private set(slice: Slice, state: ScreenState<unknown>) {
    slice.state = state;
    for (const listener of [...slice.listeners]) listener();
  }

  /** A read is wanted, for a change up to tick `upTo` (Infinity: any); `wake`: the device came back. */
  private request(slice: Slice, upTo: number, wake = false) {
    if (slice.reading) {
      if (wake && slice.wakeRead) return;
      slice.again = Math.max(slice.again ?? -1, upTo);
      return;
    }
    if (upTo <= slice.tick) return;
    this.read(slice, wake);
  }

  private read(slice: Slice, wake: boolean) {
    slice.reading = true;
    slice.wakeRead = wake;
    slice.again = null;
    const generation = this.generation;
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
        if (answer === 'refused') {
          slice.tick = -1;
          this.set(slice, { status: 'refused', value: null, failed: false });
        } else if (answer === null) {
          if (!slice.state.failed) this.set(slice, { ...slice.state, failed: true });
        } else {
          slice.tick = answer.tick;
          this.set(slice, { status: 'read', value: answer.value, failed: false });
        }
        const again = slice.again;
        slice.again = null;
        if (again !== null && slice.listeners.size > 0) this.request(slice, again);
      });
  }

  /** Every shown screen wants a read: up to `tick` for the campaign's row; any for a person's row or a wake. */
  private changed(upTo: number, wake = false) {
    for (const slice of this.slices.values()) if (slice.listeners.size > 0) this.request(slice, upTo, wake);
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
    const stopTicks = this.watchTicks();
    let stopNow = stopTicks;
    // Coming back (A12): a paused connection heard nothing meanwhile. Listen afresh and read at once.
    const back = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      stopNow();
      stopNow = this.watchTicks();
      this.unsettle();
      this.changed(Infinity, true);
    };
    window.addEventListener('focus', back);
    window.addEventListener('online', back);
    document.addEventListener('visibilitychange', back);
    this.stopListening = () => {
      stopNow();
      window.removeEventListener('focus', back);
      window.removeEventListener('online', back);
      document.removeEventListener('visibilitychange', back);
    };
  }

  private quiet() {
    this.unsettle();
    this.stopListening?.();
    this.stopListening = null;
  }

  /** Listens on the campaign's ticks (both its own row and the person's, which share its campaign id). */
  private watchTicks(): () => void {
    const channel = this.db
      .channel(`ticks-${this.campaignId}-${crypto.randomUUID()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'campaign_ticks', filter: `campaign_id=eq.${this.campaignId}` }, (payload?: { new?: Record<string, unknown> }) => {
        // Reads sent from now on join no read already out (readFetch.ts).
        readsChanged();
        const row = payload?.new;
        const personal = typeof row?.user_id === 'string';
        const tick = typeof row?.tick === 'number' ? row.tick : Number.NaN;
        this.ticked(personal || !Number.isFinite(tick) ? Infinity : tick);
      })
      .subscribe();
    return () => {
      void this.db.removeChannel(channel);
    };
  }
}

// One store per database connection, person and campaign. Keyed by the connection first, so two connections (the
// tests' worlds) never share one.
const stores = new WeakMap<Db, Map<string, { userId: string; store: CampaignStore }>>();

/** The store of this person and campaign (made on first use). */
export function campaignStore(db: Db, userId: string, campaignId: string): CampaignStore {
  let byKey = stores.get(db);
  if (!byKey) {
    byKey = new Map();
    stores.set(db, byKey);
  }
  const key = `${userId}\n${campaignId}`;
  let found = byKey.get(key);
  if (!found) {
    found = { userId, store: new CampaignStore(db, campaignId) };
    byKey.set(key, found);
  }
  return found.store;
}

/**
 * Sign-out (`keep` null) clears every store of the connection; another person signing in (`keep` their id) clears
 * everyone else's. As the device's setting rules are released and claimed (App.tsx).
 */
export function clearCampaignStores(db: Db, keep: string | null): void {
  const byKey = stores.get(db);
  if (!byKey) return;
  for (const [key, { userId, store }] of byKey) {
    if (userId === keep) continue;
    store.clear();
    byKey.delete(key);
  }
}
