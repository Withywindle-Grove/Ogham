// Two lines of one person or one hoard at a place (#2468, #2672, #2673): an Update leaves the book's new line, hidden, before the
// older words that players were shown. The GM's taps mean the line shown now, else one shown at any time, else the first. "At any
// time" is the rule of an Update (`loadMadePlaces`): to any group, at the place or from its town, hidden again or not. The page's own
// read knows this visit only, so it is read apart, and only for lines that it can't tell apart.
import type { Db } from '../../core/supabase.ts';
import { loadRevealed } from './itemTruth.ts';
import { idsInFacts, shownLineFirst } from './pieceNames.ts';
import type { Piece, PieceKind } from './placePlay.ts';

/** The kinds of piece that are never met, whatever their GM facts name. */
export const NEVER_MET: ReadonlySet<PieceKind> = new Set(['description', 'treasure', 'hazard']);

/** Who or what a line is one line of: a hoard with words of its own by its name, a person by id; null for any other line. */
function lineOfWhat(piece: Piece): string | null {
  if (piece.kind === 'treasure') {
    const hoard = (piece.lead ?? '').trim();
    return hoard ? `hoard/${hoard}` : null;
  }
  const person = idsInFacts(piece.gm).find((named) => named.kind === 'npc');
  return person ? `npc/${person.id}` : null;
}

/** The place's lines of the same person or hoard, of the same kind, in the place's order; the piece alone when it is neither. */
export function linesAlike(piece: Piece, pieces: readonly Piece[]): readonly Piece[] {
  const what = lineOfWhat(piece);
  const alike = what === null ? [] : pieces.filter((p) => p.kind === piece.kind && lineOfWhat(p) === what);
  return alike.length > 0 ? alike : [piece];
}

/** Two lines or more, and none shown now: only the wider read tells them apart. */
const inDoubt = (lines: readonly Piece[]) => lines.length > 1 && !lines.some((p) => p.shown);

/**
 * The ids of the lines in doubt, as each pick groups them: an edit those of one kind (`linesAlike`), a meeting a person's of every
 * kind that is met (`personLine`, placeMeet.ts).
 */
export function linesInDoubt(pieces: readonly Piece[]): string[] {
  const of = new Map<string, Piece[]>();
  for (const p of pieces) {
    const what = lineOfWhat(p);
    if (what === null) continue;
    for (const key of [`${p.kind}:${what}`, ...(NEVER_MET.has(p.kind) ? [] : [`met:${what}`])]) of.set(key, [...(of.get(key) ?? []), p]);
  }
  return [...new Set([...of.values()].filter(inDoubt).flatMap((lines) => lines.map((p) => p.id)))];
}

/** Which of these lines were ever shown, by the rule of `loadMadePlaces` (change both); null if it couldn't be read. The GM's read. */
export async function loadShownBefore(db: Db, lines: readonly string[]): Promise<ReadonlySet<string> | null> {
  const [here, fromTown] = await Promise.all([loadRevealed(db, lines), db.from('town_piece_shows').select('piece_id').in('piece_id', [...lines]).eq('undone', false)]);
  if (!here || fromTown.error) return null;
  return new Set([...here, ...fromTown.data.map((s) => s.piece_id)]);
}

/** The line an edit of `piece` means; null while it takes `before` to tell, and that is not read. */
export function lineToEdit(piece: Piece, pieces: readonly Piece[], before: ReadonlySet<string> | null): Piece | null {
  const lines = linesAlike(piece, pieces);
  if (before === null && inDoubt(lines)) return null;
  return shownLineFirst(lines, before ?? undefined);
}
