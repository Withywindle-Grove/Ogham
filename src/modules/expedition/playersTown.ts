// The players' town (loop 5b piece K1, TC14; ticket #278; spec docs/specs/town-rest.md, "Piece K"; page 54, frames
// 54-1, 54-3 to 54-6, approved 2026-11-29, l5b-5; trb-2; trk-1). Data and logic only: what "Places you know" lists and
// what a place's sheet holds for a player. Every word comes from the players' reads (public.scene_town,
// public.scene_town_here, public.scene_town_pieces, public.scene_town_pictures), which send only what the group was
// shown: nothing here filters hidden data (hard rule 5).
import type { Db } from '../../core/supabase.ts';
import { bookFormat, type ShownPiece } from './placeKnowledge.ts';
import { readsAs } from './placePlay.ts';
import { kindWords, shownInPlay, townPlaceName, townPlacesOf, type TownRules } from './town.ts';
import type { SceneTownPicture, SceneTownPiece } from './townParts.ts';
import type { SceneTown } from './townPlaces.ts';

/** A row of "Places you know". */
export interface KnownTownPlace {
  /** The entry's key in the town's list (`place:<entry id>`, `service:…`, `lodging:…`). */
  key: string;
  /** The numbered name, "1. The Lantern Chapel", or the plain name with no number. */
  title: string;
  /** The players' name alone (the sheet's heading numbers it again). */
  name: string;
  mapNumber: string | null;
  kind: string;
  /** Its first shown line (a pack's place), or its kind's words (a setting's shop or lodging, trb-2). */
  line: string;
  closed: boolean;
  /** A pack's place opens its sheet; a setting's shop or lodging is a plain row (trb-2). */
  opens: boolean;
}

const isPackPlace = (key: string) => key.startsWith('place:');

/** A place's shown pieces in the book's format (the description first), the picture left out. */
export function shownPiecesOf(pieces: readonly SceneTownPiece[], group: number, key: string): ShownPiece[] {
  return bookFormat(pieces.filter((p) => p.group === group && p.entryKey === key && p.kind !== 'picture').map((p) => ({ id: p.pieceId, kind: p.kind, text: p.body, lead: p.lead })));
}

/** A place's shown picture for a group, or null. */
export function shownPictureOf(pictures: readonly SceneTownPicture[], group: number, key: string): string | null {
  return pictures.find((p) => p.group === group && p.entryKey === key)?.assetId ?? null;
}

/**
 * "Places you know" (l5b-3; 54-1, 54-5): a row for each place the GM has shown the group, in the map number's order
 * (numbers as numbers, "4a" after "4"), then those with no number by name, a setting's shop or lodging among them
 * (trb-2). A pack's place's line is its first shown piece; a setting's entry's line is its kind. A setting's entry the
 * rules no longer have is left out, as the built town line leaves it.
 */
export function placesYouKnow(town: SceneTown | null | undefined, pieces: readonly SceneTownPiece[], rules: TownRules | null): KnownTownPlace[] {
  if (!town) return [];
  const settings = townPlacesOf(rules);
  const rows = shownInPlay(town.places, rules).map((p): KnownTownPlace => {
    const pack = isPackPlace(p.key);
    const mapNumber = pack ? (p.mapNumber ?? '').trim() || null : null;
    return {
      key: p.key,
      title: townPlaceName({ name: p.name, mapNumber }),
      name: p.name,
      mapNumber,
      kind: p.kind,
      line: pack ? (shownPiecesOf(pieces, town.group, p.key)[0]?.text ?? '') : kindWords(p, settings),
      closed: !p.open,
      opens: pack,
    };
  });
  const numbered = rows.filter((r) => r.mapNumber).sort((a, b) => a.mapNumber!.localeCompare(b.mapNumber!, undefined, { numeric: true }) || a.name.localeCompare(b.name));
  const plain = rows.filter((r) => !r.mapNumber).sort((a, b) => a.name.localeCompare(b.name) || a.key.localeCompare(b.key));
  return [...numbered, ...plain];
}

/**
 * Which of the reader's groups are in a town shown to them (public.scene_town_here, trk-1), even with no place in it
 * shown; null if it couldn't be read. It says nothing more: never a place or an entry.
 */
export async function loadTownsHere(db: Db, campaignId: string, asPlayer?: string): Promise<Set<number> | null> {
  const { data, error } = await db.rpc('scene_town_here', readsAs(campaignId, asPlayer));
  if (error) return null;
  return new Set((data ?? []).map((row: { group_number: number }) => Number(row.group_number)));
}
