// The checker's stack (spec supplement-format, "The checker", `--stack`; ticket #306; the loop 7 rulings' pain items T4,
// T5, T7, T9). `npm run pack:check -- --stack setting zine overlay` reads the packs lowest first, as a campaign holds
// them, and adds to the run's own per-file and together checks:
//   stackOrderNotes      (T4)  a pack's `meta.requires` missing from the stack, or named after it
//   stackWins            (T4)  the entries a later pack wins over an earlier one (resolveStack, the app's own order)
//   stackReferences      (T5)  a kit line, a trait-list entry's item or spell, a kindred's startingItems and a pick-many
//                              member's group, each resolved in its own pack, then across the stack; the ones found only
//                              across are counted, the ones found nowhere named. (Patches, `holds`, uncommon spells'
//                              lists and option gates across packs are the together checks' own, which run on a stack too.)
//   pinnedCopyNotes      (T7)  an entry `pinnedFrom` a pack in the stack, compared field by field with its source there
//   sharedPartNotes      (#340) a part id two packs of the stack both have: a campaign keeps each pack's parts apart (its
//                              own link stores what it allows), so they switch separately; the note says so, for the GM's sake
//   sharedGroupNotes     (#341) a group id two packs of the stack both have, each with its mode: each pack's group gates its
//                              own members only, by its own mode and `of` (one gate per pack, campaignAllowed.ts gateOf)
// tableRowErrors (T9) runs on every pack the checker reads, stack or not: a table whose rows the app can't all show, named
// by pack and table id (an error: it was the real-pack test in src/app/tableRowShapes.test.tsx, which failed every commit).
// Notes never change the exit code; table errors do. Used by scripts/check-pack.mjs; tested in scripts/pack-stack.test.mjs.
import { readTable, rowText } from '../src/modules/expedition/tables.ts';
import { resolveStack } from '../src/modules/library/stack.ts';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const listOf = (file, part) => (isObject(file) && Array.isArray(file[part]) ? file[part].filter(isObject) : []);
const idOf = (entry) => (isText(entry.id) ? entry.id.trim() : '');
const label = (entry) => idOf(entry) || (isText(entry.name) ? entry.name.trim() : '(no id)');
/** A pack's id in the stack: its meta.id, else its name. packs: [{ name, entries, file }] in stack order, lowest first. */
export const packIdOf = (pack) => (isText(pack.file?.meta?.id) ? pack.file.meta.id.trim() : pack.name);
const requiresOf = (file) => (Array.isArray(file?.meta?.requires) ? file.meta.requires.map((r) => (typeof r === 'string' ? r : r?.packId)).filter(isText).map((r) => r.trim()) : []);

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

/** Every reference of a pack the stack can resolve: [{ at, kind, id }], kind 'item', 'spell' or 'group:<classes|races>'. */
function referencesOf(file) {
  const refs = [];
  const gear = (at, line, own) => {
    if (!isObject(line)) return;
    if (isText(line.itemId)) refs.push({ at, kind: 'item', id: line.itemId.trim() });
    if (own && Array.isArray(line.oneOf)) for (const id of line.oneOf.filter(isText)) refs.push({ at: `${at}, oneOf`, kind: 'item', id: id.trim() });
    if (isObject(line.ifSize)) for (const swap of Object.values(line.ifSize)) if (isObject(swap) && isText(swap.itemId)) refs.push({ at: `${at}, ifSize`, kind: 'item', id: swap.itemId.trim() });
  };
  for (const kit of listOf(file, 'startingKits')) {
    const where = `startingKits: "${label(kit)}"`;
    (Array.isArray(kit.items) ? kit.items : []).forEach((line, i) => gear(`${where}, line ${i + 1}`, line, true));
    listOf(kit, 'rolls').forEach((roll, r) => listOf(roll, 'rows').forEach((row, w) => (Array.isArray(row.items) ? row.items : []).forEach((line, i) => gear(`${where}, roll ${r + 1}, row ${w + 1}, line ${i + 1}`, line, false))));
  }
  for (const list of listOf(file, 'traitLists')) {
    for (const entry of listOf(list, 'entries')) {
      const where = `traitLists: "${label(list)}", "${label(entry)}"`;
      (Array.isArray(entry.items) ? entry.items : []).forEach((line, i) => gear(`${where}, item ${i + 1}`, line, false));
      for (const ability of listOf(entry, 'abilities')) if (isText(ability.spellId)) refs.push({ at: `${where}, ability "${ability.name}"`, kind: 'spell', id: ability.spellId.trim() });
    }
  }
  for (const race of listOf(file, 'races')) {
    if (Array.isArray(race.startingItems)) for (const id of race.startingItems.filter(isText)) refs.push({ at: `races: "${label(race)}": startingItems`, kind: 'item', id: id.trim() });
  }
  for (const part of ['classes', 'races']) {
    for (const entry of listOf(file, part)) if (isText(entry.group)) refs.push({ at: `${part}: "${label(entry)}": group`, kind: `group:${part}`, id: entry.group.trim() });
  }
  return refs;
}

/** The ids a pack offers for each reference kind; a group is offered when it is a pick many of that kind. */
function offeredBy(file) {
  const ids = (part) => new Set(listOf(file, part).map(idOf).filter(Boolean));
  const pickMany = (of) => new Set(listOf(file, 'groups').filter((g) => g.mode === 'pickMany' && g.of === of).map(idOf).filter(Boolean));
  return { item: ids('items'), spell: ids('spells'), 'group:classes': pickMany('classes'), 'group:races': pickMany('races'), groups: ids('groups') };
}

const KIND_WORDS = { item: 'an item', spell: 'a spell', 'group:classes': 'a pick many of classes', 'group:races': 'a pick many of races' };

/**
 * T5: each pack's references, own pack first, then the rest of the stack. `across`: per pair, how many resolved only in
 * another pack ("Mire zine → Fen setting: 2"); `missing`: each found in no pack of the stack, named. A class or kindred
 * naming a group its own pack has (of any mode) is its own pack's business (the reader's group notes).
 */
export function stackReferences(packs) {
  const offers = packs.map((p) => offeredBy(p.file));
  const across = new Map();
  const missing = [];
  packs.forEach((pack, i) => {
    for (const ref of referencesOf(pack.file)) {
      if (offers[i][ref.kind].has(ref.id) || (ref.kind.startsWith('group:') && offers[i].groups.has(ref.id))) continue;
      const other = packs.findIndex((_, j) => j !== i && offers[j][ref.kind].has(ref.id));
      if (other === -1) {
        missing.push(`${pack.name}, ${ref.at}: names "${ref.id}", which is ${KIND_WORDS[ref.kind]} in no pack of this stack.`);
        continue;
      }
      const key = `${pack.name} → ${packs[other].name}`;
      across.set(key, (across.get(key) ?? 0) + 1);
    }
  });
  return { across: [...across].map(([pair, n]) => `${pair}: ${n}`), missing };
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
