// The GM's big map closes after the turn that is tapped on it (pts-13; DungeonMap.tsx): once the clock has moved, and once
// the map has read what the turn's plans explored. Closing sends the players' copy of that (`usePlayersCopies`, whose
// effect runs before this one: call this hook after it), and no other screen sends a copy that only grew.
import { useEffect, useRef, useState } from 'react';

export function useCloseAfterTurn({ turnAt, readAt, onClose }: { turnAt: number; /** The turn the newest read was made at; undefined: none yet. */ readAt: number | undefined; onClose: () => void }) {
  const [tappedAt, setTappedAt] = useState<number | null>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  const turned = tappedAt !== null && turnAt !== tappedAt;
  useEffect(() => {
    if (turned && readAt === turnAt) close.current();
  }, [turned, turnAt, readAt]);
  return {
    /** The turn is made and the map is about to close: a second tap would make a second turn. */
    turned,
    /** The turn's button was tapped here; `went`: the turn is on its way. */
    tapped: (went: boolean) => setTappedAt(went ? turnAt : null),
    /** Closes with the newest `onClose`. */
    close,
  };
}
