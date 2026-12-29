// The group "Places": the eye of a piece or a picture made by hand (`place.showPiece`, `place.hidePiece`; #2315) turns at
// the tap, and a move does (#2302, parent #2298): the GM's Where now? (`place.set`) and Move on (`place.moveOn`) show at the tap
// on the GM's Scene's slice, which his page draws from (#2301). The group's row in the slice becomes the new place in a
// visit the database has not made yet (placeTaps.ts, `isComing`): its name and its book's words show, and nothing of the
// old place stands under them. What only the database knows waits for the read that follows: the pieces, the eyes and the
// picture of the visit, and the GM's own choice of how the place is explored.
//
//   - Move on shows the time it reaches too, on the GM's clock, as Next turn does (./clock.ts).
//   - A place this device does not know (a name just typed, or no name) is not predicted: the page waits, as before.
//   - The players' slices are not mapped: they learn of a move from the database alone.
//   - The Undo is the log's and the toast's, and waits for the database, as before.
import type { StoreChange } from '../../core/commandQueue.ts';
import type { StorePrediction } from '../../core/storeHeld.ts';
import type { GroupWays } from '../../modules/expedition/exploration.ts';
import type { GroupPlace, Place } from '../../modules/expedition/placePlay.ts';
import type { GroupMovedChange, PieceShownChange } from '../../modules/expedition/placeTaps.ts';
import type { GmPlace, GmScene } from '../../modules/expedition/sceneForGm.ts';
import { GM_CLOCK_SLICE, GM_SCENE_SLICE, type PredictionGroup, type SlicePrediction } from '../storeSlices.ts';
import { clockAt } from './clock.ts';

/** The slice's own copy of the place the group goes to (by its id, else by its pack's entry); else the tap's. Pure. */
export function placeInSlice(place: GmPlace, to: Place): Place {
  const known = [...[...(place.groupPlaces?.values() ?? [])].flatMap((at) => (at.place ? [at.place] : [])), ...place.recentRows];
  const samePack = (p: Place) => !!p.pack && !!to.pack && p.pack.packId === to.pack.packId && p.pack.entryId === to.pack.entryId;
  return known.find((p) => p.id === to.id) ?? known.find(samePack) ?? to;
}

/**
 * How the group explores its new place, until the database says: as before between two rooms of one place, or a place and
 * a room of it; else not known (null), and the page asks the place's own marks and the expedition's method. Pure.
 */
function wayThere(ways: GroupWays, group: number, from: Place | null, to: Place): GroupWays {
  const [a, b] = [from?.pack, to.pack];
  const near = !!a && !!b && a.packId === b.packId && ((a.parentId !== '' && a.parentId === b.parentId) || a.parentId === b.entryId || b.parentId === a.entryId);
  return near ? ways : new Map([...ways].map(([of, way]) => [of, of === group ? null : way]));
}

/** Whether the new place is outdoors is not known until the database says: one room may stand open and the next not. Pure. */
const skyThere = (skies: GroupWays, group: number, to: Place): GroupWays => new Map([...skies].map(([of, way]) => [of, of === group && to.pack ? null : way]));

/** The group at its new place, in a visit that has no row yet. */
export function groupMovedOn(change: StoreChange): StorePrediction {
  const { group, visit, to } = change.payload as GroupMovedChange;
  return (value) => {
    const scene = value as GmScene;
    const had = scene.place;
    // Between expeditions no group moves, and an answer from before the read had the places draws no page.
    if (!had?.groupPlaces || !had.trip) return scene;
    const place = placeInSlice(had, to);
    const row: GroupPlace = { id: visit, campaignId: change.campaignId, expeditionId: had.trip, group, placeId: place.id, shown: false, place, pieces: [], picture: null };
    const groupPlaces = new Map([...had.groupPlaces, [group, row] as const].sort(([a], [b]) => a - b));
    // The band's region, and the place whose rules it reads, are the first group's.
    const first = [...groupPlaces.keys()][0] === group;
    const entry = place.pack ? { packId: place.pack.packId, entryId: place.pack.entryId } : null;
    return {
      ...scene,
      ...(first ? { card: { ...scene.card, placeHere: { expeditionId: had.trip, entry } } } : {}),
      place: {
        ...had,
        groupPlaces,
        // It meets nobody until the database says who is there, so Join up is not offered on a guess.
        meeting: had.meeting && new Map([...had.meeting].filter(([of]) => of !== group)),
        time: had.time && { ...had.time, ...(had.time.exploring ? { exploring: wayThere(had.time.exploring, group, had.groupPlaces.get(group)?.place ?? null, place) } : {}), ...(had.time.skies ? { skies: skyThere(had.time.skies, group, place) } : {}) },
        ...(first ? { regionNow: place.regionId || null } : {}),
      },
    };
  };
}

/** A piece's eye, or the picture's, turned on its visit; a visit the slice no longer holds is left alone. */
export function pieceTurned(change: StoreChange): StorePrediction {
  const { visit, piece, shown } = change.payload as PieceShownChange;
  const turned = <P extends { id: string; shown: boolean; shownAt: string | null }>(p: P): P => (p.id === piece ? { ...p, shown, shownAt: shown ? (p.shownAt ?? new Date().toISOString()) : null } : p);
  return (value) => {
    const scene = value as GmScene;
    const at = [...(scene.place?.groupPlaces?.values() ?? [])].find((row) => row.id === visit);
    if (!at) return scene;
    const row = { ...at, pieces: at.pieces.map(turned), picture: at.picture && turned(at.picture) };
    return { ...scene, place: { ...scene.place, groupPlaces: new Map(scene.place.groupPlaces!).set(at.group, row) } };
  };
}

const moved = (change: StoreChange): SlicePrediction[] => {
  const { at } = change.payload as GroupMovedChange;
  return [{ screen: GM_SCENE_SLICE, apply: groupMovedOn(change) }, ...(at === undefined ? [] : [{ screen: GM_CLOCK_SLICE, apply: clockAt(at) }])];
};

const eye = (change: StoreChange): SlicePrediction[] => [{ screen: GM_SCENE_SLICE, apply: pieceTurned(change) }];

export const group: PredictionGroup = {
  'place.showPiece': { slices: eye },
  'place.hidePiece': { slices: eye },
  'place.set': { slices: moved },
  'place.moveOn': { slices: moved },
};
