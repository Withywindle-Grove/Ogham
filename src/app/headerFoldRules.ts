// The GM's header fold as pure steps (FB-6, #1372; ff-4, ff-5; page 94, 94-3 to 94-6, 94-P2): what a scroll or a new
// alert does to the fold. The host and its parts are headerFold.tsx.

/** The whole header at the top; the slim strip; the whole header back, further down the page. */
export type FoldMode = 'top' | 'strip' | 'band';

export interface FoldState {
  mode: FoldMode;
  /** The scroll position last read. */
  lastY: number;
  /**
   * Where a scroll is measured from: in the strip, the lowest point of the last scroll down (a scroll up brings the header
   * back from there); with the header back, the highest point since (a scroll down folds it from there).
   */
  peak: number;
}

/** How far a scroll up brings the header back (ff-4: about 150 px), so a small move never makes it flicker. */
export const BAND_BACK_AFTER = 150;

/**
 * How far a scroll down folds the header again (ff-4): a little, so a page that grows by a line as something arrives (the
 * browser keeps what is in view, moving the page a few pixels) does not fold the header an alert has just brought back.
 */
export const FOLD_AGAIN_AFTER = 16;

export const FOLD_START: FoldState = { mode: 'top', lastY: 0, peak: 0 };

/**
 * The next state after a scroll to `y`. `past`: the page's first tiles have scrolled away under the top row. A phone never
 * brings the header back (ff-5).
 */
export function foldOnScroll(state: FoldState, y: number, past: boolean, phone: boolean): FoldState {
  if (!past) return { mode: 'top', lastY: y, peak: y };
  if (state.mode === 'top') return { mode: 'strip', lastY: y, peak: y };
  if (state.mode === 'strip') {
    if (y > state.lastY) return { mode: 'strip', lastY: y, peak: y };
    if (!phone && state.peak - y >= BAND_BACK_AFTER) return { mode: 'band', lastY: y, peak: y };
    return { ...state, lastY: y };
  }
  if (y < state.peak) return { mode: 'band', lastY: y, peak: y };
  if (y - state.peak >= FOLD_AGAIN_AFTER) return { mode: 'strip', lastY: y, peak: y };
  return { ...state, lastY: y };
}

/** A new alert or notice: the folded header comes back (F-082, ruled 17 Dec); at the top, or on a phone, nothing changes. */
export function foldOnAlert(state: FoldState, phone: boolean): FoldState {
  return state.mode === 'strip' && !phone ? { mode: 'band', lastY: state.lastY, peak: state.lastY } : state;
}

/** Whether `now` holds an id `before` did not: a new item waiting. */
export function newArrived(before: ReadonlySet<string> | null, now: readonly string[]): boolean {
  return before !== null && now.some((id) => !before.has(id));
}

/** The strip's turn on a phone (ff-5): the step alone, "Turn 1", where there is one; else the band's whole heading. */
export function shortTurn(step: string | null, heading: string): string {
  const words = step?.trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : heading;
}

/** How long with no tap, scroll or key before the header folds when idle (FB-14; page 94 ⚑6: about a minute). */
export const IDLE_AFTER_MS = 60_000;

/**
 * The idle minute has passed (FB-14, ff-6; the GM's switch on): the header that came back folds to the strip, as a
 * scroll down folds it. At the top of the page it stays whole (94-3), and the strip stays as it is.
 */
export function foldOnIdle(state: FoldState): FoldState {
  return state.mode === 'band' ? { mode: 'strip', lastY: state.lastY, peak: state.lastY } : state;
}
