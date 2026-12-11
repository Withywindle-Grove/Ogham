// How a tap shown at once shows on the campaign store's slices (perf P7a, #730; docs/specs/performance-store.md, Taps
// shown at once; docs/specs/device-copy.md, The taps, DC1 #884). Commands declare neutral changes
// (src/core/commandQueue.ts); the app makes each one on the slices that show it.
//
// The registry: each group of taps (the spec's table) is one file in ./predictions/ that exports `group`, a
// PredictionGroup (./storeSlices.ts), by command name. This file gathers every such file by itself, so a group is
// added by creating its file (and its test), with no edit here. A command named by two groups is a mistake: the
// gathering throws, and the test of this file says which.
//
// `event.undo` of a predicted tap is no group's: the queue asks the tap's own group for its Undo (`undo`), and finds
// the tap from a toast's Undo by its row (`row`) or by the value's key (commandQueue.ts, `showUndo`).
//
// `registerStorePredictions` hands the mapping to the queue; until it is called (beside the store's hook), nothing is
// predicted and every command runs as before.
import { registerStoreMapping, type StoreChange, type StoreMapping } from '../core/commandQueue.ts';
import type { PredictionGroup, TapPrediction } from './storeSlices.ts';

export { PACK_SLICE, PLAYER_TAB_SLICE, SCENE_SLICE } from './storeSlices.ts';
export { hpOnPlayerTab, hpOnScene, lineVersionOnScene, moveOnScene, spendOnPack } from './predictions/built.ts';

/** Every group file's taps, by command name; throws on a command two groups name. */
export function gatherGroups(files: Record<string, PredictionGroup>): ReadonlyMap<string, TapPrediction> {
  const taps = new Map<string, TapPrediction>();
  const owner = new Map<string, string>();
  for (const [file, group] of Object.entries(files)) {
    for (const [name, tap] of Object.entries(group)) {
      const first = owner.get(name);
      if (first !== undefined) throw new Error(`${name} is predicted by two groups: ${first} and ${file}.`);
      owner.set(name, file);
      taps.set(name, tap);
    }
  }
  return taps;
}

/** The group files (./predictions/*.ts, tests left out), read when the app is built. */
const groupFiles = import.meta.glob<PredictionGroup>(['./predictions/*.ts', '!./predictions/*.test.ts'], { eager: true, import: 'group' });

/** Every predicted command, by name. */
export const predictedTaps = gatherGroups(groupFiles);

/** The mapping of the taps onto the slices, from the registry. */
export function mappingOf(taps: ReadonlyMap<string, TapPrediction>): StoreMapping {
  return {
    slices: (change: StoreChange) => taps.get(change.kind)?.slices(change) ?? [],
    version: (change: StoreChange) => taps.get(change.kind)?.version?.(change) ?? null,
    undo: (change, was) => taps.get(change.kind)?.undo?.(change, was) ?? null,
    row: (change) => taps.get(change.kind)?.row?.(change) ?? null,
  };
}

export const storeMapping: StoreMapping = mappingOf(predictedTaps);

/** Hands the mapping to the command queue: the registry's taps show at once. Gives back the function that stops it. */
export function registerStorePredictions(): () => void {
  return registerStoreMapping(storeMapping);
}
