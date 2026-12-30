// The GM's map tile on a town's page (#2246, #2250): the town's map, whichever of its places is read. It stands when the
// pack can't be read too (M117). With no map (`noMap`), the page has its Places tile (twn-16).
import { useState, type ReactNode } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { Place } from '../modules/expedition/placePlay.ts';
import { ancestorsOf, placeOf, type PackPlace } from '../modules/expedition/placeTree.ts';
import { PlaceMapPart, type TownMapGiven } from './PlaceMap.tsx';
import { useMapRoom } from './placeMapRoom.ts';

export function useTownMapTile({ db, user, campaignId, place, waits, packPlaces }: { db: Db; user: CurrentUser; campaignId: string; place: Place | null; waits: boolean; packPlaces: readonly PackPlace[] | null }) {
  const room = useMapRoom(place, waits ? 'wait' : 'read');
  const [stands, setStands] = useState(true);
  const placeAt = (entryId: string) => (place?.pack && packPlaces ? placeOf(packPlaces, place.pack.packId, entryId) : undefined);
  const upTrail = (entryId: string) => {
    const at = placeAt(entryId);
    return at && packPlaces ? [at, ...ancestorsOf(packPlaces, at)].map((p) => p.entryId) : [entryId];
  };
  return {
    noMap: room.maps.length === 0 || !stands,
    held: room.held,
    /** `town`: draws the big map behind the tile. */
    tile: (town: (given: TownMapGiven) => ReactNode) =>
      room.maps.map(({ place: at, held }) => (
        <PlaceMapPart
          key={at.id}
          db={db}
          user={user}
          campaignId={campaignId}
          place={at}
          held={held}
          onRead={(read) => {
            room.onRead(at);
            setStands(read);
          }}
          upTrail={upTrail}
          nameOf={(entryId) => placeAt(entryId)?.name ?? null}
          town={town}
        />
      )),
  };
}
