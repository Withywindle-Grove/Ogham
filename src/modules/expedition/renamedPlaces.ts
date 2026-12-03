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

export const asEntries = (rows: readonly Location[]) =>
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
 * The locations' ids and `replaces` of each pack read so far in one load, by pack (tickets #496, #513): a screen that
 * loads several chains of a pack makes one, gives it to each read, and drops it. It holds the reads, not their answers,
 * so chains loading side by side share one. Never kept between loads: a pack may have been updated since.
 */
export type OldIdsReads = Map<string, Promise<Location[] | null>>;

/** A pack's locations' ids and `replaces`, a page at a time, once per `reads`; null when they can't be read. */
export function readLocations(db: Db, packId: string, reads: OldIdsReads): Promise<Location[] | null> {
  const reading =
    reads.get(packId) ??
    allRows((from, to) => db.from('library_entries').select('pack_entry_id, replaces:data->replaces').eq('pack_id', packId).eq('kind', 'location').order('id').range(from, to));
  reads.set(packId, reading);
  return reading;
}

/**
 * The id a pack's location goes by now, for an id a campaign stored that the pack no longer has: the entry whose
 * `replaces` lists it, or undefined when none does. Reads the pack's locations' ids and `replaces` (once per `reads`,
 * the load's own, where it asks more than once); null when they can't be read. Callers ask only after a read by the
 * stored id found nothing.
 */
export async function renamedLocationId(db: Db, packId: string, storedId: string, reads: OldIdsReads = new Map()): Promise<string | undefined | null> {
  const rows = await readLocations(db, packId, reads);
  if (!rows) return null;
  return resolveReplaced(asEntries(rows), 'location', storedId)?.packEntryId;
}
