// Which places made from a pack an Update refreshes, and which keep the GM's words (spec update-at-scale, D2, ticket
// #381; ⚑ D-1 ruled A and ⚑ D-2 ruled A at sitting B). Pure: refreshPlaces.ts reads the places and writes them (#382).
//
// A place made from a pack is not edited while its name, players' name, notes and pieces still equal what the old
// entry composes (`composePackPlace`): a comparison, never a stored "edited" flag, so an edit put back counts as not
// edited. Whether a piece is shown is not an edit. Hidden means hidden: a refreshed piece keeps its shown state, a new
// one starts unshown, and the GM-only facts stay in the GM-only part as `composePackPlace` splits them. A piece already
// shown to players keeps its words (D-1 A); the rest refresh, and the place is listed with the kept ones.
import { replacedBy } from '../library/replaces.ts';
import type { PackEntry } from '../library/packFile.ts';
import { readablePart } from '../library/entryRead.ts';
import { composePackPlace, type PackPiece, type PackPlaceEntry, type PackPlaceParts } from './placeFromPack.ts';
import { NOTE_HEADINGS, type Piece, type PlaceNotes } from './placePlay.ts';

/** A piece of a made place as stored, with whether any group has been shown it. */
export type StoredPackPiece = Pick<Piece, 'id' | 'kind' | 'text' | 'lead' | 'gm' | 'shown'>;

/** A campaign's place as stored: its words, and the pack's entry it was made from (null: made by hand). */
export interface StoredPackPlace {
  id: string;
  name: string;
  playersName: string;
  notes: PlaceNotes;
  pieces: StoredPackPiece[];
  pack: { packId: string; entryId: string } | null;
}

/** One piece after the refresh: the stored piece it rewrites (null: a new one, unshown), and its words. */
export interface RefreshedPiece {
  id: string | null;
  shown: boolean;
  piece: PackPiece;
}

/** What an Update does to one place. */
export type PlaceRefresh =
  | { outcome: 'unchanged' }
  | { outcome: 'kept-edited' }
  | {
      outcome: 'refresh';
      name: string;
      playersName: string;
      notes: PlaceNotes;
      /** In the new words' order; a shown piece the new words no longer have comes last, kept. */
      pieces: RefreshedPiece[];
      /** Pieces already shown to players whose book words changed, kept as they were (D-1 A). */
      keptShown: number;
    };

const asPackPiece = (p: StoredPackPiece): PackPiece => ({
  kind: p.kind,
  body: p.text,
  gm_value: p.gm.value,
  gm_trigger: p.gm.trigger,
  gm_stat_line: p.gm.statLine,
  ...(p.lead ? { lead: p.lead } : {}),
});

// Names, bodies and lead-ins are trimmed: the database trims them as it stores them.
const pieceWords = (p: PackPiece): string => JSON.stringify([p.kind, p.body.trim(), (p.lead ?? '').trim(), p.gm_value, p.gm_trigger, p.gm_stat_line]);
const notesWords = (notes: PlaceNotes): string => JSON.stringify(NOTE_HEADINGS.map((h) => notes[h] ?? ''));
const placeWords = (name: string, playersName: string, notes: PlaceNotes, pieces: readonly PackPiece[]): string =>
  JSON.stringify([name.trim(), playersName.trim(), notesWords(notes), pieces.map(pieceWords)]);
const composedWords = (entry: PackPlaceEntry, parts: PackPlaceParts): string => placeWords(entry.name, parts.details.players_name, parts.notes, parts.pieces);

/**
 * Whether the place's notes are the lines an import wrote from the old entry, before imports stopped (PF8). They are
 * not the GM's edit, so the place still follows its pack, and its notes follow with it: nothing stored is erased here
 * (the clean-up of old notes is the pack updates loop's). Empty notes are nobody's lines.
 */
function hasPackNotes(place: StoredPackPlace, oldEntry: PackPlaceEntry): boolean {
  if (NOTE_HEADINGS.every((h) => !place.notes[h])) return false;
  const written = composePackPlace(oldEntry, undefined, { packNotes: true });
  return written.ok && notesWords(place.notes) === notesWords(written.parts.notes);
}

/** Each piece's pairing key:its kind and how many of that kind came before it ("exit#1" is the second exit). */
function kindKeys<T extends { kind: string }>(pieces: readonly T[]): string[] {
  const seen = new Map<string, number>();
  return pieces.map((p) => {
    const n = seen.get(p.kind) ?? 0;
    seen.set(p.kind, n + 1);
    return `${p.kind}#${n}`;
  });
}

/**
 * One place against the old version's entry and the new one's: unchanged (the book's words did not change), kept-edited
 * (the GM's words differ from what the old entry composes, or the new words can't be composed), or refresh with the new
 * words. Stored pieces pair with the new ones by kind, in order; a shown piece whose words would change keeps them.
 */
export function placeRefresh(place: StoredPackPlace, oldEntry: PackPlaceEntry, newEntry: PackPlaceEntry): PlaceRefresh {
  const packNotes = hasPackNotes(place, oldEntry);
  const before = composePackPlace(oldEntry, undefined, { packNotes });
  const after = composePackPlace(newEntry, undefined, { packNotes });
  if (before.ok && after.ok && composedWords(oldEntry, before.parts) === composedWords(newEntry, after.parts)) return { outcome: 'unchanged' };
  if (!before.ok || placeWords(place.name, place.playersName, place.notes, place.pieces.map(asPackPiece)) !== composedWords(oldEntry, before.parts)) return { outcome: 'kept-edited' };
  if (!after.ok) return { outcome: 'kept-edited' };

  const storedKeys = kindKeys(place.pieces);
  const stored = new Map(place.pieces.map((p, at) => [storedKeys[at]!, p]));
  const used = new Set<string>();
  let keptShown = 0;
  const newKeys = kindKeys(after.parts.pieces);
  const pieces: RefreshedPiece[] = after.parts.pieces.map((piece, at) => {
    const was = stored.get(newKeys[at]!);
    if (!was) return { id: null, shown: false, piece };
    used.add(newKeys[at]!);
    const keep = was.shown && pieceWords(asPackPiece(was)) !== pieceWords(piece);
    if (keep) keptShown += 1;
    return { id: was.id, shown: was.shown, piece: keep ? asPackPiece(was) : piece };
  });
  // A shown piece the new words no longer have is kept as players saw it; an unshown one is left out.
  place.pieces.forEach((was, at) => {
    if (!was.shown || used.has(storedKeys[at]!)) return;
    keptShown += 1;
    pieces.push({ id: was.id, shown: true, piece: asPackPiece(was) });
  });
  return { outcome: 'refresh', name: newEntry.name, playersName: after.parts.details.players_name, notes: after.parts.notes, pieces, keptShown };
}

/** A place an Update keeps the GM's words in, for the preview's list (each with Compare ›): by name. */
export interface KeptPlace {
  placeId: string;
  name: string;
  /** Parts players saw that keep their words (p58-10, "2 parts players saw kept"); 0 for a place the GM edited. */
  shownKept: number;
  /** The book's new entry for it (renames resolved), for Compare (frame 58-6, #384). */
  entry: PackPlaceEntry;
}

/** What an Update does to the places made from the pack, for the preview and the Update's write (#382). */
export interface PlacesRefreshed {
  /** Places that take the new words whole. */
  refreshed: number;
  /** Places that keep the GM's words, or some words players saw, in the places' order. */
  kept: KeptPlace[];
  /** Each place to rewrite, and its new words (a place with a shown piece kept too). */
  refreshes: { placeId: string; refresh: Extract<PlaceRefresh, { outcome: 'refresh' }> }[];
}

const LOCATION = 'location';

/**
 * A value as the database gives it back: an object's keys shortest first, then by letter (jsonb's own order). A
 * treasure's value is worded in its keys' order ("7 cp, 40 gp"), so a file's order would read as new words.
 */
function asStored(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(asStored);
  if (!value || typeof value !== 'object') return value;
  const given = value as Record<string, unknown>;
  const keys = Object.keys(given).sort((a, b) => a.length - b.length || (a < b ? -1 : 1));
  return Object.fromEntries(keys.map((key) => [key, asStored(given[key])]));
}

/** An entry's data as a place is made from it (`composePackPlace`): its readable part (`readablePart`), as stored. */
function madeFromData(data: Record<string, unknown>): Record<string, unknown> {
  return asStored(readablePart(data)) as Record<string, unknown>;
}

/** Each location by every id it goes by: its own, and an old one its `replaces` lists (the rename rule, replaces.ts). */
function locationsOf(entries: readonly PackEntry[]): (id: string) => PackEntry | undefined {
  const own = new Map(entries.filter((e) => e.kind === LOCATION).map((e) => [e.packEntryId, e]));
  const renames = replacedBy(entries);
  return (id) => own.get(id) ?? renames.get(`${LOCATION}/${id}`);
}

/**
 * The places made from one pack, against its entries before and after an Update. A place made by hand is never a
 * candidate; one whose entry the new version removes, or whose old entry the library no longer holds, is left as it
 * is; one renamed through `replaces` (by this Update or an earlier one: the place keeps its old id) is matched by the
 * old-id map, as the Update resolves every id.
 */
export function placesRefreshed(places: readonly StoredPackPlace[], before: readonly PackEntry[], after: readonly PackEntry[]): PlacesRefreshed {
  const old = locationsOf(before);
  const fresh = locationsOf(after);
  const summary: PlacesRefreshed = { refreshed: 0, kept: [], refreshes: [] };
  for (const place of places) {
    const pack = place.pack;
    if (!pack) continue;
    const was = old(pack.entryId);
    const now = fresh(pack.entryId);
    if (!was || !now) continue;
    const entry = (e: PackEntry): PackPlaceEntry => ({ packId: pack.packId, packEntryId: e.packEntryId, name: e.name, data: madeFromData(e.data) });
    const book = entry(now);
    const result = placeRefresh(place, entry(was), book);
    if (result.outcome === 'kept-edited') summary.kept.push({ placeId: place.id, name: place.name, shownKept: 0, entry: book });
    if (result.outcome !== 'refresh') continue;
    summary.refreshes.push({ placeId: place.id, refresh: result });
    if (result.keptShown > 0) summary.kept.push({ placeId: place.id, name: place.name, shownKept: result.keptShown, entry: book });
    else summary.refreshed += 1;
  }
  return summary;
}
