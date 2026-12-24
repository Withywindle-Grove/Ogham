// The link of the picture that a dungeon level's grid lies on (DungeonMap.tsx).
import { useEffect, useState } from 'react';
import { assetPath, fileLinks, forgetFileLinks } from '../core/files.ts';
import type { Db } from '../core/supabase.ts';

/** `src`: null while it is asked for, and when it couldn't be read (`failed`). */
export function useGridPicture(db: Db, campaignId: string, assetId: string | null): { src: string | null; failed: boolean; again: () => void } {
  const [link, setLink] = useState<{ assetId: string; src: string | null } | null>(null);
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!assetId) return;
    let live = true;
    const path = assetPath(campaignId, assetId);
    void fileLinks(db, [path]).then((links) => live && setLink({ assetId, src: links.get(path) ?? null }));
    return () => {
      live = false;
    };
  }, [db, campaignId, assetId, round]);
  const now = link && link.assetId === assetId ? link : null;
  return {
    src: now?.src ?? null,
    failed: !!now && !now.src,
    again: () => {
      if (assetId) forgetFileLinks(assetPath(campaignId, assetId));
      setRound((n) => n + 1);
    },
  };
}
