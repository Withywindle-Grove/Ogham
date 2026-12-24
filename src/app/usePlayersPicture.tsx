// The picture of a level shown whole on the GM's Players' view (#1816). Players read nothing of what such a level leaves
// out, so the view can't darken it from their read: it shows the copy players get, made here the same way (the secret
// doors painted over, the rest covered with the map's own rock).
import { useEffect, useMemo, useState } from 'react';
import type { Db } from '../core/supabase.ts';
import type { BigMapLevel, GridMoveRow } from '../modules/expedition/bigMap.ts';
import type { Square } from '../modules/expedition/dungeonMaps.ts';
import { sourceKey } from '../modules/expedition/levelPictures.ts';
import { copyCleared, copyKey, wholeRooms, type RevealRow } from '../modules/expedition/playersMap.ts';
import { makeCopyOnDevice, type CopyMaker } from './usePlayersCopies.ts';

/** `src`: the picture; null while it is made or when it couldn't be, and then the picture it is made from shows with every
 *  square but `cleared` dark. */
export interface PlayersPicture {
  src: string | null;
  cleared: Square[];
}

/** The copy as group `group`'s players get it, for `level` (null: none is wanted, and none is given). */
export function usePlayersPicture({
  db,
  campaignId,
  level,
  moves,
  reveals,
  group,
  make = makeCopyOnDevice,
}: {
  db: Db;
  campaignId: string;
  level: BigMapLevel | null;
  moves: readonly GridMoveRow[] | null;
  reveals: readonly RevealRow[] | null;
  group: number;
  make?: CopyMaker;
}): PlayersPicture | null {
  const wanted = useMemo(() => {
    const grid = level?.grid;
    if (!level || !grid || !moves || !reveals) return null;
    const cleared = copyCleared(moves, reveals, grid.id, group);
    const rooms = wholeRooms(reveals, grid.id, level.rooms);
    return { grid, cleared, rooms, unfound: level.unfound, source: level.pictures.players, key: `${grid.id}:${sourceKey(level.pictures.players)}:${copyKey(cleared, grid.width, grid.height, level.unfound, rooms !== null)}` };
  }, [level, moves, reveals, group]);
  const [made, setMade] = useState<{ key: string; src: string | null } | null>(null);
  const key = wanted?.key ?? null;
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    let src: string | null = null;
    void make(wanted.grid, wanted.cleared, campaignId, db, wanted.unfound, wanted.rooms, wanted.source).then((image) => {
      if (!live) return;
      src = image && image !== 'none' ? URL.createObjectURL(image) : null;
      setMade({ key: wanted.key, src });
    });
    return () => {
      live = false;
      if (src) URL.revokeObjectURL(src);
      setMade(null);
    };
    // The key names all the copy is made from: a read of the same again makes none.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
  }, [db, campaignId, key, make]);
  if (!level) return null;
  return { src: made && made.key === key ? made.src : null, cleared: wanted?.cleared ?? [] };
}
