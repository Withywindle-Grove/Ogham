// A magic item shown row by row (M2 of the Scene build, #1665; docs/specs/scene-build.md, SB4, "Magic item"; 07, "A
// magic item as rows"). Data and logic only: the eyes, the spark and the Pack's words come with their own tickets.
// The GM shows or hides the real name and each property one by one; a device names a row and never sends its words, the
// database copies them from the pack (public.show_magic_row), and a pack update changes nothing shown. Once a row is
// shown everyone who may read the item reads it, wherever it is and whoever holds it. Each tap is one Verbose line of
// the GM's, with Undo. The whole truth at once (itemTruth.ts) stays as it is: an item shown in full stays in full.
import { defineCommand, fromError, isGm, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { magicRowSentence } from './placeLog.ts';
import { showIdOf } from './placePlay.ts';

const gmOnly = (user: CurrentUser, target: { campaignId: string }) => isGm(user, target.campaignId);

/** Which magic item: where the pack has it, a line that is it, or both (the show then ties that line to it). */
export interface MagicItemRef {
  campaignId: string;
  /** The place: whose treasure it is (an `<entry>:thing` key), or whose pack is searched first. */
  placeId?: string;
  /**
   * `rowKey` of a hoard's thing ("2:thing"), `heldKey` of a thing a person holds ("held:<person>:<item>"), or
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

/** What a reader knows of one magic item they may read: something of it is shown (the spark stands before its title). */
export interface ShownMagicItem {
  /** Its real name; null until the name row is shown: the line's own name is what players call it. */
  name: string | null;
  /** The properties shown, in the pack's order; nothing says whether there are more. */
  properties: { lead: string; text: string }[];
}

/**
 * What is shown of the campaign's magic items, by the line of the reader's that is one; a line with nothing shown isn't
 * in it. Null if it couldn't be loaded. A line shown in full is read by `item_truths` as before, and that wins.
 */
export async function loadShownMagicRows(db: Db, campaignId: string): Promise<Map<string, ShownMagicItem> | null> {
  const { data, error } = await db.rpc('magic_rows_shown', { campaign: campaignId });
  if (error) return null;
  return new Map(
    data.map((row) => [
      row.line_id,
      { name: row.name || null, properties: ((Array.isArray(row.properties) ? row.properties : []) as unknown[]).filter(isObject).map((p) => ({ lead: text(p.lead), text: text(p.text) })) },
    ]),
  );
}
