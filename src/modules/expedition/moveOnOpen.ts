// Move on as it opens and as it moves (FB-3, #1369; F-061, F-065): the GM's read started from the rows the GM's
// Scene's slice already holds and checked against the same rows read afresh, and the pack entry a move to a place not made yet
// is made from, taken from that read. The read itself is moveOnWays.ts's.

import type { Db } from '../../core/supabase.ts';
import { readablePart } from '../library/entryRead.ts';
import { loadMoveOn, type MoveOnRead } from './moveOnWays.ts';
import type { PackPlaceEntry } from './placeFromPack.ts';
import type { LocationsAtHand } from './placeRules.ts';
import { moveOnStart, wayStatesOf, type MoveOnFrom, type WayStates } from './wayStates.ts';

const sameSet = (a: ReadonlySet<string>, b: ReadonlySet<string>) => a.size === b.size && [...a].every((x) => b.has(x));
const sameStates = (a: WayStates, b: WayStates) => sameSet(a.open, b.open) && sameSet(a.opened, b.opened);
type Start = NonNullable<Awaited<ReturnType<typeof moveOnStart>>>;
const startKey = (start: Start) => {
  const { id, name, pack_id: pack, pack_entry_id: entry } = start.herePlace.data;
  return JSON.stringify([start.visits.data.map((v) => [v.group_number, v.place_id]), [id, name, pack, entry]]);
};

/**
 * The GM's Move on as it opens (FB-3, #1369; F-061): read from the rows the GM's Scene's slice already holds (`from`,
 * ST3c), so the ways' reads start at once, while the same rows are read afresh beside them; the read from the slice is
 * kept only where the fresh rows match it, and read again from them where they don't (a slice not yet answered after
 * a change). So it answers as `loadMoveOn` without `from` does, two round trips sooner when the slice is current.
 * Without `from`, it is `loadMoveOn`. `atHand` and `group` are `loadMoveOn`'s.
 */
export async function loadMoveOnChecked(db: Db, campaignId: string, expeditionId: string, from: MoveOnFrom | null, atHand?: (packId: string) => LocationsAtHand | null, group?: number): Promise<MoveOnRead | null> {
  const fromFresh = () => loadMoveOn(db, campaignId, expeditionId, undefined, undefined, atHand, group);
  if (!from) return fromFresh();
  const [guess, fresh, freshStates, sliceStart] = await Promise.all([
    loadMoveOn(db, campaignId, expeditionId, from, undefined, atHand, group),
    moveOnStart(db, campaignId, expeditionId, undefined, group),
    db.from('way_states').select('route_entry_id, state, pack_id').eq('campaign_id', campaignId).eq('undone', false),
    moveOnStart(db, campaignId, expeditionId, from, group),
  ]);
  if (!fresh) return null;
  const packId = String(fresh.herePlace.data.pack_id);
  const statesOf = (rows: readonly Record<string, unknown>[]) => wayStatesOf(rows.filter((w) => w.pack_id === packId), []);
  const same = guess !== null && sliceStart !== null && !freshStates.error && startKey(fresh) === startKey(sliceStart) && sameStates(statesOf(freshStates.data ?? []), statesOf(from.wayStates));
  return same ? guess : fromFresh();
}

/**
 * The pack's entry of a far end, as a place is made from it (`loadReadablePlaceEntry`'s answer: the readable part, its
 * `type` by the pack's version), taken from the chain Move on read (FB-3, #1369; F-065): a move to a place the campaign
 * has not made yet makes it without reading the pack again. Null when the chain does not start at that entry.
 */
export function farEntryOf(read: Pick<MoveOnRead, 'farChains'>, id: string): PackPlaceEntry | null {
  const first = read.farChains.get(id)?.[0];
  return first && first.entryId === id ? { packId: first.packId, packEntryId: first.entryId, name: first.name.trim(), data: readablePart(first.data) } : null;
}
