// A campaign's entries as its players' devices hold them, made from the GM's (PRS4 of docs/specs/print-sheets.md; hard
// rule 5): what the GM prints is worked out from these, so a hidden entry, a hidden part of one or a change that
// players are not sent has no way onto the paper. The database decides what a player reads (private.library_read,
// private.split_hidden_fields, private.patch_open_in); this follows it, and where it can't be sure it leaves out.
// src/testing/scenarios/printedSheet.scenario.ts compares the two on the stand-in and on the real database. From a
// player's own entries it takes nothing away.
import { forSale } from './forSale.ts';
import { withoutBrokenMarks } from './linkMarks.ts';
import { isRumoursTable } from './rumours.ts';
import { type EntryKind, playerFacingEntry } from './packFile.ts';
import type { CampaignEntry } from './campaignPacks.ts';
import { readablePart } from './entryRead.ts';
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

/** The items that a starting kit gives: every player reads those. */
function kitItems(entries: readonly CampaignEntry[]): string[] {
  const itemsOf = (from: unknown) => (isRecord(from) && Array.isArray(from.items) ? from.items : []).flatMap((item: unknown) => (isRecord(item) && typeof item.itemId === 'string' ? [item.itemId] : []));
  const listOf = (from: unknown, key: string) => (isRecord(from) && Array.isArray(from[key]) ? (from[key] as unknown[]) : []);
  return entries.filter((e) => e.kind === 'startingKit').flatMap(({ data }) => [...itemsOf(data), ...listOf(data, 'rolls').flatMap((roll) => listOf(roll, 'rows').flatMap(itemsOf))]);
}

/** A value with no mark in it that its pack wrote wrong: the database cuts those from what it sends players, and the GM's own read has them whole. */
function unbroken(value: unknown): unknown {
  if (typeof value === 'string') return withoutBrokenMarks(value);
  if (Array.isArray(value)) return value.map(unbroken);
  return isRecord(value) ? unbrokenRecord(value) : value;
}
const unbrokenRecord = (value: Record<string, unknown>): Record<string, unknown> => Object.fromEntries(Object.entries(value).map(([key, held]) => [withoutBrokenMarks(key), unbroken(held)]));

/** `known`: the ids of the items the party knows (`known_items`). */
export function entriesAsPlayersRead(entries: readonly CampaignEntry[], known: ReadonlySet<string>): CampaignEntry[] {
  const kits = new Set(kitItems(entries));
  // An item that a shop sells: every pack's copy of it, so one copy that is not for sale closes it.
  const items = entries.filter((e) => e.kind === 'item');
  const kept = new Set(items.filter((e) => !forSale(e)).map((e) => e.packEntryId));
  const sold = new Set(items.map((e) => e.packEntryId).filter((id) => !kept.has(id)));
  const itemReadable = (id: string) => known.has(id) || kits.has(id) || sold.has(id);
  const matching = ({ kind, category = '', ids }: { kind: string; category?: string; ids: string[] }) =>
    entries.filter((e) => e.kind === kind && (ids.length === 0 || ids.includes(e.packEntryId) || (Array.isArray(e.data.replaces) && e.data.replaces.some((id) => ids.includes(String(id))))) && (!category || (typeof e.data.category === 'string' && e.data.category.trim() === category)));
  const targets = {
    itemReadable,
    hiddenKeys: (match: { kind: string; category: string; ids: string[] }) => matching(match).flatMap(hiddenKeys),
    namesUnknownTarget: ({ kind, ids }: { kind: string; ids: string[] }) => ids.some((id) => matching({ kind, ids: [id] }).length === 0 && !(kind === 'item' && known.has(id))),
  };
  const rulesSets = entries.filter((e) => e.kind === 'rulesSet').map((e) => e.data);
  return entries
    .filter((e) => isOpenTable(e) || ((PRINTED_FROM.includes(e.kind) || isThingCondition(e)) && (e.kind === 'item' ? itemReadable(e.packEntryId) : playerFacingEntry(e.kind, e.data, targets))))
    .map((e) => (isMasked(e, rulesSets) ? faceOf(e) : openPart(e)))
    .map((e) => ({ ...e, name: withoutBrokenMarks(e.name), data: unbrokenRecord(e.data) }));
}
