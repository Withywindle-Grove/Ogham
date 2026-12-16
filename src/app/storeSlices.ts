// The campaign store's slices that taps shown at once show on, and the shape of a group of taps' predictions
// (docs/specs/device-copy.md, The taps; DC1, #884). Each group is one file in src/app/predictions/, gathered by
// src/app/storePredictions.ts; a group file imports from here, never from storePredictions.ts.
import type { StoreChange } from '../core/commandQueue.ts';
import type { StorePrediction } from '../core/storeHeld.ts';

/** The store's screens (their slices' names, as src/app/useCampaignStore.ts reads them). */
export const SCENE_SLICE = 'scene_for_players';
export const PLAYER_TAB_SLICE = 'player_tab_for_players';
export const PACK_SLICE = 'pack_for_players';
/** The GM's clock (DC4, #887): the campaign's clock row, read under the GM's own rights; the GM's Scene heading reads it. */
export const GM_CLOCK_SLICE = 'gm_clock';
/** The GM's Scene (ST3a, #1200): public.scene_for_gm, read under the GM's own rights; the band and the clock read it. */
export const GM_SCENE_SLICE = 'scene_for_gm';
/** The turn's live Player Actions (DT2, #947): every member reads every line (sb-2); the players' turn tile reads it. */
export const TURN_ACTIONS_SLICE = 'turn_actions';

/** A change made on one slice's value. */
export interface SlicePrediction {
  screen: string;
  apply: StorePrediction;
}

/** How one command's tap shows at once. */
export interface TapPrediction {
  /** Each slice the tap shows on, and the change made on its value. */
  slices(change: StoreChange): SlicePrediction[];
  /** A versioned tap: the slice its row's version is read from, and the version in its value (undefined: not there). */
  version?(change: StoreChange): { screen: string; read: (value: unknown) => number | undefined; versions?: (value: unknown) => Record<string, number> } | null;
  /**
   * Its Undo shown at once: on each slice, the values the tap set put back as they were before the tap (`was`: each
   * slice's value then, by screen). Left out: the tap's Undo waits for the database, as before.
   */
  undo?(change: StoreChange, was: ReadonlyMap<string, unknown>): SlicePrediction[];
  /** The row the tap changes, as the log keeps it, so a toast's Undo on that row finds the tap (#711's `on`). */
  row?(change: StoreChange): { table: string; id: string } | null;
}

/** A group of taps (the spec's table): each command's name and how its tap shows. One file per group. */
export type PredictionGroup = Readonly<Record<string, TapPrediction>>;
