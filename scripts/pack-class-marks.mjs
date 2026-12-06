// A class's `creationMethodsOnly` mark in the pack checker (spec fixes-loop, FX7, ticket #669; ruling fxb-5 of
// docs/design/rulings/fixes-loop-basic-only-2026-12-05.md; 07, Creation methods):
//  - a warning (a Format note) for a class marked `creationMethodsOnly: true` whose `creationMethods` is missing, not a
//    list, or empty: the mark does nothing there, since such a class is offered by every method;
//  - an error (the exit code 1) for a `creationMethodsOnly` that is not true or false: the app reads only `true`.
// No mark, or `false`, earns nothing. Read from the file's own class entries: a supplement that marks another pack's
// class through `patches[]` is not seen here.
//
// Used by scripts/check-pack.mjs; tested in scripts/pack-class-marks.test.mjs with invented packs.

const classes = (entries) => (Array.isArray(entries) ? entries.filter((entry) => entry?.kind === 'class' && entry.data) : []);
const named = (entry) => `classes: "${entry.packEntryId}"${entry.name ? ` (${entry.name})` : ''}`;

/** A note for each class marked `creationMethodsOnly: true` with no `creationMethods` list of at least one id. */
export function classMarkNotes(entries) {
  return classes(entries)
    .filter((entry) => entry.data.creationMethodsOnly === true)
    .filter((entry) => !Array.isArray(entry.data.creationMethods) || entry.data.creationMethods.length === 0)
    .map((entry) => `${named(entry)}: creationMethodsOnly is true but creationMethods names no method, so the mark does nothing: every method offers the class. List the methods that offer it, or drop the mark (07, Creation methods).`);
}

/** An error for each class whose `creationMethodsOnly` is there but is not true or false. */
export function classMarkErrors(entries) {
  return classes(entries)
    .filter((entry) => 'creationMethodsOnly' in entry.data && typeof entry.data.creationMethodsOnly !== 'boolean')
    .map((entry) => `${named(entry)}: creationMethodsOnly should be true or false; the app reads only true, so this one counts as no mark (07, Creation methods).`);
}
