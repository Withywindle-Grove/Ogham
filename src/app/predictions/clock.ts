// The group "The clock" of docs/specs/device-copy.md, The taps (DC4, #887; dc-3): the GM's main advance (Next turn,
// Next hour, Next day, Next 4 hours: `time.advance`) shows the new time at once on the GM's clock slice, which the
// GM's Scene heading reads. Only the time: what the database works out from the move (the lights burning down, the
// camps, the rations, the rests, the travel days) waits for the Scene's own reads, as before.
//
// Its Undo shows at once too: the time back as the slice held it before the tap. The toast's Undo finds the tap by its
// value's key (`clock:<campaign>`), before its own look-up of the clock's newest move (SceneTime's `undoClock`).
// No players' slice is mapped: only the GM can advance, and the GM reads no players' slice (⚑ 17 of performance-store).
import type { Clock, GmClock, AdvanceChange } from '../../modules/expedition/play.ts';
import type { StorePrediction } from '../../core/storeHeld.ts';
import { GM_CLOCK_SLICE, type PredictionGroup, type SlicePrediction } from '../storeSlices.ts';

/** The GM's clock with its time set to `seconds`; a slice with no clock yet is left as it is. */
export function clockAt(seconds: number): StorePrediction {
  return (value) => {
    const read = value as GmClock;
    return read.clock ? { ...read, clock: { ...read.clock, seconds } } : read;
  };
}

/** The advance's Undo: the time back as the GM's clock slice held it before the tap (none: the Undo waits). */
function clockBack(was: ReadonlyMap<string, unknown>): SlicePrediction[] {
  const before: Clock | null | undefined = (was.get(GM_CLOCK_SLICE) as GmClock | undefined)?.clock;
  return before ? [{ screen: GM_CLOCK_SLICE, apply: clockAt(before.seconds) }] : [];
}

export const group: PredictionGroup = {
  'time.advance': {
    slices: (change) => [{ screen: GM_CLOCK_SLICE, apply: clockAt((change.payload as AdvanceChange).to) }],
    undo: (_change, was) => clockBack(was),
    // Found by the clock's key: the log keeps the move on the campaign's clock row, whose id the change does not carry.
    row: () => null,
  },
};
