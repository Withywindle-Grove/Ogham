// A place made in play keeps the pack entry id it was made with, and an Update may rename that entry through its
// `replaces` (spec supplement-import, ticket #315 part c; sp-16, F4: "A rename carries over"). These reads find the
// entry an old id names now, and the old ids a campaign's places may be stored under, through `resolveReplaced`
// (src/modules/library/stack.ts), as the database's private.location_now does
// (supabase/migrations/20261202180000_supplement_315c_renamed_places.sql). A stored id is never rewritten.
import type { Db } from '../../core/supabase.ts';
import { allRows } from '../library/allRows.ts';
import { resolveReplaced } from '../library/stack.ts';

/** A location as these reads hold it: its id and its `replaces` (as the entry has it; anything else is no list). */
interface Location {
  pack_entry_id: unknown;
  replaces?: unknown;
}

const asEntries = (rows: readonly Location[]) =>
  rows.map((row) => ({ kind: 'location', packEntryId: String(row.pack_entry_id), data: row.replaces === undefined || row.replaces === null ? {} : { replaces: row.replaces } }));

/**
 * Each old id the given locations list in `replaces`, to the id of the location it names now (an old id two of them
 * claim names neither). Used to find a campaign's places stored under an old id.
 */
export function renamesIn(rows: readonly Location[]): Map<string, string> {
  const entries = asEntries(rows);
  const out = new Map<string, string>();
  for (const entry of entries) {
    const list = 'replaces' in entry.data ? entry.data.replaces : undefined;
    if (!Array.isArray(list)) continue;
    for (const old of list) {
      if (typeof old === 'string' && resolveReplaced(entries, 'location', old) === entry) out.set(old, entry.packEntryId);
    }
  }
  return out;
}

/**
 * The id a pack's location goes by now, for an id a campaign stored that the pack no longer has: the entry whose
 * `replaces` lists it, or undefined when none does. Reads the pack's locations' ids and `replaces`, a page at a time;
 * null when they can't be read. Callers ask only after a read by the stored id found nothing.
 */
export async function renamedLocationId(db: Db, packId: string, storedId: string): Promise<string | undefined | null> {
  const rows = await allRows((from, to) =>
    db.from('library_entries').select('pack_entry_id, replaces:data->replaces').eq('pack_id', packId).eq('kind', 'location').order('id').range(from, to),
  );
  if (!rows) return null;
  return resolveReplaced(asEntries(rows), 'location', storedId)?.packEntryId;
}
