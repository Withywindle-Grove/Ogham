// The GM's read of a town's shop (#2260; GmTownShopPopUp.tsx): what stands round it once, when the pop-up opens, and the
// shop with its town again after each change, whose prices the database works out.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Db } from '../core/supabase.ts';
import type { Place } from '../modules/expedition/placePlay.ts';
import { loadActorNames } from '../modules/expedition/statusPlay.ts';
import { loadMadePlace, loadTownNow } from '../modules/expedition/townPlaces.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { loadGmShopAsks, type GmShopAsk } from '../modules/requests/townOrders.ts';
import { loadGmServices, type GmServiceRow } from '../modules/requests/townServices.ts';
import { loadTownShop, type TownShop } from '../modules/requests/townShops.ts';
import { loadCampaignSetting } from './campaignSetting.ts';
import { shopAt, type ShopAt } from './gmShopRows.ts';

/** What is read once, when the pop-up opens. */
interface Around {
  setting: CampaignSetting;
  at: ShopAt | null;
  names: ReadonlyMap<string, string>;
  asks: readonly GmShopAsk[];
  /** The hidden lines of a place that is a shop alone. */
  services: readonly GmServiceRow[];
  /** The place's own row in the campaign; null: not made yet. */
  placeId: string | null;
}
/** What each change is read again for. */
interface Now {
  town: Place;
  shop: TownShop | null;
}

export function useGmTownShop(db: Db, userId: string, { campaignId, townId, shopKey }: { campaignId: string; townId: string; shopKey: string }) {
  const [around, setAround] = useState<Around | null>(null);
  const [now, setNow] = useState<Now | null>(null);
  const [failed, setFailed] = useState(false);
  const [again, setAgain] = useState(0);
  // The newest read that was asked, and the newest drawn: an older answer never takes a newer one's place.
  const reads = useRef({ asked: 0, drawn: 0 });
  const readShop = useCallback(
    async (at: ShopAt | null): Promise<boolean> => {
      const mine = ++reads.current.asked;
      const [town, shop] = await Promise.all([loadTownNow(db, townId), at ? loadTownShop(db, { campaignId, townId, shop: at.shop }) : { shop: null }]).catch(() => [null, null] as const);
      if (mine < reads.current.drawn) return true;
      if (!town || !shop) return false;
      reads.current.drawn = mine;
      setNow({ town, shop: shop.shop });
      return true;
    },
    [db, campaignId, townId],
  );

  useEffect(() => {
    let live = true;
    const read = async () => {
      const [inPlay, town, names, asks, services] = await Promise.all([loadCampaignSetting(db, userId, campaignId), loadTownNow(db, townId), loadActorNames(db, campaignId), loadGmShopAsks(db, campaignId), loadGmServices(db, { campaignId, townId, key: shopKey })]);
      if (!inPlay || !town || !names || !asks || !services) return null;
      const at = shopAt(shopKey, town.pack?.packId ?? null, inPlay);
      const made = at?.place ? await loadMadePlace(db, campaignId, at.place) : { id: null };
      if (!made || !live || !(await readShop(at))) return null;
      const lines = services.services && !services.services.own ? services.services.rows.filter((row) => row.special) : [];
      return { setting: inPlay, at, names, asks, services: lines, placeId: made.id };
    };
    void read().then(
      (found) => live && (found ? setAround(found) : setFailed(true)),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [db, userId, campaignId, townId, shopKey, again, readShop]);

  return {
    around,
    now,
    failed,
    /** The shop as it is after a change; a read that failed says so in its place. */
    readNow: async () => {
      if (!(await readShop(around?.at ?? null))) setFailed(true);
    },
    retry: () => {
      setFailed(false);
      setAround(null);
      setAgain((n) => n + 1);
    },
  };
}
