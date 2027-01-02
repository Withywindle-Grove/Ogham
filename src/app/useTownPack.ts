// The pack's places as the GM's page of a town reads them (#2246): the trail, its lists and the map's key.
import { useEffect, useState } from 'react';
import type { Db } from '../core/supabase.ts';
import { loadPackPlaces } from '../modules/expedition/placePlay.ts';
import type { PackPlace } from '../modules/expedition/placeTree.ts';

/** `fromPack`: the town came from a pack; else nothing is read. `packTried`: a read has ended, also with no answer. */
export function useTownPack(db: Db, campaignId: string, fromPack: boolean) {
  const [packPlaces, setPackPlaces] = useState<readonly PackPlace[] | null>(null);
  const [packTried, setPackTried] = useState(false);
  const [packTry, setPackTry] = useState(0);
  useEffect(() => {
    if (!fromPack) return;
    let live = true;
    void loadPackPlaces(db, campaignId).then((found) => {
      if (!live) return;
      setPackPlaces(found);
      setPackTried(true);
    });
    return () => {
      live = false;
    };
  }, [db, campaignId, fromPack, packTry]);
  return { packPlaces, packTried, readAgain: () => setPackTry((n) => n + 1) };
}
