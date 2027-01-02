// Which places made from a pack an Update refreshes, and which keep the GM's words (spec update-at-scale, D2, ticket
// #381; ⚑ D-1 ruled A and ⚑ D-2 ruled A at sitting B). Pure: refreshPlaces.ts reads the places and writes them (#382).
//
// A place made from a pack is not edited while its name, players' name, notes and unshown pieces still equal what the old
// entry composes (`composePackPlace`): a comparison, never a stored "edited" flag, so an edit put back counts as not
// edited. A shown piece never makes a place edited, whatever its words: it may have kept the book's old ones, or the GM
// reworded it, and it keeps them either way while the rest of the place follows its pack (#2423). Hidden means hidden: a refreshed piece keeps its shown state, a new
// one starts unshown, and the GM-only facts stay in the GM-only part as `composePackPlace` splits them. A piece already
// shown to players keeps its words (D-1 A); the rest refresh, and the place is listed with the kept ones.
import { replacedBy } from '../library/replaces.ts';
import type { PackEntry } from '../library/packFile.ts';
import { readablePart } from '../library/entryRead.ts';
import { composePackPlace, packPlaceParts, type PackPiece, type PackPlaceEntry, type PackPlaceParts } from './placeFromPack.ts';
import { NOTE_HEADINGS, type Piece, type PlaceNotes } from './placePlay.ts';

/** A piece of a made place as stored, with whether any group has been shown it. */
export type StoredPackPiece = Pick<Piece, 'id' | 'kind' | 'text' | 'lead' | 'gm' | 'shown'> & { /** The GM wrote it (+ Piece): never the book's. */ byGm?: boolean };

/** A campaign's place as stored: its words, and the pack's entry it was made from (null: made by hand). */
export interface StoredPackPlace {
  id: string;
  name: string;
  playersName: string;
  notes: PlaceNotes;
  pieces: StoredPackPiece[];
  /** Pieces the GM took off since: one the old entry still has is not stored again. One an Update or its Undo took off is not among them. */
  removed?: StoredPackPiece[];
  /** Nobody has written the notes since the place was made (their version is 1): what they hold, an import wrote. */
  notesAsMade?: boolean;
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
      /** The notes an old import wrote are emptied (#2363), for the Update's card to say (#2472). */
      notesEmptied: boolean;
      /** It takes the book's words; false where only those notes change. */
      newWords: boolean;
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
const composedWords = (entry: PackPlaceEntry, parts: PackPlaceParts): string =>
  JSON.stringify([entry.name.trim(), parts.details.players_name.trim(), notesWords(parts.notes), parts.pieces.map(pieceWords)]);

/**
 * Whether the place's notes are the lines an import wrote from the old entry, before imports stopped (PF8). They are
 * not the GM's edit, so the place still follows its pack, and the Update leaves its notes empty (#2363); its Undo puts
 * them back. Notes nobody has written since the place was made are an import's too, even where they are behind the old
 * entry (#2423). Notes with any word of the GM's are not these. Empty notes are nobody's lines.
 */
function hasPackNotes(place: StoredPackPlace, oldEntry: PackPlaceEntry): boolean {
  if (NOTE_HEADINGS.every((h) => !place.notes[h])) return false;
  if (place.notesAsMade) return true;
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
 * One piece an entry's pieces are paired with: its words, and the stored piece behind it. `was` null: a piece of the
 * old entry the place never got. `own`: a shown piece the old entry has no words for, so no new piece is its rewording
 * unless their words say so.
 */
interface Slot {
  words: PackPiece;
  was: StoredPackPiece | null;
  state: 'live' | 'own' | 'removed' | 'missing';
}

/**
 * The slot each of an entry's pieces is, or null for none; no slot twice. Equal words first (a shown piece's own words,
 * then each slot's; a shown piece before an unshown one), then the most alike words within a kind (of two as alike, one
 * the old entry has first), then what is left of a kind in order. `ofBook`: the pieces are the old entry's own, so a
 * shown piece whose kind the GM changed pairs across kinds, and a removed piece the entry has no words for counts for
 * nothing. In that last step nothing tells which new piece a shown one became, and a new piece paired with a shown one is not stored (D-1 A). So a
 * shown piece takes part only when it is the one slot left of its kind and one new piece is left; otherwise it is kept
 * beside them, since a piece too many is seen and a lost one is not.
 */
function pairPieces(slots: readonly Slot[], fresh: readonly PackPiece[], ofBook = false): (Slot | null)[] {
  const pairs: (Slot | null)[] = fresh.map(() => null);
  const left = new Set([...slots.filter((s) => s.was?.shown && s.state !== 'removed'), ...slots.filter((s) => !s.was?.shown && s.state === 'live'), ...slots]);
  const pair = (at: number, slot: Slot) => {
    pairs[at] = slot;
    left.delete(slot);
  };
  const unpaired = () => fresh.flatMap((piece, at) => (pairs[at] ? [] : [{ piece, at }]));

  const pairEqual = (wordsOf: (slot: Slot) => string | null) => {
    const byWords = new Map<string, Slot[]>();
    for (const slot of left) {
      const words = wordsOf(slot);
      if (words !== null) byWords.set(words, [...(byWords.get(words) ?? []), slot]);
    }
    for (const { piece, at } of unpaired()) {
      const slot = byWords.get(pieceWords(piece))?.shift();
      if (slot) pair(at, slot);
    }
  };
  pairEqual((s) => (s.was?.shown && s.state !== 'removed' ? pieceWords(asPackPiece(s.was)) : null));
  pairEqual((s) => pieceWords(s.words));

  const likely = unpaired()
    .flatMap(({ piece, at }) => [...left].filter((s) => ofBook || s.words.kind === piece.kind).map((slot) => ({ at, slot, score: alike(slot.words, piece) })))
    .filter(({ score }) => score > REWORDED)
    .sort((a, b) => b.score - a.score || Number(a.slot.state === 'own') - Number(b.slot.state === 'own'));
  for (const { at, slot } of likely) if (!pairs[at] && left.has(slot)) pair(at, slot);

  for (const kind of new Set([...left].map((s) => s.words.kind))) {
    const news = unpaired().filter(({ piece }) => piece.kind === kind);
    const olds = [...left].filter((s) => s.words.kind === kind && !(ofBook && s.state === 'removed'));
    const taking = olds.filter((s) => s.state === 'live' && (!s.was?.shown || (olds.length === 1 && news.length === 1)));
    taking.slice(0, news.length).forEach((slot, i) => pair(news[i]!.at, slot));
  }
  return pairs;
}

/**
 * The unshown pieces that only repeat a shown one of their place, past as many as the old entry has: an Update before
 * #2351 stored them. They are no edit, and the refresh takes them off.
 */
function doublesOf(pieces: readonly StoredPackPiece[], book: readonly PackPiece[]): Set<StoredPackPiece> {
  const doubles = new Set<StoredPackPiece>();
  const wordsOf = (p: StoredPackPiece) => pieceWords(asPackPiece(p));
  for (const words of new Set(pieces.filter((p) => p.shown).map(wordsOf))) {
    const same = pieces.filter((p) => wordsOf(p) === words);
    const unshownInBook = Math.max(0, book.filter((p) => pieceWords(p) === words).length - same.filter((p) => p.shown).length);
    same.filter((p) => !p.shown).slice(unshownInBook).forEach((p) => doubles.add(p));
  }
  return doubles;
}

/**
 * The place's stored pieces beside the old entry's: a slot for each of the entry's (its stored piece, one taken off
 * since, or none), and one for each shown piece the entry has no words for. Null when the GM edited the place: an
 * unshown piece the entry doesn't have in those words, or one the GM wrote, shown or not. Repeats of a shown piece (`doublesOf`) are left out.
 */
function slotsOf(place: StoredPackPlace, book: readonly PackPiece[]): Slot[] | null {
  if (place.pieces.some((p) => p.byGm)) return null;
  const doubles = doublesOf(place.pieces, book);
  const stored = place.pieces.filter((p) => !doubles.has(p));
  const own = (was: StoredPackPiece, state: Slot['state']): Slot => ({ words: asPackPiece(was), was, state });
  const pairs = pairPieces([...stored.map((p) => own(p, 'live')), ...(place.removed ?? []).map((p) => own(p, 'removed'))], book, true);
  const bookOf = new Map(pairs.flatMap((slot, at) => (slot?.was ? [[slot.was, book[at]!] as const] : [])));
  const asInBook = (p: StoredPackPiece) => {
    const words = bookOf.get(p);
    return !!words && pieceWords(words) === pieceWords(asPackPiece(p));
  };
  if (stored.some((p) => !p.shown && !asInBook(p))) return null;
  return [
    ...book.map((words, at): Slot => ({ words, was: pairs[at]?.was ?? null, state: pairs[at]?.state ?? 'missing' })),
    ...stored.filter((p) => !bookOf.has(p)).map((p) => own(p, 'own')),
  ];
}

/**
 * One place against the old version's entry and the new one's: unchanged (the book's words did not change), kept-edited
 * (the GM changed its name, its notes or an unshown piece, or added one), or refresh
 * with the new words. The new pieces pair with the old entry's (`pairPieces`), and so with the stored piece each stands
 * for: a shown one keeps its words, one the place never got is stored unshown, one taken off since stays off. Notes that
 * hold only an old import's lines (`hasPackNotes`) are left empty, in a place whose book words did not change too, and in
 * one the GM edited elsewhere (`keptEdited`): both keep every other word and piece as stored.
 */
export function placeRefresh(place: StoredPackPlace, oldEntry: PackPlaceEntry, newEntry: PackPlaceEntry): PlaceRefresh {
  const packNotes = hasPackNotes(place, oldEntry);
  const before = packPlaceParts(oldEntry);
  const after = packPlaceParts(newEntry);
  const sameBook = composedWords(oldEntry, before) === composedWords(newEntry, after);
  if (sameBook && !packNotes) return { outcome: 'unchanged' };
  const asBook =
    place.name.trim() === oldEntry.name.trim() &&
    place.playersName.trim() === before.details.players_name.trim() &&
    // `packNotes`: the notes are an import's lines, behind the old entry or not.
    (packNotes || notesWords(place.notes) === notesWords(before.notes));
  const slots = asBook ? slotsOf(place, before.pieces) : null;
  if (!slots && !packNotes) return { outcome: 'kept-edited' };
  if (!slots || sameBook) {
    const own = place.pieces.map((was) => ({ id: was.id, shown: was.shown, piece: asPackPiece(was) }));
    return { outcome: 'refresh', name: place.name, playersName: place.playersName, notes: after.notes, pieces: own, keptShown: 0, keptEdited: !sameBook, notesEmptied: packNotes, newWords: false };
  }

  const pairs = pairPieces(slots, after.pieces);
  const used = new Set(pairs.map((slot) => slot?.was));
  let keptShown = 0;
  const pieces: RefreshedPiece[] = after.pieces.flatMap((piece, at): RefreshedPiece[] => {
    const slot = pairs[at];
    if (slot?.state === 'removed') return [];
    const was = slot?.was;
    if (!was) return [{ id: null, shown: false, piece }];
    const keep = was.shown && pieceWords(asPackPiece(was)) !== pieceWords(piece);
    if (keep) keptShown += 1;
    return [{ id: was.id, shown: was.shown, piece: keep ? asPackPiece(was) : piece }];
  });
  // A shown piece the new words no longer have is kept as players saw it; an unshown one is left out.
  for (const was of place.pieces) {
    if (!was.shown || used.has(was)) continue;
    keptShown += 1;
    pieces.push({ id: was.id, shown: true, piece: asPackPiece(was) });
  }
  return { outcome: 'refresh', name: newEntry.name, playersName: after.details.players_name, notes: after.notes, pieces, keptShown, keptEdited: false, notesEmptied: packNotes, newWords: true };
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
