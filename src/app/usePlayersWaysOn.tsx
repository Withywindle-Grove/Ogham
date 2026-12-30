// A player's ways on, read (plan dec-9-the-players-scene, row P2; #1690). `campaign_ways_on` through `loadWaysOn` sends
// nothing a player may not have: no hidden way, no unshown far end's name, no obstacle, no pack id, and no way at all
// before something of the place the group is at has been shown to it (mc-28b). The players' Travel lists them
// (PlayersSuggestions.tsx).
import { useEffect, useState } from 'react';
import type { Db } from '../core/supabase.ts';
import { loadWaysOn, type WayOn } from '../modules/library/waysOn.ts';
import { useLogVersion } from './campaignLog.tsx';
import { usePlayersScene } from './useCampaignStore.ts';

/** The players' ways as last read well, and how the newest read went. */
export interface WaysRead {
  /** The last list read well; null until one has been. */
  ways: readonly WayOn[] | null;
  /** The newest read failed (the list above, if any, is an older one). */
  failed: boolean;
  /** Read again (PL9's Try again). */
  retry: () => void;
}

/** Ways read for a screen emptied by a refusal: none. */
const NO_WAYS: readonly WayOn[] = Object.freeze([]);

/**
 * The reader's ways on, so the list follows the GM. A failed read keeps the last good list (PL9: nothing is emptied and
 * nothing is guessed). On the store, after a move or an eye, there is none until the ways are read anew (#2318: the old
 * place's never stand under a new one). Reads nothing when `enabled` is false (the GM, who has Move on). With `storeUser` (a player's
 * own Scene, perf P2) they come from the campaign store, read again on the campaign's tick; a refused read empties
 * them. Without it (the GM's view as a player, ⚑ 17: `asPlayer`) they are read here, again whenever the log moves.
 */
export function usePlayersWaysOn(db: Db, campaignId: string, enabled: boolean, asPlayer?: string, storeUser: string | null = null): WaysRead {
  const scene = usePlayersScene(db, enabled ? storeUser : null, campaignId);
  const own = useWaysRead(db, campaignId, enabled && storeUser === null, asPlayer);
  if (storeUser === null) return own;
  return { ways: scene.status === 'refused' ? NO_WAYS : (scene.value?.ways ?? null), failed: scene.failed, retry: scene.retry };
}

/** The ways on read on their own, when the Scene opens and again whenever the log moves (a piece shown, a move made). */
function useWaysRead(db: Db, campaignId: string, enabled: boolean, asPlayer: string | undefined): WaysRead {
  const logVersion = useLogVersion();
  const [version, setVersion] = useState(0);
  const [read, setRead] = useState<{ ways: readonly WayOn[] | null; failed: boolean }>({ ways: null, failed: false });
  useEffect(() => {
    if (!enabled) return;
    let current = true;
    void loadWaysOn(db, campaignId, asPlayer).then((ways) => {
      if (!current) return;
      setRead((was) => (ways ? { ways, failed: false } : { ways: was.ways, failed: true }));
    });
    return () => {
      current = false;
    };
  }, [db, campaignId, enabled, asPlayer, logVersion, version]);
  return { ...read, retry: () => setVersion((v) => v + 1) };
}
