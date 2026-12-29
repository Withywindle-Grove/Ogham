// The place the GM picked on a new campaign's first Scene, before the first Start (#2381). It may be one players do not
// know of, so it is kept in memory only, never on the device or in the database: it lasts over a look at another tab,
// and goes with the page or with the person who picked it.
import type { Place } from '../modules/expedition/placePlay.ts';
import type { PackPlace } from '../modules/expedition/placeTree.ts';

/** A place an expedition can start at: a campaign's place, a pack's, or a name typed. */
export type StartPlace = { kind: 'place'; place: Place } | { kind: 'pack'; place: PackPlace } | { kind: 'other'; name: string };

const kept = new Map<string, StartPlace>();
let owner: string | null = null;

export const firstPlaceOf = (campaignId: string): StartPlace | null => kept.get(campaignId) ?? null;

export function keepFirstPlace(campaignId: string, place: StartPlace | null): void {
  if (place) kept.set(campaignId, place);
  else kept.delete(campaignId);
}

/** Who is signed in on this device now: another person's picks go, and all of them when nobody is. */
export function keepFirstPlacesOf(userId: string | null): void {
  if (userId === null || userId !== owner) kept.clear();
  owner = userId;
}
