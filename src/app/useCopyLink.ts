// The link of the players' copy of a dungeon level (sb-1, #959), for the card and the open map.
import { useEffect, useState } from 'react';
import { assetPath, fileLinks, forgetFileLinks } from '../core/files.ts';
import type { Db } from '../core/supabase.ts';
import { COPY_WAIT_MS } from './usePlayersCopies.ts';

/** How long after a change the copy's link is made again: the GM's short wait, and time to send it. */
export const COPY_AGAIN_MS = COPY_WAIT_MS + 3000;

/**
 * The copy's link for a level: made again when what players see of it changes, and once more a little later. None
 * while the copy is held back (`assetId` null, HO-1): the frame waits until the GM's device sends it again.
 */
export function useCopyLink(db: Db, campaignId: string, assetId: string | null, readKey: string): { src: string | null; failed: boolean; retry: () => void } {
  const [round, setRound] = useState(0);
  const [link, setLink] = useState<{ key: string; src: string | null } | null>(null);
  const key = `${assetId}:${readKey}:${round}`;
  useEffect(() => {
    if (!assetId) return;
    const path = assetPath(campaignId, assetId);
    let live = true;
    const fetchLink = () => {
      forgetFileLinks(path);
      void fileLinks(db, [path]).then((links) => live && setLink({ key, src: links.get(path) ?? null }));
    };
    fetchLink();
    const later = setTimeout(fetchLink, COPY_AGAIN_MS);
    return () => {
      live = false;
      clearTimeout(later);
    };
  }, [db, campaignId, assetId, key]);
  const shown = assetId && link?.key === key ? link : null;
  return { src: shown?.src ?? null, failed: !!shown && !shown.src, retry: () => setRound((n) => n + 1) };
}
