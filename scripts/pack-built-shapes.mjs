// The pack checker's notes on shapes the app already reads, so a pack uses them rather than only being allowed them
// (spec supplement-format, "The checker"; ticket #302; the loop 7 rulings' pain items F2, F9, F13):
//   abilityOptionList (F2, G-237, plf-11)   every class's, kindred's and trait-list entry's ability shown only under an
//                                            option, listed for information (as "Run by hand" is), so a typo shows
//   countNotes        (F9, G-233, dg-5)     an item whose `charges` names no `unit`: the app says "charges"
//   sourceCodeNotes   (F13, G-212)          a source written "<code> p. 8" whose code `meta.sourceTitles` doesn't name:
//                                            the app prints the code as written
//   sourceListNotes   (A-F6, #374)          a `source` list of pages holding something that isn't words
// F10 (an ability's `roll` in a form the reader doesn't take) is an error already, pack-ability-rolls.mjs (ticket #251).
// Each reads as the app reads (optionGate.ts, chargeUnit.ts, sourceTitles.ts). Notes, never errors: the exit code stays.
// Used by scripts/check-pack.mjs; tested in scripts/pack-built-shapes.test.mjs (invented packs).
import { entryOptionSpec } from '../src/modules/library/optionGate.ts';
import { readSourceTitles, titledSource } from '../src/modules/library/sourceTitles.ts';
import { gatedAbilities } from './pack-option-gates.mjs';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const label = (entry) => (isText(entry.id) ? entry.id.trim() : isText(entry.name) ? entry.name.trim() : '(no id)');
const PART = { class: 'classes', race: 'races', traitList: 'traitLists' };

/** F2: each ability an option switches, as `<part>: "<id>": ability "<name>": only with <option>`. entries: as the app's reader returns them. */
export function abilityOptionList(entries) {
  return entries.flatMap((entry) =>
    gatedAbilities(entry).flatMap(({ at, ability }) => {
      const spec = entryOptionSpec(ability);
      return spec ? [`${PART[entry.kind]}: "${entry.packEntryId}": ${at}: only with ${spec}`] : [];
    }),
  );
}

/** F9: an item with a count (`charges`) that names no `unit`; the app then says "charges" (src/core/chargeUnit.ts). A unit that isn't words is pack-ruled-fields.mjs's warning. */
export function countNotes(file) {
  const items = isObject(file) && Array.isArray(file.items) ? file.items.filter(isObject) : [];
  return items
    .filter((item) => isObject(item.charges) && item.charges.unit === undefined)
    .map((item) => `items: "${label(item)}": charges names no unit, so the app says "charges"; give "unit" ("portion", "arrow") when it counts something else (07, items: charges).`);
}

/** Every `source` string in the file outside `meta` (one keyed by class gives each of its strings), with where it sits. */
function sourcesOf(value, at, out = [], depth = 0) {
  if (depth > 8) return out;
  if (Array.isArray(value)) value.forEach((item) => sourcesOf(item, isObject(item) && isText(item.id) ? `${at} "${item.id.trim()}"` : at, out, depth + 1));
  else if (isObject(value)) {
    for (const [key, inner] of Object.entries(value)) {
      if (depth === 0 && key === 'meta') continue;
      if (key === 'source' && typeof inner === 'string') {
        out.push({ at, source: inner });
      } else if (key === 'source' && isObject(inner)) {
        for (const s of Object.values(inner)) if (typeof s === 'string') out.push({ at, source: s });
      } else if (key === 'source' && Array.isArray(inner)) {
        // A list of pages (07 §12, A-F6): each page is a source; what isn't words is sourceListNotes' to say.
        for (const s of inner) if (typeof s === 'string') out.push({ at, source: s });
        if (inner.some((s) => typeof s !== 'string' || !s.trim())) out.push({ at, source: inner, list: true });
      } else if (typeof inner === 'object' && inner !== null) {
        sourcesOf(inner, depth === 0 ? key : at, out, depth + 1);
      }
    }
  }
  return out;
}

/** A code and a page at the start of one part of a source: "XB p. 8", "Mire, p 40", "i3: pp. 2–3". */
const CODE_AND_PAGE = /^([^\s,:;]{1,12})[\s,:]+pp?\.?\s*\d/i;

/** F13: one note per source code that `meta.sourceTitles` doesn't name, with how many sources use it and the first. */
export function sourceCodeNotes(file) {
  if (!isObject(file)) return [];
  const titles = readSourceTitles(file.meta);
  // A key whose title isn't words is pack-additions.mjs's note already; it isn't said twice.
  const keys = new Set(isObject(file.meta) && isObject(file.meta.sourceTitles) ? Object.keys(file.meta.sourceTitles).map((k) => k.trim()) : []);
  const byCode = new Map();
  for (const { at, source } of sourcesOf(file, '').filter((s) => !s.list)) {
    for (const part of source.split(/;\s*/)) {
      const code = CODE_AND_PAGE.exec(part.trim())?.[1];
      if (!code || keys.has(code) || /^pp?\.?$/i.test(code) || titledSource(part, titles) !== part) continue;
      const seen = byCode.get(code) ?? { count: 0, first: `${at}: "${part.trim()}"` };
      byCode.set(code, { ...seen, count: seen.count + 1 });
    }
  }
  return [...byCode].map(
    ([code, { count, first }]) =>
      `meta.sourceTitles doesn't name the source code "${code}" (${count === 1 ? '1 source' : `${count} sources`}, the first ${first}), so the app prints it as written; add "${code}": "<the book's own title>" (07, meta.sourceTitles).`,
  );
}

/**
 * A `source` written as a list of pages (07 §12, A-F6; #374) that holds something other than words: the app shows the
 * words alone (sourceWords), so a number or a blank in the list is passed over. One note per list.
 */
export function sourceListNotes(file) {
  if (!isObject(file)) return [];
  return sourcesOf(file, '')
    .filter((s) => s.list)
    .map(({ at, source }) => {
      const odd = source.filter((page) => !isText(page));
      return `${at.trim() || 'source'}: source lists ${odd.map((page) => JSON.stringify(page)).join(', ')}, which ${odd.length === 1 ? "isn't" : "aren't"} words; write each page like "p. 12".`;
    });
}
