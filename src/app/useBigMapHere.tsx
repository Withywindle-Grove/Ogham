// Whether the GM's big map opens where the party stands (DM4), and the dungeon there once its doors are with the
// database, for the pictures held back (`HeldPictures`). The place page's; the map itself is DungeonMap.tsx.
import { useCallback, useEffect, useState } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { loadBigMapLevels, type BigMapLevels } from '../modules/expedition/bigMap.ts';
import { loadTakeBacks, type TakeBacks } from '../modules/expedition/takeBacks.ts';
import { useLogVersion } from './campaignLog.tsx';
import { openOnScreen } from './copySends.ts';
import { HELD_RETRY_MS } from './HeldPictures.tsx';
import { useDrawnGrids } from './useDrawnGrids.ts';
import { useDrawnTile, type DrawnTileHere } from './useDrawnTile.ts';
import { useSentDoors } from './useLevelDoors.ts';

/** What the GM's place page knows of the map where the party stands (`useBigMapHere`). */
export interface BigMapHere {
  /** The big map opens here (DM4): the place is on a dungeon level that keeps a grid. */
  opens: boolean;
  /** The dungeon, once its doors are with the database: only then are its held pictures made (`HeldPictures`). `asOf`: the
   *  take-backs counted before it was read (#1925), null when they couldn't be; `readAt`: when its read began
   *  (`performance.now()`); `onReadAgain` reads it again. */
  doorsSent: { dungeon: BigMapLevels; asOf: TakeBacks | null; readAt: number; onReadAgain: () => void } | null;
  /** The level's own tile, where the app draws it (#1864); 'wait': not known yet. */
  tile: DrawnTileHere | 'wait' | null;
}

/**
 * Whether the big map opens here (DM4): the place is on a dungeon level that keeps a grid. Read only while `on` (a
 * dungeon mode, the party's own place), again with the log. Not until read, and not when it can't be read: the map tile
 * and Move on then stay as built. A later read that fails keeps the one before and is tried again after a while: a held
 * picture waits for it (#1925). The dungeon's doors are sent from here too (`useSentDoors`): the GM stands in it.
 * A level that the app draws gets its grid here first (`useDrawnGrids`; not where `mayDraw` is false, as in a retired
 * campaign), so its map opens on the first visit. `group`: the page's, whose part of the level the tile shows.
 */
export function useBigMapHere(db: Db, user: CurrentUser, campaignId: string, place: { pack?: { packId: string; entryId: string } | null } | null, on: boolean, { group = 1, regionalTables, mayDraw = true }: { group?: number; regionalTables?: Record<string, unknown> | undefined; mayDraw?: boolean } = {}): BigMapHere {
  const logVersion = useLogVersion();
  const packKey = place?.pack ? `${place.pack.packId}:${place.pack.entryId}` : '';
  const [here, setHere] = useState<{ key: string; dungeon: BigMapLevels | null; asOf: TakeBacks | null; readAt: number } | null>(null);
  const [round, setRound] = useState(0);
  const onReadAgain = useCallback(() => setRound((n) => n + 1), []);
  useEffect(() => {
    if (!on || !place?.pack) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const readAt = performance.now();
    const load = async () => {
      // Counted first and alone, as the big map does (`loadMapRead`; hard rule 5).
      const asOf = await loadTakeBacks(db, campaignId);
      const found = await loadBigMapLevels(db, campaignId, place);
      if (!live) return;
      if (!found) timer = setTimeout(onReadAgain, HELD_RETRY_MS);
      setHere((before) => (!found && before?.key === packKey ? before : { key: packKey, dungeon: found && found !== 'none' ? found : null, asOf, readAt }));
    };
    void load();
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // The key names the place.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
  }, [db, campaignId, packKey, on, round, onReadAgain, logVersion]);
  const dungeon = on && here?.key === packKey ? here.dungeon : null;
  // This dungeon's held pictures are the place page's, not the campaign's (`CampaignDoors`); while the next place of
  // a pack is read, the one before it still is.
  const gridIds = (on && place?.pack ? here?.dungeon : null)?.levels.flatMap((l) => (l.grid ? [l.grid.id] : [])).join(' ') ?? '';
  useEffect(() => (gridIds ? openOnScreen(gridIds.split(' ')) : undefined), [gridIds]);
  const { sent } = useSentDoors(db, user, campaignId, dungeon);
  const drawing = useDrawnGrids(db, user, campaignId, mayDraw ? dungeon : null, regionalTables, onReadAgain);
  const tile = useDrawnTile(db, campaignId, dungeon, group);
  const unread = on && !!place?.pack && here?.key !== packKey;
  const opens = !!dungeon?.levels[dungeon.at]?.grid;
  return { opens, tile: unread || (drawing && !opens) ? 'wait' : tile, doorsSent: sent && dungeon && here ? { dungeon, asOf: here.asOf, readAt: here.readAt, onReadAgain } : null };
}
