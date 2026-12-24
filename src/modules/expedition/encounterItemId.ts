// Where an encounter's treasure row stands in the pack's table (#2090): the log's key names the encounter and its table's
// row (`encounterRowKey`), not the item, so the row is read in the pack. For the eyes of a magic item given before any of
// it was shown (`loadCarriedMagicEyes`). The GM's read alone.
import type { Db } from '../../core/supabase.ts';
import { readEntries, rowsOf } from '../library/entryRead.ts';
import { ofKindByRef } from '../library/stack.ts';

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Whether a key in the log is an encounter's table row, and which: its row, its place in the row's list, its table. */
export function encounterRowOf(itemKey: string): { row: number; entry: number; table: string } | null {
  const at = /^held:[^:]+:(\d{1,4})\.(\d{1,4})\.thing\.([^:]+)$/.exec(itemKey);
  return at && { row: Number(at[1]), entry: Number(at[2]), table: at[3]! };
}

/**
 * That row's thing, all the treasure of its table and the table's pack; null where it can't be read. The table is found as
 * the database finds it (private.magic_key): its own id before an old one (`replaces`), then the packs in their `order`.
 * The database gives an encounter's key rows only where every table that answers gives the same thing there, so ask this
 * after those rows were read.
 */
export async function encounterRowNow(db: Db, order: readonly string[], { row, entry, table }: { row: number; entry: number; table: string }): Promise<{ packId: string; list: unknown[]; row: unknown } | null> {
  const tables = rowsOf(await readEntries(db, { packIds: order, kinds: ['table'], fields: ['replaces'], hidden: true })) ?? [];
  const inOrder = [...tables].sort((a, b) => order.indexOf(a.packId) - order.indexOf(b.packId));
  const answers = ofKindByRef(inOrder, 'table', table);
  if (!answers) return null;
  const rows = rowsOf(await readEntries(db, { packIds: [answers.packId], kinds: ['table'], entryIds: [answers.packEntryId], fields: ['rows'], hidden: true }))?.[0]?.data.rows;
  const treasures = (Array.isArray(rows) ? (rows as unknown[]) : []).map((r) => (isObject(r) && Array.isArray(r.treasure) ? (r.treasure as unknown[]) : []));
  return { packId: answers.packId, list: treasures.flat(), row: treasures[row]?.[entry] };
}
