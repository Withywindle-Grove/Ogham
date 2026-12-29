// The names of the other places a person's things were sent at, for the GM's "Sent before" lines (`PersonSheet.tsx`).
import { useEffect, useState } from 'react';
import type { Db } from '../core/supabase.ts';
import { loadSentPlaces } from '../modules/expedition/findSend.ts';
import { keyedName } from '../modules/expedition/placeTree.ts';

/**
 * "4. The Customs Shed": a place's numbered name, as the card says it; null when it couldn't be read. `ids`: the places
 * to read, with a blank between them. The map key is applied while drawing, for `keyOf` may read late.
 */
export function useSentPlaceNames(db: Db, ids: string, keyOf: (packId: string, entryId: string) => string | null): (id: string) => string | null {
  const [places, setPlaces] = useState<Awaited<ReturnType<typeof loadSentPlaces>>>(null);
  useEffect(() => {
    if (!ids) return;
    let live = true;
    // A failed read keeps the names last read; with none, "Sent before" names no place.
    void loadSentPlaces(db, ids.split(' ')).then(
      (found) => live && found && setPlaces(found),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [db, ids]);
  return (id) => {
    const p = places?.get(id);
    return p ? keyedName(p.packId && p.entryId ? keyOf(p.packId, p.entryId) : null, p.name) : null;
  };
}
