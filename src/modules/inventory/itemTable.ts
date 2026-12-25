// The read behind Draw (#1871; docs/specs/pack-tab.md, PKT5; ruling it-1): the rows of a thing's own table (07, an item's
// `refs.tableId`) by name, and the words of the one row asked for. A player's device never holds the table: the
// database (public.item_table) answers only the player whose character carries the thing, once its true name is known,
// and the GM; only for a table of use (`treasure.itemUse`); and, to a player, never a part the pack marks for the GM.
// The app draws, rolls, stores and logs nothing here.
import type { Json } from '../../core/database.types.ts';
import type { Db } from '../../core/supabase.ts';

/** One row in the list: its place in the table (what `loadItemTableRow` asks by), its roll ("1–2") if any, and its name. */
export interface ItemTableRowName {
  at: number;
  roll: string | null;
  /** Null when the row's name is the GM's to read, or the pack gives none. */
  name: string | null;
}

export interface ItemTable {
  /** The die to roll ("d100"); null for a deck. */
  die: string | null;
  rows: ItemTableRowName[];
}

/** One row opened: its words in the pack's order, each with its column's name if it has one. */
export interface ItemTableRow extends ItemTableRowName {
  /** Each text as the pack writes it: words, or the rule-text shape (`{ blocks }`, 07). */
  words: { lead: string | null; text: Json }[];
  source: Json | null;
}

type Read = Record<string, Json | undefined>;
const isRead = (value: unknown): value is Read => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): string | null => (typeof value === 'string' && value ? value : null);
const rowName = (row: Read): ItemTableRowName => ({ at: Number(row.at), roll: text(row.roll), name: text(row.name) });

/** A thing's own table by name; `none` when there is nothing for this person to draw from. Null if it couldn't be loaded. */
export async function loadItemTable(db: Db, lineId: string): Promise<ItemTable | 'none' | null> {
  const { data, error } = await db.rpc('item_table', { the_line: lineId });
  if (error) return null;
  if (!isRead(data) || !Array.isArray(data.rows)) return 'none';
  return { die: text(data.die), rows: data.rows.filter(isRead).map(rowName) };
}

/** One row of a thing's own table, by its place; `none` when there is no such row for this person. Null if it couldn't be loaded. */
export async function loadItemTableRow(db: Db, lineId: string, at: number): Promise<ItemTableRow | 'none' | null> {
  const { data, error } = await db.rpc('item_table', { the_line: lineId, row_at: at });
  if (error) return null;
  if (!isRead(data)) return 'none';
  const words = Array.isArray(data.words) ? data.words.filter(isRead) : [];
  return { ...rowName(data), words: words.map((w) => ({ lead: text(w.lead), text: w.text ?? null })), source: data.source ?? null };
}
