// Of two lines of one person or hoard, the one a sheet's edit row opens: the line players see, or were shown before (#2673),
// as on the place page (GmPlacePage.tsx). While that is still being read, or when it can't be, the tap says so.
import { useEffect, useRef, type RefObject } from 'react';
import type { Db } from '../core/supabase.ts';
import type { Piece } from '../modules/expedition/placePlay.ts';
import { lineToEdit } from '../modules/expedition/shownBefore.ts';
import { useShownBefore, type ShownBefore } from './useShownBefore.ts';

type Lines = { pieces: readonly Piece[]; before: ShownBefore | null };

/** The sheets' `onEdit`. The sheets need it before the page knows if one is open: `useLinesShown` then keeps `linesRef` current. */
export function usePlayersLine(onEdit: (line: Piece) => void, sayUnread: () => void) {
  const linesRef = useRef<Lines>({ pieces: [], before: null });
  const editPiece = (piece: Piece): boolean => {
    const { pieces, before } = linesRef.current;
    const line = lineToEdit(piece, pieces, before?.lines ?? null);
    if (line) onEdit(line);
    else {
      before?.retry();
      sayUnread();
    }
    return line !== null;
  };
  return { linesRef, editPiece };
}

/** `open`: one of those sheets stands open; only then is it read which lines were shown before. */
export function useLinesShown(linesRef: RefObject<Lines>, db: Db, pieces: readonly Piece[], open: boolean): void {
  const before = useShownBefore(db, pieces, open);
  useEffect(() => {
    linesRef.current = { pieces, before };
  });
}
