// The one walk of a pack's references to other entries (spec setting-format A-D10, ticket #363; One shared rule, one
// function): a kit line (with its oneOf and ifSize swaps, and a kit roll's lines), a trait list's item and spell, a
// kindred's or a class's startingItems, a pick-many member's group, a patch's match.ids, a holds line's itemId and itemRef, a
// `statBlockRef` / `itemRef` on a contents line, a treasure line or a person (ZS-T9, EB1), a route's lock's key, a shop's
// stock line's item (#2063), and a spell list's spells. The checker's stack check (scripts/pack-stack.mjs) reads it; the importer's resolving of an old
// id (A-D12) and the core-names-toolkit note below read it too. No other walk of references is written. Pure.
import { stockItemOf } from './packShops.ts';
import { partOf, readParts } from './supplementParts.ts';

/** One reference a pack makes to an entry, its own or another pack's. */
export interface PackReference {
  /** Where it sits, for a note: `startingKits: "warden-kit", line 3`. */
  at: string;
  /** The entry kind it names, as the reader keys entries: 'item', 'spell', 'group', or the kind a patch matches. */
  kind: string;
  id: string;
  /** For a group: the kind of pick many it must be. */
  groupOf?: 'classes' | 'races';
  /** A `<pack>:<id>` reference's pack. */
  pack?: string;
  /** The file part and the entry (its id, else its name) the reference sits in. */
  owner: { part: string; id: string };
  /** The path from the file's root to the reference's words, so a scan of the pack's words can pass over it. */
  path: (string | number)[];
}

type Path = (string | number)[];
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';
const label = (entry: Record<string, unknown>) => (isText(entry.id) ? entry.id.trim() : isText(entry.name) ? entry.name.trim() : '(no id)');
/** A list's objects with their own index in the list (so a path stays true when a line isn't an object). */
const objects = (value: unknown): [Record<string, unknown>, number][] =>
  Array.isArray(value) ? value.flatMap((v, i): [Record<string, unknown>, number][] => (isObject(v) ? [[v, i]] : [])) : [];
const texts = (value: unknown): [string, number][] => (Array.isArray(value) ? value.flatMap((v, i): [string, number][] => (isText(v) ? [[v.trim(), i]] : [])) : []);

/** Every reference a pack file makes, in the walk's order (kits, trait lists, kindreds, groups, patches, holds, places' and people's setting entries, keys, shops' stock, spell lists). */
export function packReferences(file: unknown): PackReference[] {
  const refs: PackReference[] = [];
  if (!isObject(file)) return refs;
  const push = (owner: PackReference['owner'], at: string, kind: string, id: string, path: Path, extra: Partial<PackReference> = {}) =>
    refs.push({ at, kind, id, owner, path, ...extra });

  const gear = (owner: PackReference['owner'], at: string, line: unknown, path: Path, own: boolean) => {
    if (!isObject(line)) return;
    if (isText(line.itemId)) push(owner, at, 'item', line.itemId.trim(), [...path, 'itemId']);
    if (own) for (const [id, j] of texts(line.oneOf)) push(owner, `${at}, oneOf`, 'item', id, [...path, 'oneOf', j]);
    if (isObject(line.ifSize))
      for (const [size, swap] of Object.entries(line.ifSize)) if (isObject(swap) && isText(swap.itemId)) push(owner, `${at}, ifSize`, 'item', swap.itemId.trim(), [...path, 'ifSize', size, 'itemId']);
  };

  for (const [kit, k] of objects(file.startingKits)) {
    const owner = { part: 'startingKits', id: label(kit) };
    const where = `startingKits: "${label(kit)}"`;
    if (Array.isArray(kit.items)) kit.items.forEach((line, i) => gear(owner, `${where}, line ${i + 1}`, line, ['startingKits', k, 'items', i], true));
    for (const [roll, r] of objects(kit.rolls))
      for (const [row, w] of objects(roll.rows))
        if (Array.isArray(row.items))
          row.items.forEach((line, i) => gear(owner, `${where}, roll ${r + 1}, row ${w + 1}, line ${i + 1}`, line, ['startingKits', k, 'rolls', r, 'rows', w, 'items', i], false));
  }
  for (const [list, l] of objects(file.traitLists)) {
    const owner = { part: 'traitLists', id: label(list) };
    for (const [entry, e] of objects(list.entries)) {
      const where = `traitLists: "${label(list)}", "${label(entry)}"`;
      const base: Path = ['traitLists', l, 'entries', e];
      if (Array.isArray(entry.items)) entry.items.forEach((line, i) => gear(owner, `${where}, item ${i + 1}`, line, [...base, 'items', i], false));
      for (const [ability, a] of objects(entry.abilities))
        if (isText(ability.spellId)) push(owner, `${where}, ability "${String(ability.name)}"`, 'spell', ability.spellId.trim(), [...base, 'abilities', a, 'spellId']);
    }
  }
  for (const [race, r] of objects(file.races))
    for (const [id, j] of texts(race.startingItems)) push({ part: 'races', id: label(race) }, `races: "${label(race)}": startingItems`, 'item', id, ['races', r, 'startingItems', j]);
  for (const [klass, c] of objects(file.classes)) {
    // A class's own things (#2674), those an option's choice brings included: ids, or lines as a kit's.
    const given = (value: unknown, at: string, path: Path) => {
      for (const [id, j] of texts(value)) push({ part: 'classes', id: label(klass) }, at, 'item', id, [...path, j]);
      for (const [line, j] of objects(value)) gear({ part: 'classes', id: label(klass) }, `${at}, line ${j + 1}`, line, [...path, j], true);
    };
    const where = `classes: "${label(klass)}"`;
    given(klass.startingItems, `${where}: startingItems`, ['classes', c, 'startingItems']);
    for (const [choice, over] of Object.entries(isObject(klass.byOption) ? klass.byOption : {}))
      if (isObject(over)) given(over.startingItems, `${where}: byOption "${choice}", startingItems`, ['classes', c, 'byOption', choice, 'startingItems']);
  }
  for (const part of ['classes', 'races'] as const)
    for (const [entry, e] of objects(file[part]))
      if (isText(entry.group)) push({ part, id: label(entry) }, `${part}: "${label(entry)}": group`, 'group', entry.group.trim(), [part, e, 'group'], { groupOf: part });
  for (const [patch, p] of objects(file.patches)) {
    const match = patch.match;
    if (!isObject(match) || !isText(match.kind)) continue;
    for (const [id, j] of texts(match.ids)) push({ part: 'patches', id: label(patch) }, `patches: "${label(patch)}": match.ids`, match.kind.trim(), id, ['patches', p, 'match', 'ids', j]);
  }
  for (const [person, n] of objects(file.npcs)) {
    const owner = { part: 'npcs', id: label(person) };
    for (const [line, i] of objects(person.holds)) {
      const at = `npcs: "${label(person)}": holds line ${i + 1}`;
      if (isText(line.itemId)) push(owner, at, 'item', line.itemId.trim(), ['npcs', n, 'holds', i, 'itemId']);
      else if (isText(line.itemRef)) {
        const ref = line.itemRef.trim();
        const colon = ref.indexOf(':');
        const path: Path = ['npcs', n, 'holds', i, 'itemRef'];
        if (colon < 0) push(owner, at, 'item', ref, path);
        else push(owner, at, 'item', ref.slice(colon + 1).trim(), path, { pack: ref.slice(0, colon).trim() });
      }
    }
  }
  // A setting entry named from a place's contents line, a person or a treasure line (07 ZS-T9, G-277; EB1, #798), and a
  // route's key (`locked.keyItemId`, G-173): the stack check names one no pack of the stack has.
  const named = (owner: PackReference['owner'], at: string, kind: string, value: unknown, path: Path) => {
    if (!isText(value)) return;
    const ref = value.trim();
    const colon = ref.indexOf(':');
    if (colon < 0) push(owner, at, kind, ref, path);
    else if (ref.slice(colon + 1).trim()) push(owner, at, kind, ref.slice(colon + 1).trim(), path, { pack: ref.slice(0, colon).trim() });
  };
  const settingRefs = (owner: PackReference['owner'], at: string, line: Record<string, unknown>, path: Path) => {
    named(owner, at, 'statBlock', line.statBlockRef, [...path, 'statBlockRef']);
    named(owner, at, 'item', line.itemRef, [...path, 'itemRef']);
  };
  for (const [place, p] of objects(file.locations)) {
    const owner = { part: 'locations', id: label(place) };
    for (const [line, i] of objects(place.contents)) settingRefs(owner, `locations: "${label(place)}": contents line ${i + 1}`, line, ['locations', p, 'contents', i]);
    for (const [line, i] of objects(place.treasure)) settingRefs(owner, `locations: "${label(place)}": treasure line ${i + 1}`, line, ['locations', p, 'treasure', i]);
  }
  for (const [person, n] of objects(file.npcs)) settingRefs({ part: 'npcs', id: label(person) }, `npcs: "${label(person)}"`, person, ['npcs', n]);
  for (const [route, r] of objects(file.routes))
    if (isObject(route.locked) && isText(route.locked.keyItemId))
      push({ part: 'routes', id: label(route) }, `routes: "${label(route)}": locked.keyItemId`, 'item', route.locked.keyItemId.trim(), ['routes', r, 'locked', 'keyItemId']);
  for (const [shop, s] of objects(file.shops))
    for (const [line, i] of objects(shop.stock)) {
      const item = stockItemOf(line);
      if (item) push({ part: 'shops', id: label(shop) }, `shops: "${label(shop)}": stock line ${i + 1}`, 'item', item.id, ['shops', s, 'stock', i, item.field], item.pack ? { pack: item.pack } : {});
    }
  // A merchant's trades and service lines name items as a stock line does (#2242).
  for (const [shop, s] of objects(file.shops)) {
    const line = (at: string, entry: Record<string, unknown>, path: Path) => {
      const item = stockItemOf(entry);
      if (item) push({ part: 'shops', id: label(shop) }, `shops: "${label(shop)}": ${at}`, 'item', item.id, ['shops', s, ...path, item.field], item.pack ? { pack: item.pack } : {});
    };
    for (const [trade, t] of objects(shop.trades)) for (const [good, g] of objects(trade.goods)) line(`trade "${label(trade)}", goods line ${g + 1}`, good, ['trades', t, 'goods', g]);
    for (const [service, v] of objects(shop.services)) line(`service "${label(service)}"`, service, ['services', v]);
  }
  for (const [list, l] of objects(file.spellLists))
    for (const [level, v] of objects(list.levels))
      for (const [id, j] of texts(level.spells))
        push({ part: 'spellLists', id: label(list) }, `spellLists: "${label(list)}": level ${String(level.level ?? v + 1)}`, 'spell', id, ['spellLists', l, 'levels', v, 'spells', j]);
  return refs;
}

/** The file part each entry kind a reference names lives in. A group is a `groups` entry. */
const PART_OF_KIND: Record<string, string> = { item: 'items', spell: 'spells', group: 'groups', class: 'classes', race: 'races', statBlock: 'statBlocks', table: 'tables', option: 'options' };

/**
 * The checker's note on a core entry naming a toolkit entry of its own pack (A-D17, lb-14): an entry in a rules part (or
 * in no part) whose reference reaches an entry in a toolkit part, which switching the toolkit off would leave naming
 * nothing. A pack without parts is never noted; a reference to another pack is passed over.
 */
export function coreNamesToolkitNotes(file: unknown): string[] {
  if (!isObject(file) || file.parts === undefined) return [];
  const toolkit = new Map(readParts(file.parts).parts.filter((p) => p.kind === 'toolkit').map((p) => [p.id, p]));
  if (toolkit.size === 0) return [];
  const gated = new Set(readParts(file.parts).parts.filter((p) => p.kind !== 'rules').map((p) => p.id));
  const ownId = isObject(file.meta) && isText(file.meta.id) ? file.meta.id.trim() : '';
  const partOfEntry = (part: string, id: string) => {
    const entry = objects(file[part]).find(([e]) => label(e) === id)?.[0];
    return entry ? partOf(entry) : '';
  };
  const notes: string[] = [];
  for (const ref of packReferences(file)) {
    if (ref.pack && ref.pack !== ownId) continue;
    if (gated.has(partOfEntry(ref.owner.part, ref.owner.id))) continue;
    const targetPart = PART_OF_KIND[ref.kind];
    const target = targetPart ? toolkit.get(partOfEntry(targetPart, ref.id)) : undefined;
    if (!target) continue;
    notes.push(`${ref.at} names ${ref.kind} "${ref.id}" of the toolkit part "${target.name}"; with the toolkit switched off it would name nothing. Move the ${ref.kind} to a rules part, or the entry into the toolkit (lb-14).`);
  }
  return notes;
}
