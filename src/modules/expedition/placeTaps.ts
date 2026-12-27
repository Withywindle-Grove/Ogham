// The GM's taps on a place shown at once: the eye of a piece (`pieceShown`, #2315), and
// the moves of a group (#2302, parent #2298): Where now? (place.set, placePlay.ts) and Move on
// (place.moveOn, placeMove.ts) declare them; src/app/predictions/places.ts makes them on the GM's Scene's slice. Until
// the database's answer the group stands at the new place in a visit with no row yet: its id is a stand-in
// (`isComing`), no piece of it is known, and nothing may be shown, hidden or written there.
import { composePackPlace, type PackPlaceEntry } from './placeFromPack.ts';
import type { GroupPlace, Place } from './placePlay.ts';
import { clockKey } from './play.ts';

/** Where a group is, as a move shown at once names it. */
export const groupPlaceKey = (campaignId: string, group: number): string => `groupPlace:${campaignId}:${group}`;

/** The start of a stand-in id: a visit, or a place, the database has not made yet. */
const COMING = 'coming:';
/** The group is on its way there: the move's answer is not in yet. The one place that says it. */
export const isComing = (visit: Pick<GroupPlace, 'id'> | null | undefined): boolean => !!visit && visit.id.startsWith(COMING);
/** The campaign's own place, or a stand-in for one the move makes: nothing can be read of that one by its id. */
export const isPlaceToCome = (place: Pick<Place, 'id'>): boolean => place.id.startsWith(COMING);

/** place.set's and place.moveOn's change. */
export interface GroupMovedChange {
  group: number;
  /** The stand-in id of the new visit: each tap has its own. */
  visit: string;
  /** The place the group goes to, as this device knows it. The slice's own copy of it is taken first. */
  to: Place;
  /** Move on: the time the move reaches. */
  at?: number;
}

/** place.showPiece's and place.hidePiece's change: one piece of a visit (its picture too), shown to the group or not. */
export interface PieceShownChange {
  visit: string;
  piece: string;
  shown: boolean;
}

/** The change of a piece's eye; null where the visit is on its way (no eye is drawn there, and none may write). */
export function pieceShown(kind: string, campaignId: string, visit: string, piece: string, shown: boolean) {
  const payload: PieceShownChange = { visit, piece, shown };
  return visit.startsWith(COMING) ? null : { campaignId, kind, values: [`piece:${visit}:${piece}`], payload };
}

/** A place as a pack's location makes it, before the database has. */
export function placeToCome(campaignId: string, entry: PackPlaceEntry, regionalTables?: Record<string, unknown>): Place | null {
  const composed = composePackPlace(entry, regionalTables);
  if (!composed.ok) return null;
  const { details } = composed.parts;
  return {
    ...bare(campaignId, `${COMING}${entry.packId}/${entry.packEntryId}`, entry.name),
    pack: { packId: entry.packId, entryId: entry.packEntryId, type: details.pack_type, parentId: details.pack_parent_id, key: details.pack_key },
    playersName: details.players_name,
    regionId: details.region_id,
    terrainId: details.terrain_id,
    settlement: details.settlement,
  };
}

/** A place the campaign has, known here only by its name and its pack's entry. */
export const placeByLink = (campaignId: string, id: string, { name, packId, entryId }: { name: string; packId: string; entryId: string }): Place => ({
  ...bare(campaignId, id, name),
  pack: { packId, entryId, type: '', parentId: '', key: '' },
});

const bare = (campaignId: string, id: string, name: string): Place => ({ id, campaignId, name, description: '', notes: null, version: 0, notesVersion: 0 });

let taps = 0;

/** The change of a group's move to `to`, and of the clock to `at`; null (a place this device does not know): the move waits for its answer. */
export function groupMoved(kind: string, campaignId: string, group: number, to: Place | null, at?: number) {
  if (!to) return null;
  taps += 1;
  const payload: GroupMovedChange = { group, visit: `${COMING}${taps}`, to, ...(at === undefined ? {} : { at }) };
  return { campaignId, kind, values: [groupPlaceKey(campaignId, group), ...(at === undefined ? [] : [clockKey(campaignId)])], payload };
}
