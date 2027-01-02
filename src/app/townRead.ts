// The place of a town that the GM last read or moved to (#2246; docs/specs/town.md, TWN2, TWN5), kept on this device for
// each person, campaign and group: the town's page opens on it. A new visit starts from where the party arrived. Nothing
// is sent, and what is kept names nobody and nothing (townStores.ts). Without storage (private browsing) it holds until the page is left.
import { useState } from 'react';
import { markOf, TOWN_READ } from './townStores.ts';

/** How many groups' towns the device keeps, the newest. */
const KEEP = 20;

/** A place of a pack, by its ids. */
export interface TownReadPlace {
  packId: string;
  entryId: string;
  /** The ids it had before a pack's update. */
  replaces?: readonly string[];
}
/** Marks: of the place, and of the visit. */
type Kept = { place: string; visit: string };

const isKept = (v: unknown): v is Kept => typeof v === 'object' && v !== null && ['place', 'visit'].every((key) => typeof (v as Record<string, unknown>)[key] === 'string');

function readAll(): [string, Kept][] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(TOWN_READ) ?? '[]');
    return Array.isArray(kept) ? kept.filter((row): row is [string, Kept] => Array.isArray(row) && typeof row[0] === 'string' && isKept(row[1])) : [];
  } catch {
    return [];
  }
}

const keyOf = (userId: string, campaignId: string, group: number) => markOf(userId, campaignId, group);
const keptOf = (visit: string, at: TownReadPlace): Kept => ({ visit: markOf(visit), place: markOf(at.packId, at.entryId) });

/** Keeps the place for the page's next opening: for a tap that moves characters from another screen, the map say. */
export function keepTownRead(userId: string, campaignId: string, group: number, visit: string, at: TownReadPlace): void {
  const key = keyOf(userId, campaignId, group);
  try {
    localStorage.setItem(TOWN_READ, JSON.stringify([...readAll().filter(([other]) => other !== key), [key, keptOf(visit, at)]].slice(-KEEP)));
  } catch {
    // Not kept: it holds until the page is left.
  }
}

/** `visit`: the group's visit to the town. `among`: the one of these places that was read last in it; null: none. */
export function useTownRead(userId: string, campaignId: string, group: number, visit: string): { among: <P extends TownReadPlace>(places: readonly P[]) => P | null; read: (at: TownReadPlace) => void } {
  const key = keyOf(userId, campaignId, group);
  const load = () => readAll().find(([other]) => other === key)?.[1] ?? null;
  const [held, setHeld] = useState(() => ({ key, kept: load() }));
  if (held.key !== key) setHeld({ key, kept: load() });
  return {
    among: (places) => {
      const kept = held.key === key && held.kept?.visit === markOf(visit) ? held.kept.place : null;
      if (kept === null) return null;
      return places.find((at) => markOf(at.packId, at.entryId) === kept) ?? places.find((at) => at.replaces?.some((old) => markOf(at.packId, old) === kept)) ?? null;
    },
    read: (at) => {
      setHeld({ key, kept: keptOf(visit, at) });
      keepTownRead(userId, campaignId, group, visit, at);
    },
  };
}
