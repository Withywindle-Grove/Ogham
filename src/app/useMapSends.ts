// What the GM's open dungeon map sends (DungeonMap.tsx): the doors of each level (#1791) and the players' copy of each
// level whose explored or revealed squares changed (sb-1; usePlayersCopies.ts).
import { useEffect, useMemo } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { loadTakeBacks, tookBackBetween } from '../modules/expedition/takeBacks.ts';
import type { MapRead } from './dungeonMapRead.ts';
import { useSentDoors } from './useLevelDoors.ts';
import { usePlayersCopies, type CopyMaker } from './usePlayersCopies.ts';

/** `read`: the map's own, the same object until the next; `onReadAgain` asks for that. True: something did not go. `noPicture`: the
 *  grids of the levels that players have no picture of, as the last sends found. */
export function useMapSends({
  db,
  user,
  campaignId,
  read,
  make,
  onReadAgain,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  read: MapRead | null;
  make?: CopyMaker;
  onReadAgain: () => void;
}): { doorsFailed: boolean; copiesFailed: boolean; noPicture: ReadonlySet<string> } {
  const painted = useMemo(() => read && { ...read, levels: read.levels.levels, shownWays: read.levels.shownWays }, [read]);
  const copies = usePlayersCopies({ db, user, campaignId, read: painted, make, onReadAgain });
  // Which door is which way. A copy may go before them; the effect below covers that.
  const doors = useSentDoors(db, user, campaignId, read?.levels ?? null);
  // A door they prove to be hidden holds back a copy that went just before them, with no line in the log: read again. Read
  // again too when that can't be told, so players are not left with no picture until the GM's next change.
  useEffect(() => {
    if (!doors.sent || !read) return;
    let live = true;
    const grids = read.levels.levels.flatMap((l) => (l.grid ? [l.grid.id] : []));
    void loadTakeBacks(db, campaignId).then((now) => {
      if (live && (!now || tookBackBetween(read.asOf, now, grids))) onReadAgain();
    });
    return () => {
      live = false;
    };
    // Once for each time the doors went, against the read they were sent from.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
  }, [db, campaignId, doors.sent, onReadAgain]);
  return { doorsFailed: doors.failed, copiesFailed: copies.failed, noPicture: copies.none };
}
