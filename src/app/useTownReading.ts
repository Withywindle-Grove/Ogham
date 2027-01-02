// What the card of the GM's page of a town reads (GmTownPage.tsx; #2246): the town's place last read in this visit, a place
// outside the town read ahead, or the party's own; and where the town and the party's place stand among the pack's places.
import { useState } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { GroupPlace } from '../modules/expedition/placePlay.ts';
import { ancestorsOf, placeOf, type PackPlace } from '../modules/expedition/placeTree.ts';
import { useTownPack } from './useTownPack.ts';
import { useTownRead } from './townRead.ts';

/** A pack's place, as its ids name it. */
export type PackAt = Pick<PackPlace, 'packId' | 'entryId'>;
export const samePlace = (a: PackAt | null | undefined, b: PackAt | null | undefined): boolean => !!a && !!b && a.packId === b.packId && a.entryId === b.entryId;

/** `coming`: the party's move is not answered yet, so nothing else is read. */
export function useTownReading({ db, user, campaignId, group, row, coming }: { db: Db; user: CurrentUser; campaignId: string; group: number; row: GroupPlace; coming: boolean }) {
  const fromPack = !!row.place?.pack;
  const { packPlaces, packTried, readAgain } = useTownPack(db, campaignId, fromPack);
  const placeAt = (at: PackAt | null | undefined) => (at && packPlaces ? (placeOf(packPlaces, at.packId, at.entryId) ?? null) : null);
  const current = placeAt(row.place?.pack);
  const upFrom = (at: PackPlace) => (packPlaces ? [at, ...ancestorsOf(packPlaces, at)] : [at]);
  const town = current && (upFrom(current).find((p) => p.settlement) ?? null);
  const isInTown = (at: PackPlace) => !!town && upFrom(at).some((p) => samePlace(p, town));

  const lastRead = useTownRead(user.id, campaignId, group, row.id);
  const [outside, setOutside] = useState<{ at: PackPlace; from: string } | null>(null);
  const away = outside?.from === row.id && !samePlace(outside.at, current) ? outside.at : null;
  const kept = lastRead.among(packPlaces ?? []);
  const reading = coming ? null : (away ?? (kept && isInTown(kept) && !samePlace(kept, current) ? kept : null));
  const open = (at: PackPlace) => {
    if (isInTown(at) || samePlace(at, current)) {
      setOutside(null);
      lastRead.read(at);
    } else setOutside({ at, from: row.id });
  };
  return { fromPack, packPlaces, packTried, readAgain, placeAt, current, town, away, reading, shown: reading ?? current, open, back: () => setOutside(null) };
}
