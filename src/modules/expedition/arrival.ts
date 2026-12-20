// The settlement the party has reached during an expedition (STL4, #1142; ts-4; page 87, 87-D2): the GM's arrival card
// names it. Read from the GM's Scene slice's rows (the expedition's group places and their places), as the town reads
// each group's place (`partyInSettlement`): each group's newest visit. Pure.
import { isSettlement, toPlace, type Place } from './placePlay.ts';

/**
 * The settlement every group of the expedition stands at (the pack's mark, or Safe or Hostile: `isSettlement`); null
 * when a group stands elsewhere, at no place, or the groups stand apart. `visits`: the expedition's group places, each
 * group's newest first (as the slice sends them).
 */
export function settlementReached(visits: readonly Record<string, unknown>[], places: readonly Record<string, unknown>[]): Place | null {
  const seen = new Set<number>();
  let reached: Place | null = null;
  for (const visit of visits) {
    const group = Number(visit.group_number);
    if (seen.has(group)) continue;
    seen.add(group);
    const row = typeof visit.place_id === 'string' ? places.find((p) => p.id === visit.place_id) : undefined;
    if (!row) return null;
    const place = toPlace(row, null);
    if (!isSettlement(place) || (reached && reached.id !== place.id)) return null;
    reached = place;
  }
  return reached;
}

/** Not now, kept on the device for that expedition and that place: the card comes once per arrival. */
export const arrivalKey = (expeditionId: string, placeId: string): string => `${expeditionId}:${placeId}`;
