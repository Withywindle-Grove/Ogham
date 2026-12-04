// A place made in play keeps the pack entry id it was made with, and an Update may rename that entry through its
// `replaces` (spec supplement-import, ticket #315 part c; sp-16, F4: "A rename carries over"). These reads find the
// entry an old id names now, and the old ids a campaign's places may be stored under, through `resolveReplaced`
// (src/modules/library/stack.ts), as the database's private.location_now does
// (supabase/migrations/20261202180000_supplement_315c_renamed_places.sql). A stored id is never rewritten.
import type { Db } from '../../core/supabase.ts';
import { allRows } from '../library/allRows.ts';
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
 * claim, or one still in the list as a location of its own, names neither). Used to find a campaign's places stored under
 * an old id.
 */
export function renamesIn(rows: readonly Location[]): Map<string, string> {
  return new Map([...replacedBy(asEntries(rows))].map(([key, entry]) => [key.slice('location/'.length), entry.packEntryId]));
}

/** Every location of a pack, its id and its `replaces`, a page at a time; null when they can't be read. */
const loadLocations = (db: Db, packId: string): Promise<Location[] | null> =>
  allRows((from, to) => db.from('library_entries').select('pack_entry_id, replaces:data->replaces').eq('pack_id', packId).eq('kind', 'location').order('id').range(from, to));

/** `renamesIn` judged across a whole pack, as the players' reads judge it (`private.location_now`); null when unread. */
export async function loadRenames(db: Db, packId: string): Promise<Map<string, string> | null> {
  const rows = await loadLocations(db, packId);
  return rows && renamesIn(rows);
}

/**
 * The id a pack's location goes by now, for an id a campaign stored that the pack no longer has: the entry whose
 * `replaces` lists it, or undefined when none does. Reads the pack's locations' ids and `replaces`, a page at a time;
 * null when they can't be read. Callers ask only after a read by the stored id found nothing.
 */
export async function renamedLocationId(db: Db, packId: string, storedId: string): Promise<string | undefined | null> {
  const rows = await loadLocations(db, packId);
  if (!rows) return null;
  return resolveReplaced(asEntries(rows), 'location', storedId)?.packEntryId;
}
