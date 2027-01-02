// Undo of a tap shown at once, shown at once too (docs/specs/device-copy.md, The taps; DC1, #884). The command queue
// (src/core/commandQueue.ts) keeps here each predicted tap with its slices' values just before it. A toast's Undo finds
// the tap (`showUndoOn`, through commandQueue's `showUndo`) and shows the values the tap set put back, before the Undo
// looks up its event; the Undo's `event.undo` then runs through the queue as a tap of its own, taking these predictions
// over (kept, or put back with the went-back signal, TAP_LIMIT included). A tap that went back takes its Undo's shown
// values with it, silently: it changed nothing, so there is nothing of it to undo. An Undo of anything else runs as before.
import type { CampaignStore } from './campaignStore.ts';
import type { StoreChange, StoreMapping, WentBack } from './commandQueue.ts';
import type { HeldPrediction } from './storeHeld.ts';

/** The kind of an Undo's change shown at once: the command it runs as. */
export const UNDO_KIND = 'event.undo';

/** How many predicted taps a queue keeps for their Undo (the newest). */
const TAPS_KEPT = 50;

/** What a campaign's queue does for an Undo shown at once: its waiting and went-back signals. */
export interface TapSignals {
  wait(values: string[]): () => void;
  wentBack(values: string[], went: Omit<WentBack, 'at'>): void;
}

type Held = { screen: string; held: HeldPrediction }[];

/** A tap shown at once, kept for its Undo: its change, its store, and each slice's value just before it. */
interface Tap {
  queue: TapSignals;
  change: StoreChange;
  store: CampaignStore;
  was: ReadonlyMap<string, unknown>;
  /** Its Undo shown at once, if one is. */
  undo: StoreChange | null;
}

/** An Undo shown at once, until its `event.undo` runs (or is given up). */
interface ShownUndo {
  tap: Tap;
  held: Held;
  stopWaiting: () => void;
  /** Its tap went back (refused or no answer). */
  gone: boolean;
}

const kept = new WeakMap<TapSignals, Tap[]>();
const shownUndos = new WeakMap<StoreChange, ShownUndo>();

/** Each store's kept taps, so a store cleared at sign-out takes its taps' values with it (review B11). */
const keptOf = new WeakMap<CampaignStore, Set<Tap>>();

function remember(tap: Tap) {
  const all = [...(kept.get(tap.queue) ?? []).filter((t) => t !== tap), tap];
  for (const old of all.slice(0, -TAPS_KEPT)) keptOf.get(old.store)?.delete(old);
  kept.set(tap.queue, all.slice(-TAPS_KEPT));
  keptOf.set(tap.store, (keptOf.get(tap.store) ?? new Set()).add(tap));
}

function forget(tap: Tap) {
  kept.set(tap.queue, (kept.get(tap.queue) ?? []).filter((t) => t !== tap));
  keptOf.get(tap.store)?.delete(tap);
}

/** A store cleared (sign-out, another person signing in): its kept taps, and the values before them, go too. */
export function forgetTapsOf(store: CampaignStore): void {
  for (const tap of keptOf.get(store) ?? []) forget(tap);
  keptOf.delete(store);
}

/** A tap predicted on its slices (`was`: each slice's value before it), kept for its Undo. Gives back its went-back step. */
export function keepTap(queue: TapSignals, store: CampaignStore, change: StoreChange, was: ReadonlyMap<string, unknown>): () => void {
  const tap: Tap = { queue, change, store, was, undo: null };
  remember(tap);
  return () => {
    forget(tap);
    const shown = tap.undo ? shownUndos.get(tap.undo) : undefined;
    if (!shown || shown.gone) return;
    shown.gone = true;
    for (const { held } of shown.held) held.drop();
    shown.stopWaiting();
  };
}

/** The Undo shown at once of this `event.undo` change, taken over by its run (once); null: none. */
export function takeShownUndo(change: StoreChange): { held: Held; stopWaiting: () => void; wentBack: () => void } | null {
  const shown = shownUndos.get(change);
  if (!shown) return null;
  shownUndos.delete(change);
  // Refused or no answer, the tap's values show again (its predictions dropped by the run), and it may be undone again.
  const wentBack = () => {
    if (shown.gone) return;
    shown.tap.undo = null;
    remember(shown.tap);
  };
  return { held: shown.gone ? [] : shown.held, stopWaiting: shown.stopWaiting, wentBack };
}

/** Where an Undo's tap is: on a row as a command answered it, or on a value (a key such as `coin:<id>`), made by `request`. */
export type UndoWhere = { row: { table: string; id: string; request?: string } } | { value: string; request?: string };

/** This person's newest predicted tap of the command `kind` there, whoever asks: not undone yet, or null. */
export function newestTapOn(queue: TapSignals, store: CampaignStore, map: StoreMapping, kind: string, where: UndoWhere): Tap | null {
  const onIt = (tap: Tap) => {
    if (!('row' in where)) return tap.change.values.includes(where.value);
    const row = map.row?.(tap.change);
    return !!row && row.table === where.row.table && row.id === where.row.id;
  };
  return [...(kept.get(queue) ?? [])].reverse().find((t) => t.change.kind === kind && t.store === store && t.undo === null && onIt(t)) ?? null;
}

/**
 * Finds this person's newest predicted tap of the command `kind` on `store`, on the row `where.row` (as the log keeps
 * it) or on the value `where.value` (a key such as `coin:<id>`), and shows its Undo now. Gives back the change to hand
 * `event.undo` (its input's `shown`), or null: no such tap, or its group shows no Undo. Null too where the newest is
 * not the request's own: an older change may not go back while a newer one stands on it, so the database answers first.
 */
export function showUndoOn(
  queue: TapSignals,
  store: CampaignStore,
  map: StoreMapping,
  kind: string,
  where: UndoWhere,
): StoreChange | null {
  const tap = newestTapOn(queue, store, map, kind, where);
  if (!tap || !map.undo) return null;
  const request = 'row' in where ? where.row.request : where.request;
  if (request && tap.change.request && tap.change.request !== request) return null;
  let slices: ReturnType<NonNullable<StoreMapping['undo']>>;
  try {
    slices = map.undo(tap.change, tap.was);
  } catch {
    slices = null;
  }
  if (!slices) return null;
  const held = slices.map(({ screen, apply }) => ({ screen, held: store.predict(screen, apply) }));
  const change: StoreChange = { campaignId: tap.change.campaignId, kind: UNDO_KIND, values: tap.change.values, payload: null };
  forget(tap);
  tap.undo = change;
  shownUndos.set(change, { tap, held, stopWaiting: queue.wait(change.values), gone: false });
  return change;
}

/** Whether an Undo shown at once has nothing left to undo: its tap went back. */
export function undoGone(change: StoreChange): boolean {
  return shownUndos.get(change)?.gone ?? false;
}

/**
 * An Undo shown at once that will not run as a tap (its event not found, a read that failed, not allowed): the tap's
 * values show again, with the went-back signal in `message`'s words (null: none), and the tap may be undone again.
 * Nothing for a change already taken over, or none. Gives back null, for a caller that returns it.
 */
export function dropUndo(change: StoreChange | null, message: string | null): null {
  const shown = change ? shownUndos.get(change) : undefined;
  if (!change || !shown) return null;
  shownUndos.delete(change);
  for (const { held } of shown.held) held.drop();
  shown.stopWaiting();
  if (shown.gone) return null;
  shown.tap.undo = null;
  remember(shown.tap);
  if (message !== null) shown.tap.queue.wentBack(change.values, { reason: 'refused', silent: false, message });
  return null;
}
