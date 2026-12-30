// What a town and its places offer (#2246; docs/specs/town.md, TWN3 and TWN7), read from the campaign's entries at hand
// and the setting's own list: whether Shops and Services have anything in them. Pure.
import { offersOf } from '../modules/expedition/townFields.ts';
import { placesInTown, type PackPlace } from '../modules/expedition/placeTree.ts';
import { townPlacesOf, type TownRules } from '../modules/expedition/town.ts';
import type { AtHandRead } from './placeLinesAtHand.ts';

export interface TownOffers {
  shops: boolean;
  services: boolean;
}

/** `town`: its pack's place; null for a town made by hand, which has the setting's common ones alone. */
export function townOffers(read: Pick<AtHandRead, 'entries'>, places: readonly PackPlace[], town: PackPlace | null, rules: TownRules | null): TownOffers {
  const named = new Set(
    (town ? placesInTown(places, town.packId, town.entryId) : []).flatMap((place) => {
      const entry = read.entries.find((e) => e.kind === 'location' && e.packId === place.packId && e.packEntryId === place.entryId);
      return entry ? offersOf(entry.data) : [];
    }),
  );
  const common = townPlacesOf(rules);
  return {
    shops: named.has('shop') || common.some((p) => p.group === 'shop'),
    services: named.has('service') || common.some((p) => p.group === 'other') || !!rules?.services.some((s) => s.kind === 'other'),
  };
}
