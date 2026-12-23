// The setting's item an encounter's treasure row names (#2090): the log's key names the encounter and its table's row
// (`encounterRowKey`), not the item, so the id is read in the pack's table. For the eyes of a magic item given before any
// of it was shown (`loadCarriedMagicEyes`). The GM's read alone.
import type { Db } from '../../core/supabase.ts';
import { readEntries, rowsOf } from '../library/entryRead.ts';

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** Whether a key in the log is an encounter's table row, and which: its row, its place in the row's list, its table. */
export function encounterRowOf(itemKey: string): { row: number; entry: number; table: string } | null {
  const at = /^held:[^:]+:(\d{1,4})\.(\d{1,4})\.thing\.([^:]+)$/.exec(itemKey);
  return at && { row: Number(at[1]), entry: Number(at[2]), table: at[3]! };
}

/**
 * The setting's item that row's thing names; null for a thing by its words alone, and where it can't be read. Any table of
 * the campaign that answers to the id says it, one renamed since included: the database gives an encounter's key rows only
 * where they all give the same thing there (private.magic_key), so ask this after those rows were read.
 */
export async function encounterItemId(db: Db, campaignId: string, { row, entry, table }: { row: number; entry: number; table: string }): Promise<string | null> {
  const packs = await db.from('campaign_packs').select('pack_id').eq('campaign_id', campaignId);
  if (packs.error) return null;
  const from = { packIds: packs.data.map((p) => p.pack_id), kinds: ['table'] as const };
  const answers = rowsOf(await readEntries(db, { ...from, fields: ['replaces'], hidden: true }))?.find((t) => t.packEntryId === table || (Array.isArray(t.data.replaces) && t.data.replaces.includes(table)));
  if (!answers) return null;
  const found = rowsOf(await readEntries(db, { ...from, packIds: [answers.packId], entryIds: [answers.packEntryId], fields: ['rows'], hidden: true }))?.[0]?.data.rows;
  const written = Array.isArray(found) ? (found as unknown[])[row] : null;
  const thing = isObject(written) && Array.isArray(written.treasure) ? (written.treasure as unknown[])[entry] : null;
  return isObject(thing) ? text(thing.itemId) || text(thing.itemRef).replace(/^[^:]*:/, '') || null : null;
}
