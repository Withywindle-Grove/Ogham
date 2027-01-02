// Two broken names only a stack shows (spec island-keep-rebuild, "Pack checker", survey notes 1 and 2; ticket #592):
//   undefinedCategoryNotes  an item whose `category` no pack of the stack defines (no rules set's `itemCategories` has
//                           it): the app shows a tidied id, and reads no `unidentified` mark from it, so a thing meant
//                           to start hidden would not. Item categories are optional (07): a stack where no pack lists
//                           any gets no note.
//   toolkitRefNotes         a reference from one pack into another pack's `toolkit` part: the GM can switch that part
//                           off, and the reference then names nothing. (A pack's own toolkit is lb-14's note.)
// A reference is read two ways: the one walk's (packReferences, A-D10) that this pack doesn't hold and another does,
// and any value written "<pack id>:<id>" naming a pack of the stack (a statBlockRef, itemRef, tableRef, classRef, a
// premade's itemRefs; ZS-T9, 07 §13), wherever it sits, as the stack's byOption check reads keys (pack-stack-names.mjs);
// its kind is read from its field's name (FIELD_PART), and only a value under another key is looked for in every list.
// Notes only: the exit code stays. Used by scripts/pack-stack-report.mjs; tested in scripts/pack-keep-shapes.test.mjs.
import { PACK_PARTS } from '../src/modules/library/packFile.ts';
import { packReferences } from '../src/modules/library/packReferences.ts';
import { partOf, readParts } from '../src/modules/library/supplementParts.ts';
import { packIdOf } from './pack-stack.mjs';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const listOf = (file, part) => (isObject(file) && Array.isArray(file[part]) ? file[part].filter(isObject) : []);
const label = (entry) => (isText(entry.id) ? entry.id.trim() : isText(entry.name) ? entry.name.trim() : '(no id)');
/** The file part each kind the one walk names lives in (PACK_PARTS read the other way). */
const PART_OF_KIND = new Map(Object.entries(PACK_PARTS).map(([part, kind]) => [kind, part]));
/** The file part a "<pack id>:<id>" value names, by the field it sits in (07 §13). */
const FIELD_PART = new Map([['statBlockRef', 'statBlocks'], ['itemRef', 'items'], ['itemRefs', 'items'], ['tableRef', 'tables'], ['alsoTableRefs', 'tables'], ['classRef', 'classes'], ['spellRef', 'spells']]);

/** Survey note 1: each item whose category no pack of the stack defines. packs: [{ name, file }], lowest first. */
export function undefinedCategoryNotes(packs) {
  const defined = new Set(
    packs.flatMap((p) => listOf(p.file, 'rulesSets').flatMap((rules) => listOf(rules, 'itemCategories').map((c) => c.id).filter(isText).map((id) => id.trim()))),
  );
  if (defined.size === 0) return [];
  return packs.flatMap((p) =>
    listOf(p.file, 'items')
      .filter((item) => isText(item.category) && !defined.has(item.category.trim()))
      .map((item) => `${p.name}, items: "${label(item)}": category "${item.category.trim()}" isn't defined by any pack of this stack (a rules set's itemCategories), so the app shows a tidied id and reads no unidentified mark from it.`),
  );
}

/** Every "<pack id>:<id>" value in a file (meta aside), with where it sits: `locations: "quay", contents.0.statBlockRef`. */
function colonValues(file, packIds) {
  const found = [];
  const walk = (value, head, steps) => {
    if (typeof value === 'string') {
      const match = /^([a-z0-9-]+):([a-z0-9-]+)$/.exec(value.trim());
      const field = steps.findLast((step) => typeof step === 'string');
      if (match && packIds.has(match[1])) found.push({ at: steps.length > 2 ? `${head}, ${steps.slice(2).join('.')}` : head, path: steps.join('.'), pack: match[1], id: match[2], part: FIELD_PART.get(field) });
    } else if (Array.isArray(value)) value.forEach((v, i) => walk(v, head, [...steps, i]));
    else if (isObject(value)) for (const [key, v] of Object.entries(value)) walk(v, head, [...steps, key]);
  };
  for (const [part, list] of Object.entries(isObject(file) ? file : {})) {
    if (part === 'meta' || !Array.isArray(list)) continue;
    list.forEach((entry, i) => walk(entry, `${part}: "${isObject(entry) ? label(entry) : `entry ${i + 1}`}"`, [part, i]));
  }
  return found;
}

/** Survey note 2: each reference from one pack into another pack's toolkit part. packs: [{ name, file }], lowest first. */
export function toolkitRefNotes(packs) {
  const byId = new Map(packs.map((p) => [packIdOf(p), p]));
  // Per pack: its toolkit parts by id, and where an entry of a kind (or of any kind) sits.
  const toolkitOf = (p) => new Map(readParts(p.file?.parts).parts.filter((part) => part.kind === 'toolkit').map((part) => [part.id, part]));
  const entryOf = (p, id, part) => (part ? listOf(p.file, part) : Object.keys(PACK_PARTS).flatMap((key) => listOf(p.file, key))).find((e) => isText(e.id) && e.id.trim() === id);
  const notes = [];
  for (const pack of packs) {
    const own = packIdOf(pack);
    const others = new Set([...byId.keys()].filter((id) => id !== own));
    const refs = [];
    for (const ref of packReferences(pack.file)) {
      const part = PART_OF_KIND.get(ref.kind);
      if (ref.pack) {
        if (others.has(ref.pack)) refs.push({ at: ref.at, path: ref.path.join('.'), pack: ref.pack, id: ref.id, part });
      } else if (part && !entryOf(pack, ref.id, part)) {
        const holder = [...others].find((id) => entryOf(byId.get(id), ref.id, part));
        if (holder) refs.push({ at: ref.at, path: ref.path.join('.'), pack: holder, id: ref.id, part });
      }
    }
    // A value the one walk read already (a holds line's itemRef) is said once, in the walk's words.
    const walked = new Set(refs.map((r) => r.path));
    refs.push(...colonValues(pack.file, others).filter((hit) => !walked.has(hit.path)));
    const said = new Set();
    for (const { at, pack: target, id, part } of refs) {
      const other = byId.get(target);
      const toolkit = toolkitOf(other).get(partOf(entryOf(other, id, part) ?? {}));
      const line = toolkit && `${pack.name}: ${at} names "${target}:${id}", in ${other.name}'s toolkit part "${toolkit.name}"; the GM can switch that part off, and then it names nothing. Carry the entry in this pack, or name one outside the toolkit.`;
      if (!line || said.has(line)) continue;
      said.add(line);
      notes.push(line);
    }
  }
  return notes;
}
