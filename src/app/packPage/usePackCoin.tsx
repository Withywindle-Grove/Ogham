// The coin of the character on the Pack page (#1874): on the campaign store as it holds it; off it (the GM) read here, and
// again when the log moves, the tab shows, or a purse sheet says so. A purse that can't be read is null: no Purse tile.
import { useEffect, useState } from 'react';
import type { Db } from '../../core/supabase.ts';
import { loadPurse, type Coins } from '../../modules/inventory/purse.ts';
import { useTabShowings } from '../../ui/tabShown.ts';
import { useLogVersion } from '../campaignLog.tsx';
import type { StoredPack } from '../PackScreen.tsx';

export interface PackCoin {
  coins: Coins | null;
  answered: boolean;
  /** Coin moved: read it again. */
  readAgain: () => void;
}

export function usePackCoin({ db, campaignId, carrierId, stored }: { db: Db; campaignId: string; carrierId: string; stored: StoredPack | null | undefined }): PackCoin {
  const onStore = stored !== undefined;
  const [read, setRead] = useState<{ coins: Coins | null } | null>(null);
  const [again, setAgain] = useState(0);
  const logVersion = useLogVersion();
  const showings = useTabShowings();
  useEffect(() => {
    if (onStore) return;
    let live = true;
    loadPurse(db, campaignId, carrierId).then(
      (coins) => live && setRead({ coins: coins ?? {} }),
      () => live && setRead({ coins: null }),
    );
    return () => {
      live = false;
    };
  }, [db, campaignId, carrierId, onStore, logVersion, showings, again]);
  if (stored !== undefined) return { coins: stored?.pack ? (stored.pack.purses.get(carrierId) ?? {}) : null, answered: true, readAgain: () => stored?.retry() };
  return { coins: read?.coins ?? null, answered: read !== null, readAgain: () => setAgain((n) => n + 1) };
}
