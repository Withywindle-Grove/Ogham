// The place of a town that the GM last read or moved to (#2246; docs/specs/town.md, TWN2, TWN5), kept on this device for
// each person, campaign and group: the town's page opens on it. A new visit starts from where the party arrived. Nothing
// is sent. Without storage (private browsing) it holds until the page is left.
import { useState } from 'react';

const STORAGE_KEY = 'grimoire.townRead';
/** How many groups' towns the device keeps, the newest. */
const KEEP = 20;

/** A place of a pack, by its ids. */
export interface TownReadPlace {
  packId: string;
  entryId: string;
}
type Kept = TownReadPlace & { visit: string };

const isKept = (v: unknown): v is Kept => typeof v === 'object' && v !== null && ['packId', 'entryId', 'visit'].every((key) => typeof (v as Record<string, unknown>)[key] === 'string');

function readAll(): [string, Kept][] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(kept) ? kept.filter((row): row is [string, Kept] => Array.isArray(row) && typeof row[0] === 'string' && isKept(row[1])) : [];
  } catch {
    return [];
  }
}

const keyOf = (userId: string, campaignId: string, group: number) => `${userId}:${campaignId}:${group}`;

/** Keeps the place for the page's next opening: for a tap that moves characters from another screen, the map say. */
export function keepTownRead(userId: string, campaignId: string, group: number, visit: string, at: TownReadPlace): void {
  const key = keyOf(userId, campaignId, group);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...readAll().filter(([other]) => other !== key), [key, { visit, packId: at.packId, entryId: at.entryId }]].slice(-KEEP)));
  } catch {
    // Not kept: it holds until the page is left.
  }
}

/** `visit`: the group's visit to the town. Null: nothing read yet in this one. */
export function useTownRead(userId: string, campaignId: string, group: number, visit: string): { at: TownReadPlace | null; read: (at: TownReadPlace) => void } {
  const key = keyOf(userId, campaignId, group);
  const load = () => readAll().find(([other]) => other === key)?.[1] ?? null;
  const [held, setHeld] = useState(() => ({ key, kept: load() }));
  if (held.key !== key) setHeld({ key, kept: load() });
  return {
    at: held.key === key && held.kept?.visit === visit ? held.kept : null,
    read: (at) => {
      setHeld({ key, kept: { visit, packId: at.packId, entryId: at.entryId } });
      keepTownRead(userId, campaignId, group, visit, at);
    },
  };
}
