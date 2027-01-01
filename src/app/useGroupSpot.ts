// Where a group on an expedition stands in a town, and what that place offers (TWN3, TWN6; the last review, 6): the
// tiles of a shop, a service or an inn are there with the party as between expeditions. A player is sent the place's
// name and the town's names, never its row in them: so the name picks the row. No name says that a place has lodging, so the
// database is asked for its inn; where two places have the name, it is asked for all that they offer, and answers for the
// one where the character stands. It is asked once for each place, and again when a pack or the rules change, not at each
// move of the log: what is known stays until the new answer comes.
import { useEffect, useState } from 'react';
import type { Db } from '../core/supabase.ts';
import type { PlaceOffer } from '../modules/expedition/townFields.ts';
import type { TownName } from '../modules/expedition/townNames.ts';
import { loadOpenInn } from '../modules/requests/townInn.ts';
import { loadOpenServices } from '../modules/requests/townServices.ts';
import { loadOpenShop } from '../modules/requests/townShops.ts';
import { useRulesEpoch } from './campaignSetting.ts';

export interface GroupSpot {
  key: string;
  name: string;
  offers: readonly PlaceOffer[];
}

/** `spot` undefined: not known yet; null: the group is at no place that the names hold. */
export interface GroupSpotRead {
  spot: GroupSpot | null | undefined;
  failed: boolean;
  again: () => void;
}

/** The town's rows that may be the place of this name: those the group was told of. Pure. */
export const rowsOfPlace = (names: readonly TownName[] | null | undefined, place: string | null | undefined): readonly TownName[] => (names && place ? names.filter((name) => name.listed && !name.common && name.name === place) : []);

async function spotOf(db: Db, campaignId: string, who: string, rows: readonly TownName[], asPlayer?: string): Promise<GroupSpot | null | 'failed'> {
  const two = rows.length > 1;
  const found = await Promise.all(
    rows.map(async (row): Promise<GroupSpot | 'failed'> => {
      const at = { campaignId, who, key: row.key };
      const [shop, service, inn] = await Promise.all([
        row.shop && two ? loadOpenShop(db, at, asPlayer) : { shop: row.shop || null },
        row.service && two ? loadOpenServices(db, at, asPlayer) : { services: row.service || null },
        loadOpenInn(db, at, asPlayer),
      ]);
      if (!shop || !service || !inn) return 'failed';
      return { key: row.key, name: row.name, offers: [...(shop.shop ? (['shop'] as const) : []), ...(service.services ? (['service'] as const) : []), ...(inn.inn ? (['lodging'] as const) : [])] };
    }),
  );
  const open = found.find((one) => one !== 'failed' && one.offers.length > 0);
  if (open || found.includes('failed')) return open ?? 'failed';
  return { key: rows[0]!.key, name: rows[0]!.name, offers: [] };
}

/** `place`: the name of the place where the group stands, as the reader was sent it; null where this is not asked. `names` null: not read yet. */
export function useGroupSpot(db: Db, { campaignId, who, place, names, asPlayer }: { campaignId: string; who: string; place: string | null; names: readonly TownName[] | null; asPlayer?: string | undefined }): GroupSpotRead {
  const rows = rowsOfPlace(names, place);
  const of = rows.length === 0 ? '' : JSON.stringify([campaignId, who, asPlayer, rows.map((row) => [row.key, row.shop, row.service])]);
  const rulesEpoch = useRulesEpoch(campaignId);
  const [tries, setTries] = useState(0);
  const [read, setRead] = useState<{ of: string; spot: GroupSpot | null | 'failed' }>({ of: '', spot: null });
  useEffect(() => {
    if (!of) return;
    let live = true;
    const answer = (spot: GroupSpot | null | 'failed') => live && setRead((had) => (spot === 'failed' && had.of === of && had.spot !== 'failed' ? had : { of, spot }));
    void spotOf(db, campaignId, who, rows, asPlayer).then(answer, () => answer('failed'));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `of` names all that is read
  }, [db, of, tries, rulesEpoch]);
  const again = () => {
    setRead({ of: '', spot: null });
    setTries((n) => n + 1);
  };
  if (!of) return { spot: null, failed: false, again };
  const spot = read.of === of ? read.spot : undefined;
  return { spot: spot === 'failed' ? undefined : spot, failed: spot === 'failed', again };
}
