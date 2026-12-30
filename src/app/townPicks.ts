// Who is picked to go in a town (#2250; docs/specs/town.md, TWN5; twn-11, twn-65): the circles picked on the map stay
// picked on every page of that town, so one "Move 2 here" there, or a Move on in a list (#2256), takes the same characters.
// Kept in memory for each person, campaign and town, so it ends when the app is closed: a pick is for the move at hand.
// Nothing is sent. None picked means everybody (`goersOf`).
import { useSyncExternalStore } from 'react';

const NONE: ReadonlySet<string> = new Set();
const picks = new Map<string, ReadonlySet<string>>();
const readers = new Set<() => void>();

function keep(key: string, picked: ReadonlySet<string>): void {
  if (picked.size === 0) picks.delete(key);
  else picks.set(key, picked);
  for (const read of readers) read();
}

const subscribe = (read: () => void) => {
  readers.add(read);
  return () => void readers.delete(read);
};

export interface TownPicks {
  /** The picked characters, by id. One who has left the town may still be in it: ask `goersOf`. */
  picked: ReadonlySet<string>;
  /** Picks a character, or lets one go who was picked. */
  toggle: (actorId: string) => void;
  /** Nobody is picked any more: after a move. */
  clear: () => void;
}

/** The picks of one town (`townId`: `Whereabouts.townId`), the same in every part of the app that reads them. */
export function useTownPicks(userId: string, campaignId: string, townId: string): TownPicks {
  const key = `${userId}:${campaignId}:${townId}`;
  const picked = useSyncExternalStore(subscribe, () => picks.get(key) ?? NONE);
  return {
    picked,
    toggle: (actorId) => {
      const next = new Set(picks.get(key));
      if (!next.delete(actorId)) next.add(actorId);
      keep(key, next);
    },
    clear: () => keep(key, NONE),
  };
}

/** Who a Move on takes of the characters who can go: those picked, or with none of them picked all (twn-11). Pure. */
export function goersOf<T extends { id: string }>(can: readonly T[], picked: ReadonlySet<string>): readonly T[] {
  const chosen = can.filter((c) => picked.has(c.id));
  return chosen.length > 0 ? chosen : can;
}
