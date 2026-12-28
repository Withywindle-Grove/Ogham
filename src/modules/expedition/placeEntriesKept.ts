// The packs' place entries this device has read, kept so that a move and the place's page after it read each one once
// (#2299). They hold what only the GM may read, so each is kept for the signed-in person and the campaign it was read
// for, in memory alone, and goes when that person signs out or another signs in (App.tsx; hard rule 5). They go too when
// the campaign's setting rules change (`forgetPackPlaces`, placePlay.ts). The reader is `placeEntryAtHand` (placePlay.ts).
// This file imports types only: the sign-in screen loads it.
import type { Db } from '../../core/supabase.ts';
import type { WholePlaceEntry } from './placeFromPack.ts';

interface KeptEntry {
  db: Db;
  userId: string;
  campaignId: string;
  read: Promise<WholePlaceEntry | null>;
}
const kept = new Map<string, KeptEntry>();

/** The entry as this person read it for this campaign, else `load`'s answer, kept from now on. A read that gave none, or threw, is not kept: the next one reads again. */
export function keptPlaceEntry(db: Db, at: { userId: string; campaignId: string; packId: string; entryId: string }, load: () => Promise<WholePlaceEntry | null>): Promise<WholePlaceEntry | null> {
  const key = JSON.stringify([at.userId, at.campaignId, at.packId, at.entryId]);
  const held = kept.get(key);
  if (held?.db === db) return held.read;
  const mine: KeptEntry = { db, userId: at.userId, campaignId: at.campaignId, read: load() };
  kept.set(key, mine);
  const drop = () => void (kept.get(key) === mine && kept.delete(key));
  mine.read.then((entry) => entry === null && drop(), drop);
  return mine.read;
}

/** The campaign's setting rules changed: its entries are read again, for everyone. Without a campaign, every entry goes. */
export function forgetPlaceEntries(campaignId?: string): void {
  for (const [key, entry] of kept) if (campaignId === undefined || entry.campaignId === campaignId) kept.delete(key);
}

/** Who is signed in on this device now: every entry another person read goes, and all of them when nobody is. */
export function keepPlaceEntriesOf(userId: string | null): void {
  for (const [key, entry] of kept) if (entry.userId !== userId) kept.delete(key);
}
