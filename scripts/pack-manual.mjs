// npm run pack:check's list of options run by hand (ex-7, ruled 2026-11-03,
// docs/design/rulings/m5b-pack-review-area-2-2026-11-03.md): an option with `manual: true` is one the app doesn't
// apply yet; the app shows it as "Run by hand" and saves the choice. The checker lists every one, so the pack session
// sees what is still by hand, and notes a `manual` that isn't true or false.

import { specParts } from '../src/modules/library/optionGate.ts';

const options = (entries) => entries.filter((entry) => entry.kind === 'option');

/** Every option marked `manual: true`, as "Name (id)", in the pack's order. */
export function manualOptions(entries) {
  return options(entries)
    .filter((entry) => entry.data?.manual === true)
    .map((entry) => `${entry.name} (${entry.packEntryId})`);
}

/** A note for each option whose `manual` is there but isn't true or false (the app reads only `true`). */
export function manualNotes(entries) {
  return options(entries)
    .filter((entry) => entry.data && 'manual' in entry.data && typeof entry.data.manual !== 'boolean')
    .map((entry) => `options: "${entry.packEntryId}": manual should be true or false; the app reads only true (run by hand), so this one counts as applied.`);
}

/**
 * A note for each option marked `manual: true` that a `patches[]` entry (keyed `byOption` on it) applies: the app applies
 * the patch, so "Run by hand" would be wrong. packs: [{ entries, file }]; a stack's patches count for any pack's option.
 */
export function manualAppliedNotes(packs) {
  const counts = new Map();
  for (const pack of packs) {
    const patches = Array.isArray(pack.file?.patches) ? pack.file.patches : [];
    for (const patch of patches) {
      if (typeof patch?.byOption !== 'string') continue;
      for (const id of new Set(specParts(patch.byOption).map((p) => p.option))) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  return options(packs.flatMap((p) => p.entries ?? []))
    .filter((entry) => entry.data?.manual === true && counts.has(entry.packEntryId))
    .map((entry) => {
      const n = counts.get(entry.packEntryId);
      return `Option ${entry.packEntryId} is marked manual but ${n} ${n === 1 ? 'patch applies' : 'patches apply'} it: remove manual`;
    });
}
