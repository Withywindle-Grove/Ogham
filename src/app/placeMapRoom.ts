// The room the map keeps on the GM's Scene page while the party moves (#2345). The place's map leaves when the party
// does, and the new place's stands only once its move is saved and its map is read. Until then the last map keeps its
// room, unseen, so the marching order, Rules and Move on do not jump up and back under a second tap.
import { useState } from 'react';
import type { Place } from '../modules/expedition/placePlay.ts';

/** One place's map on the page. `held`: it keeps its room alone, and nothing of it may be seen or tapped. */
export interface MapInRoom {
  place: Place;
  held: boolean;
}

/**
 * The maps to mount, each keyed by its place: the one that stands and, while it is held, the one being read (which
 * draws nothing until then). `may`: 'read' the place's map now, 'wait' (its move is being saved, or its pack read), or
 * 'never' (its pack could not be read: no map will come, so nothing keeps a room). `onRead` says that a place's map is
 * read: it stands from then on, and the last one goes, room and all where the new place has no map.
 */
export function useMapRoom(place: Place | null, may: 'read' | 'wait' | 'never'): { maps: MapInRoom[]; held: boolean; onRead: (place: Place) => void } {
  const [stands, setStands] = useState<Place | null>(null);
  const none = !place || may === 'never';
  if (none && stands) setStands(null);
  if (none) return { maps: [], held: false, onRead: setStands };
  const here = stands?.id === place.id;
  const ready = may === 'read';
  const held = !!stands && !(here && ready);
  return {
    maps: [...(stands ? [{ place: here ? place : stands, held }] : []), ...(ready && !here ? [{ place, held: false }] : [])],
    held,
    onRead: setStands,
  };
}
