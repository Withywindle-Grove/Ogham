// A place in town opened in its wide sheet (loop 5b piece G, TC3; spec docs/specs/town-rest.md "Piece G"; page 19 TW2,
// TW2 at 375, TW3, approved ap-8). What the GM's sheet reads of a pack's place in town: its pieces as the place page
// would draw them (the campaign's own place for that entry when there is one, else composed from the pack; the read
// ahead's rule, `loadReadAhead`), and that place's picture when it has one; with the group's visit to the town, which
// pieces its eyes show now (piece I, TC5: `public.town_parts_shown`). Nothing is written.
import type { Db } from '../../core/supabase.ts';
import { loadReadablePlaceEntry, type Piece } from './placePlay.ts';
import { loadReadAhead } from './readAhead.ts';

/** A place in town's words as its sheet reads them: the pieces in the GM's order, and its picture's file. */
export interface TownPlaceWords {
  /** The description and each part, in the GM's order; the place's people (piece H's box) are left out. */
  pieces: Piece[];
  /** The place's picture (the newest), as an asset of the campaign; null when it has none. */
  pictureAssetId: string | null;
  /** The picture's own piece (its eye shows it, piece I); null when it has none. */
  picturePieceId: string | null;
  /** The pieces shown now on the group's visit to the town (the sheet's eyes, piece I); empty with no visit. */
  shown: ReadonlySet<string>;
}

/** Whether a piece is drawn in the sheet's right column (the description and the parts; a person waits for H). */
export const isSheetPart = (piece: Pick<Piece, 'kind'>): boolean => piece.kind !== 'person';

/**
 * A pack's place in town's words, for its sheet: null when they couldn't be read (the sheet says so and stays open).
 * A place the group has never entered has no campaign place yet: its pieces are the pack's, and it has no picture.
 */
export async function loadTownPlaceWords(db: Db, campaignId: string, packId: string, entryId: string, visitId: string | null = null): Promise<TownPlaceWords | null> {
  const entry = await loadReadablePlaceEntry(db, packId, entryId);
  if (!entry) return null;
  const [read, shown] = await Promise.all([loadReadAhead(db, campaignId, entry), visitId ? loadTownPartsShown(db, visitId) : new Set<string>()]);
  if (!read || !shown) return null;
  const pieces = read.pieces.filter(isSheetPart);
  // A place read from the pack alone (`ahead:`) has no row, so no picture and nothing shown.
  if (read.place.id.startsWith('ahead:')) return { pieces, pictureAssetId: null, picturePieceId: null, shown };
  const picture = await db.from('place_pieces').select('id, asset_id, created_at').eq('place_id', read.place.id).eq('kind', 'picture').eq('undone', false).order('created_at');
  if (picture.error) return null;
  const newest = (picture.data ?? []).filter((p) => typeof p.asset_id === 'string').at(-1);
  return { pieces, pictureAssetId: newest ? String(newest.asset_id) : null, picturePieceId: newest ? String(newest.id) : null, shown };
}

/** The pieces of places in town the group's visit to the town shows now (the GM's eyes); null if it couldn't be read. */
export async function loadTownPartsShown(db: Db, visitId: string): Promise<Set<string> | null> {
  const { data, error } = await db.rpc('town_parts_shown', { visit: visitId });
  if (error) return null;
  return new Set(((data ?? []) as { piece_id: unknown }[]).map((r) => String(r.piece_id)));
}
