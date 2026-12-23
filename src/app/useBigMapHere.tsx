// Whether the GM's dungeon map opens where the party stands (DM4), read by the GM's place page and Travel (#957, #1792).
import { useEffect, useState } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { loadBigMapLevels, type BigMapLevels } from '../modules/expedition/bigMap.ts';
import { useLogVersion } from './campaignLog.tsx';
import { useSentDoors } from './useLevelDoors.ts';

/** What the GM's place page knows of the map where the party stands (`useBigMapHere`). */
export interface BigMapHere {
  /** The big map opens here (DM4): the place is on a dungeon level that keeps a grid. */
  opens: boolean;
  /** The dungeon, once its doors are with the database: only then are its held pictures made (`HeldPictures`). `readAt`:
   *  when its read began (`performance.now()`). */
  doorsSent: { dungeon: BigMapLevels; readAt: number } | null;
}

/**
 * Whether the big map opens here (DM4): the place is on a dungeon level that keeps a grid. Read only while `on` (a
 * dungeon mode, the party's own place), again with the log. Not until read, and not when it can't be read: the map tile
 * and Move on then stay as built. The dungeon's doors are sent from here too (`useSentDoors`): the GM stands in it.
 */
export function useBigMapHere(db: Db, user: CurrentUser, campaignId: string, place: { pack?: { packId: string; entryId: string } | null } | null, on: boolean): BigMapHere {
  const logVersion = useLogVersion();
  const packKey = place?.pack ? `${place.pack.packId}:${place.pack.entryId}` : '';
  const [here, setHere] = useState<{ key: string; dungeon: BigMapLevels | null; readAt: number } | null>(null);
  useEffect(() => {
    if (!on || !place?.pack) return;
    let live = true;
    const readAt = performance.now();
    void loadBigMapLevels(db, campaignId, place).then((found) => live && setHere({ key: packKey, dungeon: found && found !== 'none' ? found : null, readAt }));
    return () => {
      live = false;
    };
    // The key names the place.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
  }, [db, campaignId, packKey, on, logVersion]);
  const dungeon = on && here?.key === packKey ? here.dungeon : null;
  const { sent } = useSentDoors(db, user, campaignId, dungeon);
  return { opens: !!dungeon?.levels[dungeon.at]?.grid, doorsSent: sent && dungeon && here ? { dungeon, readAt: here.readAt } : null };
}
