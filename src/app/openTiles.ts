// Which full tiles of a place a person left open or minimized on this device (#2246; twn-7). Nothing is sent, and what is
// kept names nobody and nothing (townStores.ts). Without storage (private browsing) it holds until the page is left.
import { useState } from 'react';
import { markOf, OPEN_TILES } from './townStores.ts';

/** How many places the device keeps, the newest. */
const KEEP = 60;

/** The mark of a tile's key to whether it stands open. */
type Open = Record<string, boolean>;

function readAll(): [string, Open][] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(OPEN_TILES) ?? '[]');
    return Array.isArray(kept) ? kept.filter((row): row is [string, Open] => Array.isArray(row) && typeof row[0] === 'string' && typeof row[1] === 'object' && row[1] !== null) : [];
  } catch {
    return [];
  }
}

/** `place`: the campaign and the place. One tile alone starts open; two or more start minimized. */
export function useOpenTiles(userId: string, place: string, count: number): { open: (key: string) => boolean; toggle: (key: string) => void } {
  const at = markOf(userId, place);
  const read = () => readAll().find(([key]) => key === at)?.[1] ?? {};
  const [held, setHeld] = useState(() => ({ at, open: read() }));
  // The page read another place.
  if (held.at !== at) setHeld({ at, open: read() });
  const now = held.at === at ? held.open : {};
  const open = (key: string) => now[markOf(key)] ?? count === 1;
  return {
    open,
    toggle: (key) => {
      const next = { ...now, [markOf(key)]: !open(key) };
      setHeld({ at, open: next });
      try {
        localStorage.setItem(OPEN_TILES, JSON.stringify([...readAll().filter(([other]) => other !== at), [at, next]].slice(-KEEP)));
      } catch {
        // Not kept: it holds until the page is left.
      }
    },
  };
}
