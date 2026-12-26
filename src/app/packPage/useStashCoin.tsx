// The coin in the Party Stash, for its pop-up (#1881): on the campaign store as it holds it; off it (the GM) read here, and
// again when the log moves or a change says so.
import { useEffect, useState } from 'react';
import type { Db } from '../../core/supabase.ts';
import { loadStashCoin, type Coins } from '../../modules/inventory/purse.ts';
import { useLogVersion } from '../campaignLog.tsx';
import type { StoredPack } from '../PackScreen.tsx';

/** `coins`: null until it is read, and where it can't be (`failed`). */
export function useStashCoin({ db, campaignId, locationId, stored }: { db: Db; campaignId: string; locationId: string; stored: StoredPack | null | undefined }): { coins: Coins | null; failed: boolean; readAgain: () => void } {
  const onStore = stored !== undefined;
  const [read, setRead] = useState<Coins | null | 'failed'>(null);
  const [again, setAgain] = useState(0);
  const logVersion = useLogVersion();
  useEffect(() => {
    if (onStore) return;
    let live = true;
    // A stash always has its purse, so no row is a failed read (`loadStashCoin`). A later read that fails leaves the last.
    const failed = () => live && setRead((last) => last ?? 'failed');
    loadStashCoin(db, campaignId, locationId).then((coins) => (coins ? live && setRead(coins) : failed()), failed);
    return () => {
      live = false;
    };
  }, [db, campaignId, locationId, onStore, logVersion, again]);
  if (stored !== undefined) return { coins: stored?.pack?.stashCoins.get(locationId) ?? null, failed: stored?.failed ?? false, readAgain: () => stored?.retry() };
  return { coins: read === 'failed' ? null : read, failed: read === 'failed', readAgain: () => setAgain((n) => n + 1) };
}
