// The entries of the packs that the trial's score compares, and what each id in them names (spec
// pack-creator-test-book, TB4 step 2; #1935). A run makes its own ids, so an id is never compared as a word: it is
// followed to the thing it names, and that thing to the one it was matched with in the other build.
import { isObject, nameOf, own } from './pack-trial-score-shapes.mjs';
import { evenedOut, pagesOf } from './pack-trial-score-text.mjs';

/** The part that holds everything of a pack file outside its lists of entries: format, formatVersion, meta. */
export const PACK_PART = 'pack';

/** A pack file as the score takes it: { id, path, entries }, an entry { pack, part, id, name, pages, value, index }. */
export function packOf(file, path) {
  const id = file.meta.id;
  const lists = Object.entries(file).filter(([, value]) => Array.isArray(value) && value.length > 0 && value.every(isObject));
  const rest = Object.fromEntries(Object.entries(file).filter(([part]) => !lists.some(([list]) => list === part)));
  const entry = (part, value, index) => ({ pack: id, part, id: own(value, 'id') ?? null, name: nameOf(value), pages: pagesOf(own(value, 'source')), value, index });
  return { id, path, entries: [{ ...entry(PACK_PART, rest, 0), name: id }, ...lists.flatMap(([part, values]) => values.map((value, i) => entry(part, value, i)))] };
}

/** An entry in the report's words: its part, its name, and its key on the map or its id. */
export function labelOf(entry) {
  const key = own(entry.value, 'key');
  const ends = own(entry.value, 'from') && own(entry.value, 'to') ? `${entry.value.from} to ${entry.value.to}` : null;
  const name = entry.name ?? ends ?? entry.id ?? `number ${entry.index + 1}`;
  return `${entry.pack}, ${entry.part} "${name}"${key === undefined || key === null || key === entry.name ? '' : ` (${key})`}`;
}

/** Where a coin is defined. A coin goes by its `key`, which is an id in all but name: the pack chooses it. */
const COINS = 'rulesSets.currency';
/** Whether a field names the thing that it stands on. `part`: the part and the path of that thing. */
export const isIdField = (field, part) => field === 'id' || (field === 'key' && part === COINS);

const RULES_OF_A_PLACE = 'locations.rules';
const ROWS_OF_A_PLACE = 'locations.gm.text.blocks';
/** What each field that holds an id points at; null: any kind. A field ending in Id, Ids, Ref or Refs is one too. */
const POINTS_AT = new Map(
  Object.entries({
    items: ['itemId', 'itemRef', 'itemRefs', 'keyItemId', 'item'],
    statBlocks: ['statBlockId', 'statBlockRef', 'fight'],
    tables: ['tableId', 'tableRef', 'tableChoices', 'encounterTableId'],
    npcs: ['npcId', 'giverNpcId', 'npc', 'memberIds'],
    images: ['imageId', 'mapId', 'playerVersionId'],
    locations: ['locationId', 'locationIds', 'parentId', 'arrivalId', 'placeId', 'opensAfter', 'through', 'givenAt', 'from', 'to'],
    lightTypes: ['lightTypeId'],
    [RULES_OF_A_PLACE]: ['rule'],
    [ROWS_OF_A_PLACE]: ['row'],
  }).flatMap(([part, fields]) => fields.map((field) => [field, part])),
).set('pointsTo', null);
/** Names of a pack, not of an entry: the owner gives a pack's id, so it is compared as a word. */
const PACK_IDS = new Set(['packId']);
/** The kind word of a link inside a text (07, Links), as the part it points at. */
const LINK_KINDS = new Map([['place', 'locations'], ['npc', 'npcs'], ['item', 'items'], ['table', 'tables'], ['statBlock', 'statBlocks'], ['spell', 'spells'], ['adventureHook', 'adventureHooks']]);

export const isLinkField = (field) => POINTS_AT.has(field) || (/(Id|Ids|Ref|Refs)$/.test(field) && !PACK_IDS.has(field));

/** Every thing with an id in one build's packs: the entries, and what sits inside them. */
function thingsOf(packs) {
  const byId = new Map();
  const byValue = new Map();
  const add = (value, part, entry) => {
    if (Array.isArray(value)) for (const member of value) add(member, part, entry);
    if (!isObject(value)) return;
    const id = own(value, part === COINS ? 'key' : 'id');
    if (typeof id === 'string') {
      const thing = { id, part, entry, name: nameOf(value) };
      byId.set(id, [...(byId.get(id) ?? []), thing]);
      byValue.set(value, thing);
    }
    for (const [field, inner] of Object.entries(value)) add(inner, `${part}.${field}`, entry);
  };
  for (const pack of packs) for (const entry of pack.entries) add(entry.value, entry.part, entry);
  /** The things an id names, seen from an entry: in that entry first, then in its pack, then in any pack. */
  const named = (text, entry, part) => {
    const [, pack, id] = /^([^:]+):(.+)$/.exec(text) ?? [null, null, text];
    const all = (byId.get(id) ?? []).filter((thing) => (part === null || thing.part === part) && (pack === null || thing.entry.pack === pack));
    for (const near of [(thing) => thing.entry === entry, (thing) => thing.entry.pack === entry?.pack]) if (all.some(near)) return all.filter(near);
    return all;
  };
  return { byValue, named };
}

/** Which thing of the built packs is which thing of the right packs, and so whether two ids name the same thing. */
export function linksBetween(keyPacks, builtPacks) {
  const right = thingsOf(keyPacks);
  const built = thingsOf(builtPacks);
  const matched = new Map();
  const same = (keyThings, builtThings) => builtThings.some((thing) => keyThings.includes(matched.get(thing)));

  /** Two ids: right when they name the same thing. An id that names nothing in the right packs is only a word. */
  const sameId = (keyId, builtId, at, part) => {
    const keyThings = right.named(keyId, at.key, part);
    return keyThings.length > 0 ? same(keyThings, built.named(builtId, at.built, part)) : evenedOut(keyId) === evenedOut(builtId);
  };
  return {
    /** Two members or entries were matched: their ids now name the same thing. */
    match: (keyValue, builtValue) => {
      if (right.byValue.has(keyValue) && built.byValue.has(builtValue)) matched.set(built.byValue.get(builtValue), right.byValue.get(keyValue));
    },
    /** Two values of a field that holds an id. */
    sameLink: (field, keyId, builtId, at) => sameId(keyId, builtId, at, POINTS_AT.get(field) ?? null),
    /** A link inside a text, against one inside the other text. */
    sameTextLink: (a, b, at) => evenedOut(a.kind) === evenedOut(b.kind) && sameId(a.id, b.id, at, LINK_KINDS.get(a.kind) ?? null),
    /** Two words that are the ids of one thing, in a field this file does not know as a link ("category": "coats"). */
    sameThing: (keyWord, builtWord, at) => same(right.named(keyWord, at.key, null), built.named(builtWord, at.built, null)),
    /** The name of a field of the right packs that a build's field stands for, where fields are named by an id (coins). */
    fieldFor: (keyFields, builtField, at) =>
      built.named(builtField, at.built, null).map((thing) => matched.get(thing)?.id).find((id) => id !== undefined && keyFields.includes(id)) ?? builtField,
    /** The id in the right packs of what a build's id names. An id that names nothing stays; one with no match is marked. */
    keyIdFor: (field, builtId, at) => {
      const things = built.named(builtId, at.built, POINTS_AT.get(field) ?? null);
      return things.length === 0 ? builtId.split(':').at(-1) : (things.map((thing) => matched.get(thing)?.id).find((id) => id !== undefined) ?? `built ${builtId}`);
    },
    /** What an id names, for the report: ` (Bog lurker)`, or that it names nothing. */
    shownId: (side, field, id, entry) => {
      const things = (side === 'key' ? right : built).named(id, entry, POINTS_AT.get(field) ?? null);
      return things.length === 0 ? `${id} (names nothing in the packs)` : `${id}${things[0].name ? ` (${things[0].name})` : ''}`;
    },
  };
}
