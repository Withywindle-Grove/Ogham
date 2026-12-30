// The pack checker's notes on a choice at set levels that can never be asked or kept (#2610; 07, "Picks at set later
// levels", ZS-F5): a trait list with `atLevels`, and the sheet field that takes its picks (`from`).
//   traitAskNotes       one file: a field with `atCreation: false` on such a list (creation never asks it, not even for a
//                       character made at a later level), and such a list that no sheet field takes (creation doesn't ask
//                       it; level-up does, and the pick doesn't reach the sheet).
//   traitAskStackNotes  the same across a stack: a list whose field is in another pack. A pack that `requires` another is
//                       checked for the second here only, since the field may be in the pack below.
// Notes only: the exit code stays. A `{race}` in a field's `from` takes each list its pattern fits, as the app reads it
// (src/modules/characters/traitLists.ts, `ownedByTraitList`).
//
// Used by scripts/pack-level-up.mjs and scripts/pack-stack-report.mjs; tested in scripts/pack-trait-asks.test.mjs.
import { traitListLevelsOf } from '../src/modules/library/levelUpRules.ts';
import { requiresOf } from './pack-stack.mjs';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const entriesOf = (file, part) => (isObject(file) && Array.isArray(file[part]) ? file[part].filter(isObject) : []);
const label = (entry) => entry.label ?? entry.name ?? entry.key ?? entry.id ?? '(no id)';

/** The trait lists with picks at set levels, by the ids they go by (an id one `replaces` too). */
const leveledLists = (file) =>
  entriesOf(file, 'traitLists')
    .filter((t) => isText(t.id) && traitListLevelsOf(t) !== null)
    .map((t) => ({ id: t.id.trim(), ids: [t.id, ...[t.replaces].flat()].filter(isText).map((id) => id.trim()) }));

/** The sheet fields that take a list, each with its layout's id. */
const listFields = (file) =>
  entriesOf(file, 'fieldTemplates').flatMap((template) => (Array.isArray(template.fields) ? template.fields : []).filter((f) => isObject(f) && isText(f.from)).map((field) => ({ template: template.id ?? label(template), field })));

/** Whether a field's `from` names the list, by one of its ids or as a `{race}` pattern. */
function takes(field, list) {
  const from = field.from.trim();
  if (!from.includes('{race}')) return list.ids.includes(from);
  const [before, after] = from.split('{race}', 2);
  return list.ids.some((id) => id.length > before.length + after.length && id.startsWith(before) && id.endsWith(after));
}

const neverAsked = (at, { template, field }, list) =>
  `${at}fieldTemplates: "${template}": field "${label(field)}" has atCreation: false, and its trait list "${list.id}" has atLevels: creation never asks the list, not even for a character made at a later level. Take atCreation out: the levels already hide the step below the first one.`;
const notKept = (at, list, where) =>
  `${at}traitLists: "${list.id}" has atLevels, and no sheet field ${where} takes it: creation doesn't ask it, and a pick at level-up doesn't reach the sheet. Add a field with from: "${list.id}" to the sheet layout (fieldTemplates).`;

/** One file's notes. */
export function traitAskNotes(file) {
  const fields = listFields(file);
  const alone = requiresOf(file).length === 0;
  return leveledLists(file).flatMap((list) => {
    const taking = fields.filter(({ field }) => takes(field, list));
    if (taking.length === 0) return alone ? [notKept('', list, 'of this pack')] : [];
    return taking.filter(({ field }) => field.atCreation === false).map((f) => neverAsked('', f, list));
  });
}

/** The stack's notes: what one file alone doesn't say. */
export function traitAskStackNotes(packs) {
  return packs.flatMap((pack) =>
    leveledLists(pack.file).flatMap((list) => {
      const taking = packs.flatMap((p) => listFields(p.file).filter(({ field }) => takes(field, list)).map((f) => ({ ...f, pack: p })));
      if (taking.length === 0) return requiresOf(pack.file).length > 0 ? [notKept(`${pack.name}, `, list, 'of this stack')] : [];
      return taking.filter((f) => f.pack !== pack && f.field.atCreation === false).map((f) => neverAsked(`${f.pack.name}, `, f, list));
    }),
  );
}
