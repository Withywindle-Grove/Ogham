// The checker's stack (spec supplement-format, "The checker", `--stack`; ticket #306; the loop 7 rulings' pain items T4,
// T5, T7, T9). `npm run pack:check -- --stack setting zine overlay` reads the packs lowest first, as a campaign holds
// them, and adds to the run's own per-file and together checks:
//   stackOrderNotes      (T4)  a pack's `meta.requires` missing from the stack, or named after it
//   stackWins            (T4)  the entries a later pack wins over an earlier one (resolveStack, the app's own order)
//   stackReferences      (T5)  every reference the one walk finds (packReferences, A-D10, #363: kit lines, trait lists,
//                              startingItems, pick-many groups, patches' match.ids, holds lines, spell lists), each
//                              resolved in its own pack, then across the stack (an old id another pack replaces counts
//                              there); the ones found only across are counted, the ones found nowhere named, and a
//                              pick-many member whose group is another pack's is a not-gated warning (#451), one of a
//                              pack it requires is listed as read through requires (ZS-S4, #587). (Uncommon
//                              spells' lists and option gates across packs are the together checks' own.)
//   oldIdUses       (A-D11)   each other pack's use of an id an entry `replaces`: a reference (a warning) or words (a note)
//   pinnedCopyNotes      (T7)  an entry `pinnedFrom` a pack in the stack, compared field by field with its source there
//   sharedPartNotes      (#340) a part id two packs of the stack both have: a campaign keeps each pack's parts apart (its
//                              own link stores what it allows), so they switch separately; the note says so, for the GM's sake
//   sharedGroupNotes     (#341) a group id two packs of the stack both have, each with its mode: each pack's group gates its
//                              own members only, by its own mode and `of` (one gate per pack, campaignAllowed.ts gateOf)
// tableRowErrors (T9) runs on every pack the checker reads, stack or not: a table whose rows the app can't all show, named
// by pack and table id (an error: it was the real-pack test in src/app/tableRowShapes.test.tsx, which failed every commit).
// Notes never change the exit code; table errors do. Used by scripts/check-pack.mjs; tested in scripts/pack-stack.test.mjs.
import { readTable, rowText } from '../src/modules/expedition/tables.ts';
import { PACK_PARTS } from '../src/modules/library/packFile.ts';
import { packReferences } from '../src/modules/library/packReferences.ts';
import { replacedBy } from '../src/modules/library/replaces.ts';
import { resolveStack } from '../src/modules/library/stack.ts';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const listOf = (file, part) => (isObject(file) && Array.isArray(file[part]) ? file[part].filter(isObject) : []);
const idOf = (entry) => (isText(entry.id) ? entry.id.trim() : '');
const label = (entry) => idOf(entry) || (isText(entry.name) ? entry.name.trim() : '(no id)');
/** A pack's id in the stack: its meta.id, else its name. packs: [{ name, entries, file }] in stack order, lowest first. */
export const packIdOf = (pack) => (isText(pack.file?.meta?.id) ? pack.file.meta.id.trim() : pack.name);
/** The pack ids a file's `meta.requires` names (`[{ packId }]` or ids). */
export const requiresOf = (file) => (Array.isArray(file?.meta?.requires) ? file.meta.requires.map((r) => (typeof r === 'string' ? r : r?.packId)).filter(isText).map((r) => r.trim()) : []);

/** T4: each `meta.requires` that isn't in the stack, or comes after the pack needing it (a campaign attaches it first). */
export function stackOrderNotes(packs) {
  const ids = packs.map(packIdOf);
  return packs.flatMap((pack, i) =>
    requiresOf(pack.file).flatMap((id) => {
      const at = ids.indexOf(id);
      if (at === -1) return [`${pack.name} requires "${id}", which isn't in this stack; name its file before this one.`];
      if (at > i) return [`${pack.name} requires ${packs[at].name}, which comes after it here; a stack is read lowest first, so name it before.`];
      return [];
    }),
  );
}

/** T4: per later pack, the entries it wins over an earlier one, as the app's stack resolves them (the later pack is higher). */
export function stackWins(packs) {
  const links = packs.map((pack, i) => ({ id: `link-${i}`, packId: packIdOf(pack), name: pack.name, priority: i + 1, kind: pack.file?.meta?.kind ?? 'setting', overrides: {} }));
  const entries = packs.flatMap((pack) => pack.entries.map((e) => ({ ...e, packId: packIdOf(pack) })));
  const nameOf = new Map(packs.map((p) => [packIdOf(p), p.name]));
  const pairs = new Map();
  for (const entry of resolveStack(entries, links)) {
    for (const lost of entry.alsoIn) {
      const key = `${nameOf.get(entry.packId)} over ${nameOf.get(lost)}`;
      pairs.set(key, [...(pairs.get(key) ?? []), `${entry.kind} "${entry.packEntryId}"`]);
    }
  }
  return [...pairs].map(([pair, won]) => `${pair}: ${won.length} (${won.slice(0, 5).join(', ')}${won.length > 5 ? `, and ${won.length - 5} more` : ''})`);
}

/** The ids a pack offers for each entry kind (PACK_PARTS); a group named by a class or kindred must be a pick many of it. */
function offeredBy(file) {
  const offers = new Map();
  for (const [part, kind] of Object.entries(PACK_PARTS)) offers.set(kind, new Set(listOf(file, part).map(idOf).filter(Boolean)));
  const pickMany = (of) => new Set(listOf(file, 'groups').filter((g) => g.mode === 'pickMany' && g.of === of).map(idOf).filter(Boolean));
  return { has: (kind, id) => offers.get(kind)?.has(id) ?? false, pickMany: { classes: pickMany('classes'), races: pickMany('races') }, groups: new Set(listOf(file, 'groups').map(idOf).filter(Boolean)) };
}

/** Whether a pack offers what a reference names: a group across packs must be a pick many of the right kind. */
const offersRef = (offer, ref, own) => (ref.groupOf ? (own ? offer.groups.has(ref.id) : offer.pickMany[ref.groupOf].has(ref.id)) : offer.has(ref.kind, ref.id));

const KIND_WORDS = { item: 'an item', spell: 'a spell', class: 'a class', race: 'a kindred', statBlock: 'a stat block', table: 'a table', option: 'an option' };
const kindWords = (ref) => (ref.groupOf ? `a pick many of ${ref.groupOf}` : (KIND_WORDS[ref.kind] ?? `an entry of kind ${ref.kind}`));
/** Each pack's renames: "<kind>/<old id>" to the entry that replaces it (#305's replacedBy, refusals left out). */
const renamesOf = (packs) => packs.map((p) => replacedBy(p.entries ?? []));

/**
 * T5: each pack's references (the one walk, packReferences: A-D10), own pack first, then the rest of the stack. `across`:
 * per pair, how many resolved only in another pack ("Mire zine → Fen setting: 2"), an old id another pack's entry
 * `replaces` counted there (the app resolves it, A-D12; oldIdUses names it); `missing`: each found in no pack of the
 * stack, named. A class or kindred naming a group its own pack has (of any mode) is its own pack's business. `notGated`
 * (#451, sitting C of supplement-switches, item 20): a class or kindred naming another pack's pick-many group, a warning
 * in place of the count; it stays ungated, since a campaign gates a group's members in its own pack only (gateOf).
 * `throughRequires` (ZS-S4, #587): a class or kindred naming a pick-many group of a pack its own `requires` names; the
 * format allows it, so it is listed, not warned, and the line says the pick lists don't read it yet.
 */
export function stackReferences(packs) {
  const offers = packs.map((p) => offeredBy(p.file));
  const renames = renamesOf(packs);
  const across = new Map();
  const missing = [];
  const notGated = [];
  const throughRequires = [];
  packs.forEach((pack, i) => {
    for (const ref of packReferences(pack.file)) {
      const ownNamed = !ref.pack || ref.pack === packIdOf(pack);
      if (ownNamed && (offersRef(offers[i], ref, true) || renames[i].has(`${ref.kind}/${ref.id}`))) continue;
      let other = packs.findIndex((_, j) => j !== i && offersRef(offers[j], ref, false));
      if (other === -1) other = packs.findIndex((_, j) => j !== i && renames[j].has(`${ref.kind}/${ref.id}`));
      if (other === -1) {
        missing.push(`${pack.name}, ${ref.at}: names "${ref.id}", which is ${kindWords(ref)} in no pack of this stack.`);
        continue;
      }
      // ZS-S4: a group of a pack this one requires resolves through `requires`; listed, since the pick lists don't read it yet.
      const required = ref.groupOf ? packs.findIndex((p, j) => j !== i && requiresOf(pack.file).includes(packIdOf(p)) && offersRef(offers[j], ref, false)) : -1;
      if (required !== -1) {
        throughRequires.push(
          `${pack.name}, ${ref.at}: names "${ref.id}", ${kindWords(ref)} in ${packs[required].name}, which it requires (ZS-S4); the app's pick lists don't read another pack's group yet, so this ${ref.groupOf === 'races' ? 'kindred' : 'class'} is offered ungated until they do (11, step 4).`,
        );
        continue;
      }
      if (ref.groupOf && offersRef(offers[other], ref, false)) {
        notGated.push(
          `${pack.name}, ${ref.at}: names "${ref.id}", ${kindWords(ref)} in ${packs[other].name}: a campaign gates a group's members in its own pack only, so this ${ref.groupOf === 'races' ? 'kindred' : 'class'} is not gated and stays offered whatever is picked there.`,
        );
        continue;
      }
      const key = `${pack.name} → ${packs[other].name}`;
      across.set(key, (across.get(key) ?? 0) + 1);
    }
  });
  return { across: [...across].map(([pair, n]) => `${pair}: ${n}`), missing, notGated, throughRequires };
}

/** #340: each part id that two or more packs of the stack both have. Notes only: a part is keyed by its pack and its id, so they switch apart. */
export function sharedPartNotes(packs) {
  const holders = new Map();
  for (const pack of packs) {
    for (const id of new Set(listOf(pack.file, 'parts').map(idOf).filter(Boolean))) holders.set(id, [...(holders.get(id) ?? []), pack.name]);
  }
  return [...holders]
    .filter(([, names]) => names.length > 1)
    .map(([id, names]) => `part "${id}" is in ${names.join(' and ')}: a campaign keeps each pack's parts apart, so each switches on its own; give them different ids if you want them told apart here.`);
}

/** A group's mode in words, as the note names it. */
const modeWords = (group) => (group.mode === 'pickOne' ? 'pick one' : group.mode === 'pickMany' && isText(group.of) ? `pick many of ${group.of}` : 'a plain group');

/** #341: each group id that two or more packs of the stack both have, with each pack's mode. Notes only: a group is keyed by its pack and its id, so each gates its own members. */
export function sharedGroupNotes(packs) {
  const holders = new Map();
  for (const pack of packs) {
    const seen = new Set();
    for (const group of listOf(pack.file, 'groups')) {
      const id = idOf(group);
      if (!id || seen.has(id)) continue;
      seen.add(id);
      holders.set(id, [...(holders.get(id) ?? []), `${pack.name} (${modeWords(group)})`]);
    }
  }
  return [...holders]
    .filter(([, names]) => names.length > 1)
    .map(([id, names]) => `group "${id}" is in ${names.join(' and ')}: a campaign keeps each pack's groups apart, so each gates only its own pack's members; give them different ids if you want them told apart here.`);
}

/** Every string in a pack file with its path and the entry it sits in, an entry's own id and its replaces left out. */
function wordsOf(file) {
  const out = [];
  const walk = (value, path, owner) => {
    if (typeof value === 'string') out.push({ text: value, path, owner });
    else if (Array.isArray(value)) value.forEach((v, i) => walk(v, [...path, i], owner));
    else if (isObject(value))
      for (const [key, inner] of Object.entries(value)) {
        if (path.length === 2 && (key === 'id' || key === 'replaces')) continue;
        walk(inner, [...path, key], owner);
      }
  };
  if (!isObject(file)) return out;
  for (const [part, value] of Object.entries(file)) {
    if (Array.isArray(value)) value.forEach((entry, i) => isObject(entry) && walk(entry, [part, i], { part, id: label(entry) }));
    else if (isObject(value)) walk(value, [part], { part, id: '' });
  }
  return out;
}

/**
 * A-D11 (lb-10, lb-24 C-I2): for each old id an entry `replaces`, every other pack's use of it. A use the one walk finds
 * (packReferences) is a reference, a warning to move it in the same rebuild; the id as a whole word anywhere else in an
 * entry's words is text, a note listed by pack and entry. A reference already naming the new id, an id inside a longer
 * word, and a pack's own entry of that id (it names its own) are not hits.
 */
export function oldIdUses(packs) {
  const renames = renamesOf(packs);
  const offers = packs.map((p) => offeredBy(p.file));
  const references = [];
  const text = [];
  packs.forEach((pack, i) => {
    const others = renames.flatMap((map, j) => (j === i ? [] : [...map]));
    if (others.length === 0) return;
    const refs = packReferences(pack.file);
    const refPaths = new Set(refs.map((r) => JSON.stringify(r.path)));
    for (const ref of refs) {
      const ownNamed = !ref.pack || ref.pack === packIdOf(pack);
      if (ownNamed && (offersRef(offers[i], ref, true) || renames[i].has(`${ref.kind}/${ref.id}`))) continue;
      const hit = others.find(([key]) => key === `${ref.kind}/${ref.id}`);
      if (hit) references.push(`${pack.name}, ${ref.at}: names the old id "${ref.id}", now "${hit[1].packEntryId}"; move it in the same rebuild.`);
    }
    const words = wordsOf(pack.file).filter((w) => !refPaths.has(JSON.stringify(w.path)));
    for (const [key, entry] of others) {
      const old = key.slice(key.indexOf('/') + 1);
      const whole = new RegExp(`(?<![A-Za-z0-9-])${old.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z0-9-])`);
      for (const w of words.filter((x) => whole.test(x.text))) {
        const field = w.path.slice(w.owner.id ? 2 : 1).join('.');
        const where = w.owner.id ? `${w.owner.part}: "${w.owner.id}"` : w.owner.part;
        text.push(`${pack.name}, ${where} (${field}): the words name the old id "${old}", now "${entry.packEntryId}"; read them and change them by hand if they mean the entry.`);
      }
    }
  });
  return { references, text };
}

/** A value as text with its keys in order, so two copies written in another key order compare equal. */
export const stable = (value) =>
  Array.isArray(value) ? `[${value.map(stable).join(',')}]` : isObject(value) ? `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${stable(value[k])}`).join(',')}}` : JSON.stringify(value);

/** T7: each entry `pinnedFrom` a pack in the stack whose copy there differs (the fields named) or is gone. Pinned from a pack not given: not seen. */
export function pinnedCopyNotes(packs) {
  const byId = new Map(packs.map((p) => [packIdOf(p), p]));
  const notes = [];
  for (const pack of packs) {
    if (!isObject(pack.file)) continue;
    for (const [part, list] of Object.entries(pack.file)) {
      if (!Array.isArray(list)) continue;
      for (const entry of list.filter((e) => isObject(e) && isText(e.pinnedFrom))) {
        const source = byId.get(entry.pinnedFrom.trim());
        if (!source || source === pack) continue;
        const original = listOf(source.file, part).find((e) => idOf(e) === idOf(entry));
        const at = `${pack.name}, ${part}: "${label(entry)}" is pinned from ${source.name}`;
        if (!original) {
          notes.push(`${at}, which has no ${part} entry "${label(entry)}" any more; copy it again or drop pinnedFrom.`);
          continue;
        }
        const keys = [...new Set([...Object.keys(entry), ...Object.keys(original)])].filter((k) => k !== 'pinnedFrom');
        const differ = keys.filter((k) => stable(entry[k]) !== stable(original[k]));
        if (differ.length > 0) notes.push(`${at} and differs from it in: ${differ.join(', ')}. Copy it again, or drop pinnedFrom if the change is meant.`);
      }
    }
  }
  return notes;
}

/** Every table in a pack file, wherever it sits (top-level `tables`, a rules set's, a place's): [{ table }]. */
function tablesIn(value, out = []) {
  if (Array.isArray(value)) value.forEach((v) => tablesIn(v, out));
  else if (isObject(value)) {
    for (const [key, inner] of Object.entries(value)) {
      if (key === 'tables' && Array.isArray(inner)) for (const t of inner) if (isObject(t) && Array.isArray(t.rows)) out.push(t);
      tablesIn(inner, out);
    }
  }
  return out;
}

/**
 * T9: each table whose rows don't all show words on the table screens (the one reader, rowText; a printed dash counts,
 * Francis 2026-11-05), named by pack and table id. A table with no rows is passed over.
 */
export function tableRowErrors(packName, file) {
  const errors = [];
  for (const table of tablesIn(file)) {
    const raw = table.rows.filter(isObject).length;
    if (raw === 0) continue;
    const read = readTable(String(table.id), String(table.name ?? table.id), table);
    const shown = read ? read.rows.filter((row) => rowText(read, row, null).trim() !== '').length : 0;
    if (shown !== raw) errors.push(`${packName}: tables "${String(table.id)}": ${shown} of ${raw} rows show words; the app leaves the rest out (07, tables: a row's shapes).`);
  }
  return errors;
}
