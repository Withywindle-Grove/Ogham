// A place made in play keeps the pack entry id it was made with, and an Update may rename that entry through its
// `replaces` (spec supplement-import, ticket #315 part c; sp-16, F4: "A rename carries over"). These reads find the
// entry an old id names now, and the old ids a campaign's places may be stored under, through `resolveReplaced`
// (src/modules/library/stack.ts), as the database's private.location_now does
// (supabase/migrations/20261202180000_supplement_315c_renamed_places.sql). A stored id is never rewritten.
import type { Db } from '../../core/supabase.ts';
import { allRows } from '../library/allRows.ts';
import { oldIdsByEntry } from '../library/renamedChoices.ts';
import { replacedBy } from '../library/replaces.ts';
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
 * What a load's lookups need of a pack's locations, worked out once from the rows read: each place's old ids (`byEntry`,
 * as `oldIdsByEntry` keys them), the entry each old id names now (`now`, as `replacedBy` keys them) and the ids the
 * pack has (`live`).
 */
interface PackLocations {
  byEntry: Map<string, string[]>;
  now: Map<string, { packEntryId: string }>;
  live: Set<string>;
}

const locationsOf = (rows: readonly Location[]): PackLocations => {
  const entries = asEntries(rows);
  return { byEntry: oldIdsByEntry(entries), now: replacedBy(entries), live: new Set(entries.map((entry) => entry.packEntryId)) };
};

/**
 * What each pack's locations gave, by pack, in one load (tickets #496, #513): a screen that loads several chains of a
 * pack makes one, gives it to each read, and drops it. It holds the reads (the promise, put in before any await, so
 * chains loading side by side share one), with what the lookups need worked out once from them. Never kept between
 * loads: a pack may have been updated since.
 */
export type PackLocationReads = Map<string, Promise<PackLocations | null>>;

/** A pack's locations' old ids, read a page at a time once per `reads`; null when they can't be read. */
export function readPackLocations(db: Db, packId: string, reads: PackLocationReads): Promise<PackLocations | null> {
  const reading =
    reads.get(packId) ??
    allRows((from, to) => db.from('library_entries').select('pack_entry_id, replaces:data->replaces').eq('pack_id', packId).eq('kind', 'location').order('id').range(from, to)).then((rows) => (rows ? locationsOf(rows) : null));
  reads.set(packId, reading);
  return reading;
}

/**
 * The id a pack's location goes by now, for an id a campaign stored that the pack no longer has: the entry whose
 * `replaces` lists it, or undefined when none does (an id that is still one of the pack's is itself). Reads the pack's
 * locations (once per `reads`, the load's own, where it asks more than once); null when they can't be read. Callers ask
 * only after a read by the stored id found nothing.
 */
export async function renamedLocationId(db: Db, packId: string, storedId: string, reads: PackLocationReads = new Map()): Promise<string | undefined | null> {
  const locations = await readPackLocations(db, packId, reads);
  if (!locations) return null;
  return locations.live.has(storedId) ? storedId : locations.now.get(`location/${storedId}`)?.packEntryId;
}
