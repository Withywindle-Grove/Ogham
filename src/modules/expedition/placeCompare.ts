// Compare (spec update-at-scale D4, ticket #384; frame 58-6 of december/58, approved 2026-12-02; ⚑ D-2 ruled A: only
// in the Update's preview, and it only shows). A place the GM edited keeps his words through an Update; Compare puts
// them beside the book's new words, one part at a time, only the parts that differ, the book's changed words marked
// (an underline on screen, words for a screen reader; never colour alone). Pure.
import { composePackPlace, type PackPiece, type PackPlaceEntry } from './placeFromPack.ts';
import { NOTE_HEADINGS, type PlaceNotes } from './placePlay.ts';
import type { StoredPackPiece, StoredPackPlace } from './placeRefresh.ts';

/** A run of the book's words: changed from the GM's, or shared with them. */
export interface CompareWords {
  text: string;
  changed: boolean;
}

/** One part that differs: its words, the GM's words, and the book's new words in runs. */
export interface ComparePart {
  label: 'Name' | 'What players call it' | 'What the players see' | 'Your notes' | 'What only you see';
  mine: string;
  book: CompareWords[];
}

/**
 * The book's words in runs, those not in the GM's marked changed (by word, in order: the longest run of words both
 * share is kept, the rest of the book's is changed). The spaces between two changed words are changed with them.
 */
export function wordChanges(mine: string, book: string): CompareWords[] {
  const tokens = book.split(/(\s+)/).filter((t) => t !== '');
  const bookWords = tokens.filter((t) => !/^\s+$/.test(t));
  const mineWords = mine.split(/\s+/).filter((t) => t !== '');
  // The longest common run of words, by the classic table (from the end, so a walk forward reads it).
  const n = bookWords.length;
  const m = mineWords.length;
  const table = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) table[i]![j] = bookWords[i] === mineWords[j] ? table[i + 1]![j + 1]! + 1 : Math.max(table[i + 1]![j]!, table[i]![j + 1]!);
  }
  const changed: boolean[] = [];
  for (let i = 0, j = 0; i < n; ) {
    if (j < m && bookWords[i] === mineWords[j]) {
      changed.push(false);
      i += 1;
      j += 1;
    } else if (j < m && table[i]![j + 1]! >= table[i + 1]![j]!) j += 1;
    else {
      changed.push(true);
      i += 1;
    }
  }
  // Each token's mark: a word its own; a space changed only between two changed words.
  const marks: boolean[] = [];
  let word = 0;
  tokens.forEach((t, at) => {
    if (!/^\s+$/.test(t)) marks.push(changed[word++]!);
    else marks.push(at > 0 && at < tokens.length - 1 && changed[word - 1]! && changed[word]!);
  });
  const runs: CompareWords[] = [];
  tokens.forEach((t, at) => {
    const last = runs.at(-1);
    if (last && last.changed === marks[at]) last.text += t;
    else runs.push({ text: t, changed: marks[at]! });
  });
  return runs;
}

const piecesText = (bodies: readonly { lead?: string; body: string }[]): string => bodies.map((p) => (p.lead ? `${p.lead}. ${p.body}` : p.body)).join('\n');
const gmText = (facts: readonly string[][]): string => facts.flat().filter(Boolean).join('\n');
const notesText = (notes: PlaceNotes): string => NOTE_HEADINGS.map((h) => notes[h] ?? '').filter(Boolean).join('\n');
const storedGm = (p: StoredPackPiece) => [p.gm.value, p.gm.trigger, p.gm.statLine];
const bookGm = (p: PackPiece) => [p.gm_value, p.gm_trigger, p.gm_stat_line];

/**
 * The parts of a place that differ from what the book's new entry composes, in a fixed order: its name, what players
 * call it, what the players see (its pieces, one a line), the GM's notes (one text, as a pack place's notes run across
 * the note columns), and what only the GM sees (the pieces' GM-only facts). Empty when nothing differs, or when the
 * book's new words can't be composed.
 */
export function comparePlace(place: StoredPackPlace, entry: PackPlaceEntry): ComparePart[] {
  const composed = composePackPlace(entry);
  if (!composed.ok) return [];
  const { details, notes, pieces } = composed.parts;
  const sides: [ComparePart['label'], string, string][] = [
    ['Name', place.name, entry.name],
    ['What players call it', place.playersName, details.players_name],
    ['What the players see', piecesText(place.pieces.map((p) => ({ body: p.text, ...(p.lead ? { lead: p.lead } : {}) }))), piecesText(pieces)],
    ['Your notes', notesText(place.notes), notesText(notes)],
    ['What only you see', gmText(place.pieces.map(storedGm)), gmText(pieces.map(bookGm))],
  ];
  return sides.filter(([, mine, book]) => mine !== book).map(([label, mine, book]) => ({ label, mine, book: wordChanges(mine, book) }));
}
