// A class's `creationMethodsOnly` mark in the pack checker (spec fixes-loop, FX7, ticket #669; ruling fxb-5 of
// docs/design/rulings/fixes-loop-basic-only-2026-12-05.md; 07, Creation methods):
//  - a warning (a Format note) for a class marked `creationMethodsOnly: true` whose `creationMethods` is missing, not a
//    list, or empty: the mark does nothing there, since such a class is offered by every method;
//  - an error (the exit code 1) for a `creationMethodsOnly` that is not true or false: the app reads only `true`.
// No mark, or `false`, earns nothing. A patch that sets either field on a class gets the same two (#684): the error from
// its own value, the warning from the class as the app patches it (applyPatches), with every other patch and
// the class's own `byOption` that the same choice switches on.
// A class in another file is checked with that file; until it is given, a note says which file to add.
//
// Used by scripts/check-pack.mjs; tested in scripts/pack-class-marks.test.mjs with invented packs.
import { applyByOption, packChoiceKey, specParts } from '../src/modules/library/optionGate.ts';
import { applyPatches, patchMatches, readPatches } from '../src/modules/library/patches.ts';
import { requiredIds } from './pack-today-shapes.mjs';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const classes = (entries) => (Array.isArray(entries) ? entries.filter((entry) => entry?.kind === 'class' && entry.data) : []);
const idName = (entry) => `"${entry.packEntryId}"${entry.name ? ` (${entry.name})` : ''}`;
const named = (entry) => `classes: ${idName(entry)}`;
const quoted = (ids) => ids.map((id) => `"${id}"`).join(', ');
/** Whether a class is marked and lists no method, so the mark does nothing. */
const idle = (data) => data.creationMethodsOnly === true && (!Array.isArray(data.creationMethods) || data.creationMethods.length === 0);
const NO_METHOD = 'creationMethodsOnly is true but creationMethods names no method, so the mark does nothing: every method offers the class. List the methods that offer it, or drop the mark (07, Creation methods).';

/** A note for each class marked `creationMethodsOnly: true` with no `creationMethods` list of at least one id. */
export function classMarkNotes(entries) {
  return classes(entries).filter((entry) => idle(entry.data)).map((entry) => `${named(entry)}: ${NO_METHOD}`);
}

/** The patches on classes a file holds, less one with no `byOption` choice, which the app never applies: where each stands, the ids it names and its change, paths trimmed. */
const classPatches = (file) =>
  (Array.isArray(file?.patches) ? file.patches : []).flatMap((patch, i) =>
    isObject(patch) && isText(patch.byOption) && specParts(patch.byOption).length > 0 && specParts(patch.byOption).every((part) => part.choice) && isObject(patch.match) && isText(patch.match.kind) && patch.match.kind.trim() === 'class' && isObject(patch.change)
      ? [{ at: `patches #${i + 1}`, patch, ids: (Array.isArray(patch.match.ids) ? patch.match.ids : []).filter(isText).map((id) => id.trim()), change: Object.fromEntries(Object.entries(patch.change).map(([path, value]) => [path.trim(), value])) }]
      : [],
  );

/** An error for each class, and each patch on classes, whose `creationMethodsOnly` is there but is not true or false. */
export function classMarkErrors(entries, file = null) {
  return [
    ...classes(entries)
      .filter((entry) => 'creationMethodsOnly' in entry.data && typeof entry.data.creationMethodsOnly !== 'boolean')
      .map((entry) => `${named(entry)}: creationMethodsOnly should be true or false; the app reads only true, so this one counts as no mark (07, Creation methods).`),
    // A null takes the field off (07, patches), so the class then has no mark.
    ...classPatches(file)
      .filter(({ change }) => 'creationMethodsOnly' in change && change.creationMethodsOnly !== null && typeof change.creationMethodsOnly !== 'boolean')
      .map(({ at, ids, change }) => `${at}, on ${ids.length > 0 ? `class ${quoted(ids)}` : 'every class it matches'}: creationMethodsOnly is ${JSON.stringify(change.creationMethodsOnly)} and should be true or false; the app marks no class by it (07, Creation methods).`),
  ];
}

/**
 * The warning on classes as the patches of these packs leave them: packs `[{ name, file, entries }]`, one file alone or
 * all the files given, lowest first. A class whose own entry has the fault already is classMarkNotes'.
 */
export function patchedMarkNotes(packs) {
  const all = packs.flatMap((pack, i) => (pack.entries ?? []).map((entry) => ({ ...entry, packId: String(i) })));
  const known = classes(all);
  // The top of the stack first, as the app reads it.
  const read = readPatches(all, packs.map((pack, i) => ({ packId: String(i), name: pack.name })).reverse());
  return packs.flatMap((pack) => {
    const patches = classPatches(pack.file);
    const lead = packs.length > 1 ? `${pack.name}: ` : '';
    return patches.flatMap(({ at, patch, ids, change }) => {
      if (!('creationMethodsOnly' in change || 'creationMethods' in change)) return [];
      // Each choice that switches this patch on, as the campaign's choices, with the patches on under it.
      const under = specParts(patch.byOption).map((part) => ({ choices: { [part.pack ? packChoiceKey(part.pack, part.option) : part.option]: part.choice }, on: read.filter((p) => specParts(p.byOption).some((o) => o.pack === part.pack && o.option === part.option && o.choice === part.choice)) }));
      const leftIdle = (entry) => under.some(({ choices, on }) => idle(applyPatches({ ...entry, data: applyByOption(entry.data, entry.data.byOption, choices) }, on).data));
      const [own] = readPatches([{ kind: 'patch', packId: '', packEntryId: '', data: patch }, ...known], []);
      const reached = own ? known.filter((entry) => patchMatches(own, entry)) : [];
      const notes = reached
        .filter((entry) => !idle(entry.data) && leftIdle(entry))
        .map((entry) => `${lead}${at}, on class ${idName(entry)}: with this patch, ${NO_METHOD} A patch can change a class's list, but not give one to a class that has none.`);
      if (change.creationMethodsOnly !== true) return notes;
      const away = ids.filter((id) => !known.some((entry) => entry.packEntryId === id || [entry.data.replaces].flat().includes(id)));
      if (away.length === 0 && (ids.length > 0 || reached.length > 0)) return notes;
      const needs = requiredIds(pack.file);
      return [...notes, `${lead}${at}: creationMethodsOnly is true on ${away.length > 0 ? `class ${quoted(away)}, which isn't` : 'classes that are not'} in ${packs.length > 1 ? 'these files' : 'this file'}, so whether creationMethods names a method there can't be seen; check this file together with ${needs.length > 0 ? `the pack it requires (${quoted(needs)})` : 'the file that holds the class'} (07, Creation methods).`];
    });
  });
}
