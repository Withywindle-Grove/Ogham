// The eye on a part of a place in town, as the GM's sheet taps it (loop 5b piece I, TC5; spec docs/specs/town-rest.md
// "Piece I"; tri-2 and tri-4, docs/design/rulings/town-rest-i-2026-11-30.md). No new command and no migration: the tap
// uses the built ones, each with its own log line, all the GM's alone.
//   1. The place's row in "Places in town" is hidden: `town.showPlace` shows it (and the town with it, through its
//      description, when players don't see the town yet), so the database's rule that a part never arrives ahead of its
//      place holds, and the town's list holds the place's key (`private.town_part_of` needs it).
//   2. The place was never made in the campaign (its pieces are read from the pack, `ahead:<n>`): `place.fromPack`
//      makes it, with its pieces unshown, and the part is found again in the same place of the sheet's list.
//   3. `town.showPiece` shows the part.
// If step 2 or 3 fails, step 1 is put back (its Undo); if that fails too, the message says the place stays shown.
// Undo of the whole tap hides the part, then hides the row again if this tap showed it; the place stays made (only the
// GM ever sees it).
import { runCommand, type CommandRegistry, type CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { undoLatest, type ChangeTarget } from '../../core/undo.ts';
import { placeFromPack } from './placeFromPack.ts';
import { loadReadablePlaceEntry, type Place } from './placePlay.ts';
import { changedPlace, entryOf, townPlaceName, type TownPlace, type TownPlaceRef } from './town.ts';
import { showTownPiece } from './townParts.ts';
import { loadTownPlaceWords } from './townPlaceSheet.ts';
import { showTownPlace } from './townPlaces.ts';

export interface ShowTownPartInput {
  campaignId: string;
  /** The town (its places row, with its list as read). */
  town: Place;
  /** The group's visit to the town. */
  visitId: string;
  /** The place's row in "Places in town" (a pack's place, `place:<entry id>`). */
  entry: TownPlace;
  packId: string;
  /** The part tapped: its id (`ahead:<n>` while the place is read from its pack) and its place in the sheet's list. */
  pieceId: string;
  index: number;
  /** Players see the town now (a piece of it shown on the visit). */
  townShown: boolean;
  /** The town's description on the visit, which shows the town with its first place; null when it has none. */
  townDescriptionId: string | null;
  /** The setting's regional tables: a place made by the tap keeps its region (#2085). */
  regionalTables?: Record<string, unknown>;
}

/**
 * A part shown, with the rows its Undo is on (FX3-15, #938), as the commands answered them: the part's show row on the
 * visit (`part`), and the town's row when this tap showed the place's row in the list (`row`; null when it was shown),
 * with the place whose change on that row it was (`place`, #847).
 */
export type ShowTownPartResult =
  | { ok: true; rowOpened: boolean; withTown: boolean; pieceId: string; part: ChangeTarget | null; row: ChangeTarget | null; place: TownPlaceRef }
  | { ok: false; message: string };

/**
 * What was undone on that row (#711), or why not: null when it went. No row: nothing to undo, never any row's. `place`:
 * on the town's row, only this place's change (#847, FX3-14), so a newer change of another place there stays.
 */
async function undone(registry: CommandRegistry, db: Db, user: CurrentUser, campaignId: string, type: string, on: ChangeTarget | null, place?: TownPlaceRef): Promise<string | null> {
  if (!on) return 'Nothing to undo.';
  const done = await undoLatest(registry, db, user, campaignId, type, on, place ? changedPlace(place) : undefined);
  if (done.kind !== 'undone') return 'Nothing to undo.';
  return done.result.ok ? null : done.result.message;
}

/** The part's real id once its place is made: the same place in the sheet's list, read again. */
async function madePiece(registry: CommandRegistry, db: Db, user: CurrentUser, input: ShowTownPartInput): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
  const entryId = input.entry.key.slice('place:'.length);
  const entry = await loadReadablePlaceEntry(db, input.packId, entryId);
  if (!entry) return { ok: false, message: `Couldn't read ${townPlaceName(input.entry)} from its pack. Check your connection and try again.` };
  const made = await runCommand(registry, db, user, placeFromPack, { campaignId: input.campaignId, entry, regionalTables: input.regionalTables });
  if (!made.ok) return made;
  const words = await loadTownPlaceWords(db, input.campaignId, input.packId, entryId);
  const piece = words?.pieces[input.index];
  if (!piece || piece.id.startsWith('ahead:')) return { ok: false, message: `Couldn't find that part of ${townPlaceName(input.entry)}. Close it and open it again.` };
  return { ok: true, id: piece.id };
}

/** Show players one part of a place in town, in one tap (tri-2, tri-4). */
export async function showTownPart(registry: CommandRegistry, db: Db, user: CurrentUser, input: ShowTownPartInput): Promise<ShowTownPartResult> {
  const rowOpened = !entryOf(input.town.town, input.entry).shown;
  const withTown = rowOpened && !input.townShown;
  if (withTown && !input.townDescriptionId) return { ok: false, message: `Players see ${input.town.name} once a piece of it is shown: add a Description to the place first.` };
  let row: ChangeTarget | null = null;
  if (rowOpened) {
    const alsoShow = withTown && input.townDescriptionId ? { visitId: input.visitId, pieceId: input.townDescriptionId } : null;
    const opened = await runCommand(registry, db, user, showTownPlace, { campaignId: input.campaignId, place: input.town, entry: input.entry, shown: true, alsoShow });
    if (!opened.ok) return opened;
    row = opened.target ?? null;
  }
  // A later step failed: the row goes back as it was, or the words say it stayed shown.
  const putBack = async (message: string): Promise<ShowTownPartResult> => {
    if (!rowOpened) return { ok: false, message };
    const stayed = await undone(registry, db, user, input.campaignId, showTownPlace.name, row, input.entry);
    return { ok: false, message: stayed ? `${message} ${withTown ? `${input.town.name} and ${townPlaceName(input.entry)} stay` : `${townPlaceName(input.entry)} stays`} shown to players.` : message };
  };
  let pieceId = input.pieceId;
  if (pieceId.startsWith('ahead:')) {
    const made = await madePiece(registry, db, user, input);
    if (!made.ok) return putBack(made.message);
    pieceId = made.id;
  }
  const shown = await runCommand(registry, db, user, showTownPiece, { campaignId: input.campaignId, visitId: input.visitId, pieceId });
  if (!shown.ok) return putBack(shown.message);
  return { ok: true, rowOpened, withTown, pieceId, part: shown.target ?? null, row, place: input.entry };
}

/**
 * Undo of a shown part: the part hidden (its own show row on the visit, #711), then the town's list again when that tap
 * showed the row; each on the row its command answered (FX3-15, #938). Null, or why not.
 */
export async function undoTownPart(registry: CommandRegistry, db: Db, user: CurrentUser, campaignId: string, shown: { part: ChangeTarget | null; row: ChangeTarget | null; place?: TownPlaceRef }): Promise<string | null> {
  const part = await undone(registry, db, user, campaignId, showTownPiece.name, shown.part);
  if (part || !shown.row) return part;
  return undone(registry, db, user, campaignId, showTownPlace.name, shown.row, shown.place);
}
