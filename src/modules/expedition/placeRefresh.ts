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
      /** Its words are the GM's own, kept from the book's new ones: only the notes an old import wrote are emptied. */
      keptEdited: boolean;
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
 * not the GM's edit, so the place still follows its pack, and the Update leaves its notes empty (#2363); its Undo puts
 * them back. Notes with any word of the GM's are not these. Empty notes are nobody's lines.
 */
function hasPackNotes(place: StoredPackPlace, oldEntry: PackPlaceEntry): boolean {
  if (NOTE_HEADINGS.every((h) => !place.notes[h])) return false;
  const written = composePackPlace(oldEntry, undefined, { packNotes: true });
  return written.ok && notesWords(place.notes) === notesWords(written.parts.notes);
}

/**
 * How alike two pieces' words are, 0 to 1: the words both have (lead-in and body), out of the longer one's. The GM's
 * facts stay out: their set words ("Leads to …") would make any two short exits alike.
 */
function alike(a: PackPiece, b: PackPiece): number {
  const wordsOf = (p: PackPiece): string[] => `${p.lead ?? ''} ${p.body}`.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const left = wordsOf(a);
  const right = wordsOf(b);
  const longer = Math.max(left.length, right.length);
  let both = 0;
  for (const word of right) {
    const at = left.indexOf(word);
    if (at < 0) continue;
    left.splice(at, 1);
    both += 1;
  }
  return longer ? both / longer : 0;
}

/** More alike than this, a new piece is a stored one reworded ("A hatch" and "A ladder" share half). */
const REWORDED = 0.5;

/**
 * The stored piece each new piece is, or null for a new one; no stored piece twice. Equal words first (a shown piece
 * before an unshown one with the same words), then, within a kind, the most alike words, then what is left in order.
 * In that last step nothing tells which new piece a shown one became, and a new piece paired with a shown one is not
 * stored (D-1 A). So a shown piece takes part only when it is the one stored piece left of its kind and one new piece is
 * left; otherwise it is kept beside them, since a piece too many is seen and a lost one is not.
 */
function pairPieces(stored: readonly StoredPackPiece[], fresh: readonly PackPiece[]): (StoredPackPiece | null)[] {
  const pairs: (StoredPackPiece | null)[] = fresh.map(() => null);
  const left = new Set(stored);
  const pair = (at: number, was: StoredPackPiece) => {
    pairs[at] = was;
    left.delete(was);
  };

  const sameWords = new Map<string, StoredPackPiece[]>();
  for (const was of [...stored.filter((p) => p.shown), ...stored.filter((p) => !p.shown)]) {
    const words = pieceWords(asPackPiece(was));
    sameWords.set(words, [...(sameWords.get(words) ?? []), was]);
  }
  fresh.forEach((piece, at) => {
    const was = sameWords.get(pieceWords(piece))?.shift();
    if (was) pair(at, was);
  });

  const unpaired = () => fresh.flatMap((piece, at) => (pairs[at] ? [] : [{ piece, at }]));
  const likely = unpaired()
    .flatMap(({ piece, at }) => [...left].filter((was) => was.kind === piece.kind).map((was) => ({ at, was, score: alike(asPackPiece(was), piece) })))
    .filter(({ score }) => score > REWORDED)
    .sort((a, b) => b.score - a.score);
  for (const { at, was } of likely) if (!pairs[at] && left.has(was)) pair(at, was);

  for (const kind of new Set([...left].map((p) => p.kind))) {
    const news = unpaired().filter(({ piece }) => piece.kind === kind);
    const olds = [...left].filter((p) => p.kind === kind);
    const taking = olds.length === 1 && news.length === 1 ? olds : olds.filter((p) => !p.shown);
    taking.slice(0, news.length).forEach((was, i) => pair(news[i]!.at, was));
  }
  return pairs;
}

/**
 * One place against the old version's entry and the new one's: unchanged (the book's words did not change), kept-edited
 * (the GM's words differ from what the old entry composes, or the new words can't be composed), or refresh with the new
 * words. Stored pieces pair with the new ones by their words first (`pairPieces`); a shown piece whose words would
 * change keeps them. Notes that hold only an old import's lines (`hasPackNotes`) are left empty, in a place whose book
 * words did not change too, and in one the GM edited elsewhere, which keeps every other word (`keptEdited`).
 */
export function placeRefresh(place: StoredPackPlace, oldEntry: PackPlaceEntry, newEntry: PackPlaceEntry): PlaceRefresh {
  const packNotes = hasPackNotes(place, oldEntry);
  const before = composePackPlace(oldEntry, undefined, { packNotes });
  const after = composePackPlace(newEntry);
  const wasBook = composePackPlace(oldEntry);
  const sameBook = wasBook.ok && after.ok && composedWords(oldEntry, wasBook.parts) === composedWords(newEntry, after.parts);
  if (sameBook && !packNotes) return { outcome: 'unchanged' };
  if (!after.ok) return { outcome: 'kept-edited' };
  if (!before.ok || placeWords(place.name, place.playersName, place.notes, place.pieces.map(asPackPiece)) !== composedWords(oldEntry, before.parts)) {
    if (!packNotes) return { outcome: 'kept-edited' };
    const own = place.pieces.map((was) => ({ id: was.id, shown: was.shown, piece: asPackPiece(was) }));
    return { outcome: 'refresh', name: place.name, playersName: place.playersName, notes: after.parts.notes, pieces: own, keptShown: 0, keptEdited: !sameBook };
  }

  const pairs = pairPieces(place.pieces, after.parts.pieces);
  const used = new Set(pairs);
  let keptShown = 0;
  const pieces: RefreshedPiece[] = after.parts.pieces.map((piece, at) => {
    const was = pairs[at];
    if (!was) return { id: null, shown: false, piece };
    const keep = was.shown && pieceWords(asPackPiece(was)) !== pieceWords(piece);
    if (keep) keptShown += 1;
    return { id: was.id, shown: was.shown, piece: keep ? asPackPiece(was) : piece };
  });
  // A shown piece the new words no longer have is kept as players saw it; an unshown one is left out.
  for (const was of place.pieces) {
    if (!was.shown || used.has(was)) continue;
    keptShown += 1;
    pieces.push({ id: was.id, shown: true, piece: asPackPiece(was) });
  }
  return { outcome: 'refresh', name: newEntry.name, playersName: after.parts.details.players_name, notes: after.parts.notes, pieces, keptShown, keptEdited: false };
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
    if (result.keptShown > 0 || result.keptEdited) summary.kept.push({ placeId: place.id, name: place.name, shownKept: result.keptShown, entry: book });
    else summary.refreshed += 1;
  }
  return summary;
}
