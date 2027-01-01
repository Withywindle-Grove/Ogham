// A campaign's entries as its players' devices hold them, made from the GM's (PRS4 of docs/specs/print-sheets.md; hard
// rule 5): what the GM prints is worked out from these, so a hidden entry, a hidden part of one or a change that
// players are not sent has no way onto the paper. The database decides what a player reads (private.library_read,
// private.split_hidden_fields, private.patch_open_in); this follows it, and where it can't be sure it leaves out.
// src/testing/scenarios/printedSheet.scenario.ts compares the two on the stand-in and on the real database. From a
// player's own entries it takes away no item, change or hidden part: the database did. A face is cut down for both.
import { forSale } from './forSale.ts';
import { type LinkMark, playersWords } from './linkMarks.ts';
import { isRumoursTable } from './rumours.ts';
import { type EntryKind, panelOpenToPlayers, patchHeads, patchIds, patchNamesNoId, patchPaths, playerFacingEntry } from './packFile.ts';
import type { CampaignEntry } from './campaignPacks.ts';
import { readablePart } from './entryRead.ts';
import { isItemFace, ITEM_FACE_KEYS } from './itemFace.ts';
import { startsUnidentified } from '../characters/play.ts';
import { isForThings } from '../inventory/thingConditions.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The kinds that a printed sheet is worked out from. Any other kind is left out, whoever may read it, but for an open table and a condition for things. */
const PRINTED_FROM: readonly EntryKind[] = ['class', 'race', 'item', 'spell', 'spellList', 'option', 'rulesSet', 'xpTable', 'hook', 'traitList', 'fieldTemplate', 'patch'];

/** A table that its pack opens to players: the GM's in any other case (private.library_read; fs-1, rm-3). */
const isOpenTable = ({ kind, data }: Pick<CampaignEntry, 'kind' | 'data'>) => kind === 'table' && data.gmOnly === false && !isRumoursTable(data);

/** A condition for things (bent, holed): it changes the armour class of what is worn. A character's own does not. */
const isThingCondition = ({ kind, data }: Pick<CampaignEntry, 'kind' | 'data'>) => kind === 'condition' && isForThings(data);

/** A rules set's sections that are always the GM's (private.hidden_keys). */
const GM_SECTIONS = ['monsters', 'magicItems', 'procedures', 'gmReference'];

/** The parts of an entry that players are not sent, by their first key. */
function hiddenKeys({ kind, data }: Pick<CampaignEntry, 'kind' | 'data'>): string[] {
  const listed = Array.isArray(data.gmOnly) ? data.gmOnly.map(String) : [];
  if (kind !== 'rulesSet') return listed;
  return [...listed, ...Object.keys(data).filter((key) => GM_SECTIONS.includes(key) || (isRecord(data[key]) && data[key].gmOnly === true))];
}

/** An entry without its hidden parts, those an option's choice would bring back included. */
function openPart(entry: CampaignEntry): CampaignEntry {
  const hidden = hiddenKeys(entry);
  const without = (data: Record<string, unknown>) => Object.fromEntries(Object.entries(data).filter(([key]) => !hidden.includes(key)));
  const data = without(readablePart(entry.data));
  if (!isRecord(data.byOption)) return { ...entry, data };
  const byOption = Object.entries(data.byOption).map(([choice, over]) => [choice, isRecord(over) ? without(over) : over]);
  return { ...entry, data: { ...data, byOption: Object.fromEntries(byOption) } };
}

/** private.unidentified_categories and private.is_masked: an item whose entry a player reads as its face. */
function isMasked({ kind, data }: CampaignEntry, rulesSets: readonly Record<string, unknown>[]): boolean {
  return kind === 'item' && startsUnidentified(data, rulesSets);
}

/**
 * The part of such an item that the paper uses, as its face has it (private.item_face_data): the armour without its
 * magic. A line of the item carries what the GM told of it. The rest is left out: a player reads some of it, the paper none.
 */
function faceOf(entry: CampaignEntry): CampaignEntry {
  const { id, armour } = readablePart(entry.data);
  if (!isRecord(armour)) return { ...entry, name: '', data: { id } };
  const plain = Object.fromEntries(Object.entries(armour).filter(([key]) => key !== 'magicBonus' && key !== 'bonusVs'));
  return { ...entry, name: '', data: { id, armour: plain } };
}

/**
 * Whether a patch says more of an item than its face does (private.patch_touches_face): a part that no face holds, a
 * whole block of it, or its magic. Any labelled field counts, since the entry alone does not say which of them is open.
 */
const changesMoreThanFace = (change: unknown): boolean =>
  patchPaths(change).some(([head = '', part]) => {
    if (head === 'charges' || head === 'fields' || !ITEM_FACE_KEYS.includes(head)) return true;
    return (head === 'weapon' || head === 'armour') && (part === undefined || part === 'magicBonus' || part === 'bonusVs');
  });

/** An item as a patch on its category meets it: each pack's copy is one. */
export interface PatchedItem {
  id: string;
  categories: readonly string[];
  /** Those of them in the part that players are sent: one that its pack hides is never told by an id. */
  shown: readonly string[];
  /** A player reads the item, as itself or as its face. */
  readable: boolean;
  /** It is unidentified, and not told. */
  masked: boolean;
}

/**
 * A patch on a category of items, as players are sent it (#461, private.patches_by_item): with the ids of the items it
 * may be read for. Null: there is none. Undefined: no such patch, or one that changes only what a face shows.
 */
export function patchByItem(data: unknown, items: readonly PatchedItem[]): Record<string, unknown> | null | undefined {
  if (!isRecord(data) || !isRecord(data.match) || data.match.kind !== 'item' || typeof data.match.category !== 'string') return undefined;
  const category = data.match.category.trim();
  if (!category || !patchNamesNoId(data.match) || !changesMoreThanFace(data.change)) return undefined;
  const meets = items.filter((item) => item.categories.includes(category));
  const kept = new Set(meets.filter((item) => item.masked).map((item) => item.id));
  const ids = [...new Set(meets.filter((item) => item.readable && item.shown.includes(category) && !kept.has(item.id)).map((item) => item.id))].sort();
  return ids.length > 0 ? { ...data, match: { ...data.match, ids } } : null;
}

/** The items that a starting kit gives: every player reads those. */
function kitItems(entries: readonly CampaignEntry[]): string[] {
  const itemsOf = (from: unknown) => (isRecord(from) && Array.isArray(from.items) ? from.items : []).flatMap((item: unknown) => (isRecord(item) && typeof item.itemId === 'string' ? [item.itemId] : []));
  const listOf = (from: unknown, key: string) => (isRecord(from) && Array.isArray(from[key]) ? (from[key] as unknown[]) : []);
  return entries.filter((e) => e.kind === 'startingKit').flatMap(({ data }) => [...itemsOf(data), ...listOf(data, 'rolls').flatMap((roll) => listOf(roll, 'rows').flatMap(itemsOf))]);
}

/** What the database reads as a name, whatever a pack wrote in it (private.player_marked_data). */
const NAME_KEYS = ['id', 'name', 'title', 'h', 'heading', 'lead', 'group', 'source', 'columns', 'die', 'tableRef', 'statBlockId'];

/**
 * An entry's data in plain words, its keys too: on paper nobody opens a link, so none is left, and none of an id that a
 * player is not told. Names are then the same wherever they stand, so one that is found by its name still is.
 */
function inPlainWords(data: Record<string, unknown>, opens: (link: Pick<LinkMark, 'kind' | 'id'>) => boolean, inName = false): Record<string, unknown> {
  const plain = (value: unknown, name: boolean): unknown => {
    if (typeof value === 'string') return playersWords(value, { opens, name });
    if (Array.isArray(value)) return value.map((held) => plain(held, name));
    return isRecord(value) ? inPlainWords(value, opens, name) : value;
  };
  return Object.fromEntries(Object.entries(data).map(([key, held]) => [playersWords(key, { opens, name: true }), plain(held, inName || NAME_KEYS.includes(key))]));
}

/** The reference panels of an entry, each with whether players are sent it. */
function panelsOf({ kind, packEntryId, data }: CampaignEntry): { id: string; sent: boolean }[] {
  if (kind === 'gmReferencePanel') return [{ id: packEntryId, sent: panelOpenToPlayers(data) }];
  if (kind !== 'rulesSet' || !Array.isArray(data.gmReference)) return [];
  const closed = Array.isArray(data.gmOnly) && data.gmOnly.includes('gmReference');
  return data.gmReference.filter(isRecord).map((panel) => ({ id: String(panel.id ?? '').trim(), sent: !closed && panelOpenToPlayers(panel) }));
}

/** Every category an entry can have: its own, and those its options' choices give it (private.patch_hides_target_field reads both). */
export function categoriesOf(data: Record<string, unknown>): string[] {
  const overs = isRecord(data.byOption) ? Object.values(data.byOption) : [];
  return [data, ...overs].flatMap((from) => (isRecord(from) && typeof from.category === 'string' ? [from.category.trim()] : []));
}

/**
 * `known`: the ids of the items the party knows (`known_items`). `ownRead`: the entries are a player's own read, so the
 * database has kept back what is hidden: an item is a face only where it was sent as one, and each patch may stay.
 */
export function entriesAsPlayersRead(entries: readonly CampaignEntry[], known: ReadonlySet<string>, ownRead = false): CampaignEntry[] {
  const kits = new Set(kitItems(entries));
  // An item that a shop sells: every pack's copy of it, so one copy that is not for sale closes it.
  const items = entries.filter((e) => e.kind === 'item');
  const kept = new Set(items.filter((e) => !forSale(e)).map((e) => e.packEntryId));
  const sold = new Set(items.map((e) => e.packEntryId).filter((id) => !kept.has(id)));
  const itemReadable = (id: string) => known.has(id) || kits.has(id) || sold.has(id);
  const matching = ({ kind, category = '', ids }: { kind: string; category?: string; ids: string[] }) =>
    entries.filter((e) => e.kind === kind && (ids.length === 0 || ids.includes(e.packEntryId) || (Array.isArray(e.data.replaces) && e.data.replaces.some((id) => ids.includes(String(id).trim())))) && (!category || categoriesOf(e.data).includes(category)));
  const targets = {
    itemReadable,
    hiddenKeys: (match: { kind: string; category: string; ids: string[] }) => matching(match).flatMap(hiddenKeys),
    namesUnknownTarget: ({ kind, category, ids }: { kind: string; category: string; ids: string[] }) =>
      // A player's own read has each face without its choices, so what a category still meets is the database's word there.
      ids.length === 0 ? !ownRead && matching({ kind, category, ids }).length === 0 : ids.some((id) => matching({ kind, ids: [id] }).length === 0 && !(kind === 'item' && known.has(id))),
  };
  const rulesSets = entries.filter((e) => e.kind === 'rulesSet').map((e) => e.data);
  const masked = (e: CampaignEntry) => (ownRead ? isItemFace(e) : isMasked(e, rulesSets));
  // The patches that private.patch_hides_target_field keeps from players for what they name: one on an item that players
  // read as its face, by an id, that says more than the face (by a category: `byItem`); one that changes whether an item starts
  // unidentified; and one that names a condition with a secret part. One that the GM has told in play is left out too:
  // the entries alone do not say so.
  const namesSecret = ({ kind, data }: CampaignEntry): boolean => {
    if (kind !== 'patch' || !isRecord(data.match)) return false;
    const [named, category] = [patchIds(data.match), typeof data.match.category === 'string' ? data.match.category.trim() : ''];
    if (data.match.kind === 'condition') return named.length > 0 && matching({ kind: 'condition', ids: named }).some((e) => Array.isArray(e.data.gmOnly) && e.data.gmOnly.length > 0);
    if (data.match.kind !== 'item') return false;
    if (patchHeads(data.change).includes('startsUnidentified')) return true;
    return named.length > 0 && changesMoreThanFace(data.change) && matching({ kind: 'item', category, ids: named }).some(masked);
  };
  const patchedItems = ownRead ? [] : items.map((e) => ({ id: e.packEntryId, categories: categoriesOf(e.data), shown: categoriesOf(openPart(e).data), readable: itemReadable(e.packEntryId), masked: masked(e) }));
  // A patch on a category of items, for the items that players may read it for (#461). A player's own read has the ids from
  // the database: of those, the ones that are on the paper.
  const byItem = (e: CampaignEntry): CampaignEntry[] => {
    if (e.kind !== 'patch' || !isRecord(e.data.match)) return [e];
    if (ownRead) {
      const [named, ids] = [patchIds(e.data.match), patchIds(e.data.match).filter(itemReadable)];
      return e.data.match.kind === 'item' && ids.length > 0 && ids.length < named.length ? [{ ...e, data: { ...e.data, match: { ...e.data.match, ids } } }] : [e];
    }
    const split = patchByItem(e.data, patchedItems);
    // Asked of the patch as it is written first: one item that hides the changed part closes it for the whole category.
    return split === undefined ? [e] : split === null || !playerFacingEntry(e.kind, e.data, targets) ? [] : [{ ...e, data: split }];
  };
  // The links that a player may open (private.links_open_to_players): each entry of that id is one that players read.
  const opens = ({ kind, id }: Pick<LinkMark, 'kind' | 'id'>): boolean => {
    const all = (sent: readonly boolean[]) => sent.length > 0 && sent.every(Boolean);
    if (kind === 'rule') return all(entries.flatMap(panelsOf).filter((panel) => panel.id === id).map(({ sent }) => sent));
    return all(entries.filter((e) => e.kind === kind && e.packEntryId === id).map((e) => kind === 'spell' || (kind === 'item' && itemReadable(id) && !masked(e))));
  };
  return entries
    .filter((e) => ownRead || !namesSecret(e))
    .flatMap(byItem)
    .filter((e) => isOpenTable(e) || ((PRINTED_FROM.includes(e.kind) || isThingCondition(e)) && (e.kind === 'item' ? itemReadable(e.packEntryId) : playerFacingEntry(e.kind, e.data, targets))))
    .map((e) => (masked(e) ? faceOf(e) : openPart(e)))
    .map((e) => ({ ...e, name: playersWords(e.name, { name: true }), data: inPlainWords(e.data, opens) }));
}
