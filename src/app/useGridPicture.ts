// The picture that a dungeon level's grid lies on (DungeonMap.tsx), and a pack's own picture of a level (#2044), which the
// place page's map tile shows too (PlaceMap.tsx).
import { useEffect, useState } from 'react';
import { assetPath, fileLinks, forgetFileLinks } from '../core/files.ts';
import type { Db } from '../core/supabase.ts';
import type { LevelGridRow } from '../modules/expedition/levelGrids.ts';
import { sourceKey, type LevelSource } from '../modules/expedition/levelPictures.ts';
import { readPackPicture } from '../modules/expedition/placeMap.ts';
import { cutPicture, type CutTo } from './cutPicture.ts';

/** `missing`: the pack's files hold no such picture, or this device can't read it. */
export type PackPictureRead = { state: 'loading' | 'missing' | 'failed' } | { state: 'ready'; src: string; pixels: number };

/** A pack's picture of a level, cut to its part (`cutPicture`); null: none is asked for. */
export function usePackPicture(db: Db, source: LevelSource | null, to: CutTo | null): { read: PackPictureRead | null; again: () => void } {
  const [read, setRead] = useState<{ key: string; value: PackPictureRead } | null>(null);
  const [round, setRound] = useState(0);
  const pack = source?.from === 'pack' ? source : null;
  const key = pack ? `${sourceKey(pack)}:${to ? `${to.width}x${to.height}x${to.pixels ?? ''}` : ''}:${round}` : '';
  useEffect(() => {
    if (!pack) return;
    let live = true;
    let src: string | null = null;
    void (async (): Promise<PackPictureRead> => {
      const file = await readPackPicture(db, pack.path);
      if (file === 'missing' || file === 'failed') return { state: file };
      const cut = live ? await cutPicture(file, pack.part, to) : null;
      if (!cut || !live) return { state: 'missing' };
      src = URL.createObjectURL(cut.image);
      return { state: 'ready', src, pixels: cut.pixels };
    })().then((value) => live && setRead({ key, value }));
    return () => {
      live = false;
      if (src) URL.revokeObjectURL(src);
    };
    // The key names the picture, its part, the squares and the try.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
  }, [db, key]);
  return { read: pack ? (read?.key === key ? read.value : { state: 'loading' }) : null, again: () => setRound((n) => n + 1) };
}

export interface GridPicture {
  /** Null while it is asked for, and when it couldn't be read (`failed`). */
  src: string | null;
  failed: boolean;
  /** The picture's pixels a square. */
  pixels: number;
  /** It has the names of the rooms on it: the app draws no numbers over it (sfm-2). */
  labelled: boolean;
  /** This side has no picture of the level. */
  none: boolean;
  again: () => void;
}

/**
 * The picture of a level for one side (`source`). The GM falls back to the one kept with the grid where the pack's isn't
 * there. The players' side never does (hard rule 5: that one may have labels): it has none then.
 */
export function useGridPicture(db: Db, campaignId: string, grid: LevelGridRow | null, source: LevelSource, side: 'gm' | 'players'): GridPicture {
  // The players' copy has the grid's own pixels a square; the GM's picture keeps its own, so that its words stay sharp.
  const pack = usePackPicture(db, grid ? source : null, grid && { width: grid.width, height: grid.height, ...(side === 'players' ? { pixels: grid.pixels } : {}) });
  const missing = pack.read?.state === 'missing';
  const none = !!grid && (source.from === 'nothing' || (missing && (side === 'players' || !grid.assetId)));
  const assetId = grid && !none && (source.from === 'kept' || missing) ? grid.assetId : null;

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
  const ready = pack.read?.state === 'ready' ? pack.read : null;
  return {
    src: ready?.src ?? now?.src ?? null,
    failed: assetId ? !!now && !now.src : pack.read?.state === 'failed',
    pixels: ready?.pixels ?? grid?.pixels ?? 1,
    labelled: !!ready && source.from === 'pack' && source.labelled,
    none,
    again: () => {
      if (!assetId) return pack.again();
      forgetFileLinks(assetPath(campaignId, assetId));
      setRound((n) => n + 1);
    },
  };
}
