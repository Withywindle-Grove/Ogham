// A rules set as the campaign uses it (07, "Patches in detail"; #1972): its own `byOption` for the choices made, at the
// top level and in each section (options.ts `resolveRules`), then the attached packs' patches in play, as every other
// kind of entry is read (settingInPlay.ts `inPlayOf`). Pure.
import { resolveRules, type Choices } from './options.ts';
import { applyPatches, type Patch } from './patches.ts';
import { readPath, splitSteps } from './patchPath.ts';

/**
 * The rules set's fields for these choices, with the patches over them. `data` is the set as the pack wrote it. A
 * change written on the option's own form (a path inside a `byOption`, or the `default` beside one) has nothing to
 * land on once the choices are read, so it is made first.
 */
export function rulesInPlay(set: { packEntryId: string; data: Record<string, unknown> }, patches: readonly Patch[], choices: Choices): Record<string, unknown> {
  const resolved = resolveRules(set.data, choices);
  const onForm = (path: string): boolean => {
    const steps = splitSteps(path);
    return steps.includes('byOption') || (steps.includes('default') && readPath(set.data, path).found && !readPath(resolved, path).found);
  };
  const patched = (data: Record<string, unknown>, first: boolean) =>
    applyPatches({ kind: 'rulesSet', packEntryId: set.packEntryId, data }, patches.map((p) => ({ ...p, changes: p.changes.filter((c) => onForm(c.path) === first) }))).data;
  const written = patched(set.data, true);
  const base = written === set.data ? resolved : resolveRules(written, choices);
  const over = patched(base, false);
  // A section a patch sets may bring a byOption of its own: read for the same choices.
  return over === base ? base : resolveRules(over, choices);
}
