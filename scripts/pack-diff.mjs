// What changed between two builds of a pack, or of a stack (`npm run pack:diff`; spec supplement-format, "The checker";
// ticket #307; the loop 7 rulings' pain item T3). Entries are compared as the app's reader gives them, by kind and id:
//   added    an entry only in the new build (a `replaces` naming an id the old build never had changes nothing)
//   removed  an entry only in the old build, unless a new entry's `replaces` takes it over
//   renamed  an old id a new entry's `replaces` claims (#305's replacedBy, refusals left out), so a rename is never
//            reported as removed plus added; the fields that changed with it are named
//   changed  the same kind and id in both, with the fields that differ named (key order never counts)
// With a stack, packs are matched by meta.id (else name) and the report is per pack. Pure; the command is diff-pack.mjs.
import { replacedBy } from '../src/modules/library/replaces.ts';
import { packIdOf, stable } from './pack-stack.mjs';

const keyOf = (entry) => `${entry.kind}/${entry.packEntryId}`;
const shown = (entry) => `${entry.kind} "${entry.name}" (${entry.packEntryId})`;
/** The fields of two copies of an entry that differ; its id and its `replaces` list are not content. */
function differing(was, now) {
  const keys = [...new Set([...Object.keys(was.data), ...Object.keys(now.data)])].filter((k) => k !== 'id' && k !== 'replaces');
  return keys.filter((k) => stable(was.data[k]) !== stable(now.data[k]));
}

/** Two builds' entries (as the reader gives them): { added, removed, renamed, changed }, each a list of lines. */
export function entryDiff(oldEntries, newEntries) {
  const before = new Map(oldEntries.map((e) => [keyOf(e), e]));
  const after = new Map(newEntries.map((e) => [keyOf(e), e]));
  // Each new entry that is not in the old build, with the old ids it takes over (those the old build had and the new lacks).
  const renames = new Map();
  for (const [oldKey, entry] of replacedBy(newEntries)) {
    if (!before.has(oldKey) || after.has(oldKey) || before.has(keyOf(entry))) continue;
    renames.set(entry, [...(renames.get(entry) ?? []), before.get(oldKey)]);
  }
  const taken = new Set([...renames.values()].flat());
  const renamed = [...renames].map(([entry, olds]) => {
    const fields = [...new Set(olds.flatMap((was) => differing(was, entry)))];
    return `${entry.kind} "${entry.name}": ${olds.map((e) => e.packEntryId).join(', ')} → ${entry.packEntryId}${fields.length > 0 ? ` (also changed: ${fields.join(', ')})` : ''}`;
  });
  return {
    added: newEntries.filter((e) => !before.has(keyOf(e)) && !renames.has(e)).map(shown),
    removed: oldEntries.filter((e) => !after.has(keyOf(e)) && !taken.has(e)).map(shown),
    renamed,
    changed: newEntries.flatMap((e) => {
      const was = before.get(keyOf(e));
      const fields = was ? differing(was, e) : [];
      return fields.length > 0 ? [`${shown(e)}: ${fields.join(', ')}`] : [];
    }),
  };
}

/**
 * Two builds of a stack, packs as [{ name, file, entries }] lowest first: one part per pack, { title, ...entryDiff },
 * matched by pack id, in the new build's order, then the packs only in the old build.
 */
export function stackDiff(oldPacks, newPacks) {
  const before = new Map(oldPacks.map((p) => [packIdOf(p), p]));
  const ids = new Set(newPacks.map(packIdOf));
  return [
    ...newPacks.map((pack) => {
      const was = before.get(packIdOf(pack));
      return { title: was ? pack.name : `${pack.name}, only in the new build`, ...entryDiff(was?.entries ?? [], pack.entries) };
    }),
    ...oldPacks.filter((p) => !ids.has(packIdOf(p))).map((pack) => ({ title: `${pack.name}, only in the old build`, ...entryDiff(pack.entries, []) })),
  ];
}

/** One diff as printed lines: each section with its count, or one line when nothing changed. */
export function diffLines({ added, removed, renamed, changed }) {
  const sections = [['Added', added], ['Removed', removed], ['Renamed', renamed], ['Changed', changed]].filter(([, lines]) => lines.length > 0);
  if (sections.length === 0) return ['No entries changed.'];
  return sections.flatMap(([title, lines]) => [`${title} (${lines.length}):`, ...lines.map((l) => `  - ${l}`)]);
}
