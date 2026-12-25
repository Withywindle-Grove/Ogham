// A magic item shown row by row (M2 of the Scene build, #1665; docs/specs/scene-build.md, SB4, "Magic item"; 07, "A
// magic item as rows"). Data and logic only: the eyes, the spark and the Pack's words come with their own tickets.
// The GM shows or hides the real name and each property one by one; a device names a row and never sends its words, the
// database copies them from the pack (public.show_magic_row), and a pack update changes nothing shown. Once a row is
// shown everyone who may read the item reads it, wherever it is and whoever holds it. Each tap is one Verbose line of
// the GM's, with Undo. The whole truth at once (itemTruth.ts) stays as it is: an item shown in full stays in full.
import { defineCommand, fromError, isGm, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import { loadTargetEnds } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import { loadInventory, type InventoryLine } from '../inventory/inventory.ts';
import { loadCampaignPacks, type CampaignPack } from '../library/campaignPacks.ts';
import { readEntries, rowsOf } from '../library/entryRead.ts';
import { plainLinks } from '../library/linkMarks.ts';
import { encounterRowNow, encounterRowOf } from './encounterItemId.ts';
import { heldOfKey, loadSentPlaces } from './findSend.ts';
import { storedName } from './hoardUnits.ts';
import { foundAtOf, type FoundThing } from './itemTruth.ts';
import { personOf } from './personHolds.ts';
import { magicRowSentence } from './placeLog.ts';
import { loadPackPlaceEntry, showIdOf } from './placePlay.ts';

const gmOnly = (user: CurrentUser, target: { campaignId: string }) => isGm(user, target.campaignId);

/** Which magic item: where the pack has it, a line that is it, or both (the show then ties that line to it). */
export interface MagicItemRef {
  campaignId: string;
  /** The place: whose treasure it is (an `<entry>:thing` key), or whose pack is searched first. */
  placeId?: string;
  /**
   * `rowKey` of a hoard's thing ("2:thing"), `heldKey` of a thing a person holds ("held:<person>:<item>", or its line), or
   * `tableKey` of a table row's treasure.
   */
  itemKey?: string;
  /** An item already handed out: its line in someone's Pack or the stash. */
  lineId?: string;
}

/** A table row's treasure as a key: the table's pack id, its row and the thing's place in the row's own list, from 0. */
export const tableKey = (tableId: string, row: number, entry: number): string => `table:${tableId}:${row}:${entry}`;

export interface MagicRowInput extends MagicItemRef {
  /** The property's id in the pack; '' is the name row (`magicRowsOf`). */
  rowId: string;
}

const asked = (item: MagicItemRef) => ({
  campaign: item.campaignId,
  ...(item.placeId === undefined ? {} : { the_place: item.placeId }),
  ...(item.itemKey === undefined ? {} : { item_key: item.itemKey }),
  ...(item.lineId === undefined ? {} : { the_line: item.lineId }),
});

/** Show / Hide one row, to everyone. Its answer is the row's record, which its toast's Undo is on; null: hidden, never shown. */
const magicRowShowing = (name: string, show: boolean) =>
  defineCommand({
    name,
    describe: magicRowSentence(show),
    // The first show makes the record, and Undo marks it undone; a hide, or a show after one, is a change of it.
    ...(show ? { undo: ['making'] as const } : {}),
    log: 'verbose',
    target: (input: MagicRowInput) => ({ campaignId: input.campaignId }),
    allowed: gmOnly,
    wrote: (_input, showId: string | null) => (showId ? { table: 'magic_row_shows', id: showId } : null),
    run: async (db, _user, input): Promise<CommandResult<string | null>> => {
      const { data, error } = await db.rpc('show_magic_row', { ...asked(input), magic_row: input.rowId, show_it: show });
      return error ? fromError(error) : ok(showIdOf(data));
    },
  });

/** Show one row of a magic item: its real name, or one property. */
export const showMagicRow = magicRowShowing('item.showRow', true);
/** Hide it again. */
export const hideMagicRow = magicRowShowing('item.hideRow', false);

export const MAGIC_ROW_COMMANDS = [showMagicRow, hideMagicRow] as const;

/** A magic item's rows with their eyes, for the GM. */
export interface MagicItemEyes {
  /** What players call it while its name is not shown. */
  face: string;
  /** The whole item was shown at once: its rows can't be shown or hidden one by one. */
  inFull: boolean;
  /** The name row first (id ''), then each property in the pack's order; a shown row in the words players read. */
  rows: { id: string; lead: string; text: string; shown: boolean }[];
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): string => (typeof value === 'string' ? value : '');

/** The GM's read of one item's rows; `none` when it has no rows (or isn't a magic item). Null if it couldn't be loaded. */
export async function loadMagicItemEyes(db: Db, item: MagicItemRef): Promise<MagicItemEyes | 'none' | null> {
  const { data, error } = await db.rpc('magic_item_rows', asked(item));
  if (error) return null;
  if (!isObject(data) || !Array.isArray(data.rows)) return 'none';
  return {
    face: text(data.face),
    inFull: data.inFull === true,
    rows: (data.rows as unknown[]).filter(isObject).map((r) => ({ id: text(r.id), lead: text(r.lead), text: text(r.text), shown: r.shown === true })),
  };
}

/** The setting's item a line of the book names, by its bare id; '' for a thing in words alone. */
const itemIdOf = (line: unknown): string => (isObject(line) ? text(line.itemId).trim() || text(line.itemRef).replace(/^[^:]*:/, '').trim() : '');

/** A line's own words, as the name of the thing given under them. */
const wordsOf = (line: unknown): string => (isObject(line) ? storedName(plainLinks(text(line.text))) : '');

/**
 * Where a send's row stands in the pack as it is now: the pack, the list (a place's treasure, a person's
 * `holds`, or all of a table's treasure) and the line; `packs`: all the campaign's packs. Null when it can't be read.
 */
async function rowNow(db: Db, campaignId: string, { placeId, itemKey }: FoundThing): Promise<{ packId: string; packs: CampaignPack[]; list: unknown[]; row: unknown } | null> {
  const place = (await loadSentPlaces(db, [placeId]))?.get(placeId);
  const packs = await loadCampaignPacks(db, campaignId);
  if (!packs) return null;
  const held = heldOfKey(itemKey);
  if (!held) {
    const at = /^(\d+):thing$/.exec(itemKey)?.[1];
    if (!at || !place?.packId || !place.entryId) return null;
    const treasure = (await loadPackPlaceEntry(db, place.packId, place.entryId))?.data.treasure;
    return Array.isArray(treasure) ? { packId: place.packId, packs, list: treasure, row: (treasure as unknown[])[Number(at)] } : null;
  }
  const order = packs.map((p) => p.packId);
  const met = encounterRowOf(itemKey);
  if (met) {
    const there = await encounterRowNow(db, order, met);
    return there && { ...there, packs };
  }
  const people = rowsOf(await readEntries(db, { packIds: order, kinds: ['npc'], fields: ['holds', 'replaces'], hidden: true })) ?? [];
  const person = personOf(people, held.personId, order, place?.packId ?? null);
  if (!Array.isArray(person?.data.holds)) return null;
  const list = person.data.holds as unknown[];
  const nth = /^holds-(\d{1,4})$/.exec(held.itemId)?.[1];
  return { packId: person.packId, packs, list, row: nth ? list[Number(nth) - 1] : list.find((line) => itemIdOf(line) === held.itemId) };
}

/**
 * Whether a line the GM sent is still the thing its row names: the database's own test, step by step
 * (private.tie_sent_magic, where the reasons stand; #2097).
 */
async function stillThat(db: Db, campaignId: string, found: FoundThing): Promise<boolean> {
  const now = await rowNow(db, campaignId, found);
  if (!now || !isObject(now.row)) return false;
  const itemId = itemIdOf(now.row);
  const own = wordsOf(now.row) !== '' && wordsOf(now.row) === found.name;
  if (found.entryId === null ? !own : found.entryId !== itemId) return false;
  const inPlace = heldOfKey(found.itemKey) === null;
  const inTable = encounterRowOf(found.itemKey) !== null;
  const byRef = text(now.row.itemId).trim() === '';
  if (!inPlace && !inTable && found.entryId !== null && !byRef && found.packId !== now.packId) return false;
  const twin = now.list.some((line) => line !== now.row && (found.entryId === null || itemIdOf(line) === itemId) && wordsOf(line) === found.name);
  if (own !== twin) return own;
  const books = now.packs.filter((p) => (inPlace ? p.packId === now.packId : !p.campaignHomebrew || inTable));
  const saved = await db.from('packs').select('id, updated_at').in('id', [now.packId, ...books.map((p) => p.packId)]);
  if (!saved.data?.length || saved.data.some((p) => Date.parse(p.updated_at) >= Date.parse(found.sentAt))) return false;
  const since = db.from('events').select('id').eq('campaign_id', campaignId).eq('target_table', 'campaign_packs').gt('seq', found.sentSeq);
  const changed = await (inPlace
    ? since.eq('type', 'library.update').in('target_id', books.map((p) => p.id))
    : since.neq('type', 'rules.setOptions').neq('type', 'rules.homebrew').neq('type', 'homebrew.save')
  ).limit(1);
  return changed.data?.length === 0;
}

/**
 * The eyes of an item someone carries, and what names it to a tap. The send that handed it out tied it to its record
 * (#2113). A line of a send from before that has a record only once something of the item was shown; else it is found
 * through that send, which only the GM's log names, and `none` when no send does. The row that send named must still be
 * that thing (`stillThat`): a pack updated since may have another thing there, and a tap would give its words to this
 * line's players.
 */
export async function loadCarriedMagicEyes(db: Db, campaignId: string, lineId: string): Promise<{ item: MagicItemRef; eyes: MagicItemEyes } | 'none' | null> {
  const known = { campaignId, lineId };
  const eyes = await loadMagicItemEyes(db, known);
  if (eyes !== 'none') return eyes && { item: known, eyes };
  const history = await loadTargetEnds(db, campaignId, 'inventory_lines', lineId);
  const found = history && foundAtOf(history.first.events, lineId);
  // A send that wrote down its magic items tied each line itself (#2113): one it left out is none, or not sure.
  if (!found || found.recorded) return 'none';
  const item = { ...known, placeId: found.placeId, itemKey: found.itemKey };
  const there = await loadMagicItemEyes(db, item);
  if (there === null || there === 'none') return there;
  return (await stillThat(db, campaignId, found)) ? { item, eyes: there } : 'none';
}

/** What a reader knows of one magic item they may read: something of it is shown (the spark stands before its title). */
export interface ShownMagicItem {
  /** Its real name; null until the name row is shown: the line's own name is what players call it. */
  name: string | null;
  /** The properties shown, in the pack's order; nothing says whether there are more. */
  properties: { lead: string; text: string }[];
}

/**
 * What is shown of the campaign's magic items, by the line of the reader's that is one; a line with nothing shown isn't
 * in it. Null if it couldn't be loaded. A line shown in full is read by `item_truths` as before, and that wins
 * (`asShown`).
 */
export async function loadShownMagicRows(db: Db, campaignId: string): Promise<Map<string, ShownMagicItem> | null> {
  const { data, error } = await db.rpc('magic_rows_shown', { campaign: campaignId });
  return error ? null : readShownMagicRows(data);
}

/** The rows of public.magic_rows_shown, by line: from its own read, or as the players' Scene's one read holds them. Pure. */
export function readShownMagicRows(rows: readonly { line_id: unknown; name: unknown; properties: unknown }[]): Map<string, ShownMagicItem> {
  return new Map(
    rows.map((row) => [
      String(row.line_id),
      { name: text(row.name) || null, properties: ((Array.isArray(row.properties) ? row.properties : []) as unknown[]).filter(isObject).map((p) => ({ lead: text(p.lead), text: text(p.text) })) },
    ]),
  );
}

/** A property's lead as it opens a sentence: "Keen." */
export const leadWords = (lead: string): string => `${lead}${/[.:!?]$/.test(lead) ? '' : '.'}`;

/**
 * The lines as the reader knows them: one that is a magic item with something shown carries its shown properties (the
 * spark follows them) and, once the name row is shown, its real name. Every other line is unchanged, and so is one shown
 * in full (`withTruths` laid its whole truth over it).
 */
export function asShown(lines: readonly InventoryLine[], shown: ReadonlyMap<string, ShownMagicItem>): InventoryLine[] {
  return lines.map((line) => {
    const known = shown.get(line.id);
    if (!known || typeof line.details.truthPiece === 'string') return line;
    return { ...line, name: known.name ?? line.name, magicShown: known.properties, plainName: line.name };
  });
}

/** The inventory as the reader knows it: `loadInventory`, with what is shown of each magic item. Unread, it stays plain. */
export async function loadInventoryAsShown(db: Db, campaignId: string): ReturnType<typeof loadInventory> {
  const [inventory, shown] = await Promise.all([loadInventory(db, campaignId), loadShownMagicRows(db, campaignId).catch(() => null)]);
  return inventory && shown ? { ...inventory, lines: asShown(inventory.lines, shown) } : inventory;
}
