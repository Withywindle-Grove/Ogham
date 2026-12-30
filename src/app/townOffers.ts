// What a town and its places offer, for the GM's page (#2246, #2256; docs/specs/town.md, TWN3 and TWN7), read from the
// campaign's entries at hand and the setting's own list. Pure.
import { offersOf, type PlaceOffer } from '../modules/expedition/townFields.ts';
import { nameWithoutKey, placesInTown, type PackPlace } from '../modules/expedition/placeTree.ts';
import type { TownRules } from '../modules/expedition/town.ts';
import { commonInTown, gmsLists, type CommonOne, type TownLists } from '../modules/expedition/townLists.ts';
import type { AtHandRead } from './placeLinesAtHand.ts';

export interface TownOffers {
  shops: boolean;
  services: boolean;
}

type Entries = Pick<AtHandRead, 'entries'>;
type At = Pick<PackPlace, 'packId' | 'entryId'>;
const entryAt = (read: Entries, at: At) => read.entries.find((e) => e.kind === 'location' && e.packId === at.packId && e.packEntryId === at.entryId);

/** What one place offers. One whose pack says nothing of it is a shop where a merchant stands in it, as its eye keeps it. */
export function offersAt(read: Entries, at: At, oldIds: readonly string[] = []): PlaceOffer[] {
  const data = entryAt(read, at)?.data ?? {};
  if (data.offers !== undefined) return offersOf(data);
  const ids = [at.entryId, ...oldIds];
  return read.entries.some((e) => e.kind === 'shop' && e.packId === at.packId && typeof e.data.locationId === 'string' && ids.includes(e.data.locationId.trim())) ? ['shop'] : [];
}

/** The setting's common ones in this town. `size`: the campaign's own word for a town with no pack. */
export function commonOf(read: Entries, town: PackPlace | null, rules: TownRules | null, size = ''): CommonOne[] {
  const settlement = town && (entryAt(read, town)?.data.settlement as { size?: unknown } | undefined);
  return commonInTown(rules, typeof settlement?.size === 'string' ? settlement.size : size);
}

/** The GM's lists. `town`: its pack's place; null for a town made by hand, which has the common ones alone. */
export function townLists(read: Entries, places: readonly PackPlace[], town: PackPlace | null, common: readonly CommonOne[]): TownLists {
  const inside = town ? placesInTown(places, town.packId, town.entryId) : [];
  return gmsLists(
    inside.map((place) => {
      const number = place.key?.trim() || null;
      return { key: `place:${place.entryId}`, number, name: number ? nameWithoutKey(number, place.name) : place.name, offers: offersAt(read, place, place.oldIds) };
    }),
    common,
  );
}
