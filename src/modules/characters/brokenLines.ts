// Words broken into lines, for the printed sheet (filledPages.ts): what stays together, where a line ends, and how wide it
// is. Pure: `Measure` says how wide letters are.
/** How wide words are, in points, at a size in points. */
export type Measure = (text: string, size: number, bold: boolean) => number;

/** Words that stay together on a line. */
export interface Piece {
  text: string;
  bold: boolean;
  /** The rest of a word that was cut to fit a line: no space comes before it. */
  tight?: boolean;
  /** A new line of the text starts here, where the lines are kept (`linesOf`, `open`). */
  starts?: boolean;
}

export interface Paragraph {
  pieces: Piece[];
  /** Words at the right end of its last line: a thing's weight. */
  right: string;
  /** It may break anywhere between two pieces; one that may not moves whole. */
  breaks: boolean;
  /** The label over a list: it is not one of the list's things. */
  heading: boolean;
  /** A thing carried: never broken between two boxes or pages, also where a text runs on. */
  whole: boolean;
  /** The name of the trait whose words these are: an extra page that starts inside a trait says it again. */
  of: Piece[] | null;
}

export interface Line {
  words: { text: string; bold: boolean; left: number }[];
  pieces: Piece[];
  width: number;
  /** The last line of its paragraph. */
  ends: boolean;
}

export const splitWords = (text: string, bold = false): Piece[] => text.split(/\s+/).filter(Boolean).map((word) => ({ text: word, bold }));
/** A name before its text: "Damp skin." */
export const lead = (name: string): Piece[] => splitWords(/[.:!?;,…]$/.test(name.trim()) || !name.trim() ? name : `${name.trim()}.`, true);
export const paragraph = (pieces: Piece[], more: Partial<Paragraph> = {}): Paragraph => ({ pieces, right: '', breaks: false, heading: false, whole: false, of: null, ...more });
/** Names after each other, each kept whole: "Common, Marsh, Old Reed". */
export const joined = (names: readonly string[]): Piece[] => names.map((name, i) => ({ text: i < names.length - 1 ? `${name},` : name, bold: false }));

/** A piece wider than a whole line, cut into parts that fit. */
function fitting(piece: Piece, width: number, size: number, measure: Measure): Piece[] {
  if (measure(piece.text, size, piece.bold) <= width) return [piece];
  const cut = (text: string, first: boolean): Piece => ({ text, bold: piece.bold, ...(first && !piece.tight ? {} : { tight: true }), ...(first && piece.starts ? { starts: true } : {}) });
  const spaced = splitWords(piece.text, piece.bold);
  if (spaced.length > 1) return spaced.flatMap((word) => fitting(word, width, size, measure));
  const parts: Piece[] = [];
  let part = '';
  for (const letter of piece.text) {
    if (part && measure(part + letter, size, piece.bold) > width) {
      parts.push(cut(part, parts.length === 0));
      part = '';
    }
    part += letter;
  }
  return [...parts, cut(part, parts.length === 0)];
}

/** The lines a paragraph takes at a size, in a width. `open`: a new line where its text has one, else all run on. */
export function linesOf(pieces: readonly Piece[], width: number, size: number, measure: Measure, open = false): Line[] {
  const space = measure(' ', size, false);
  const lines: Line[] = [];
  let line: Line = { words: [], pieces: [], width: 0, ends: false };
  for (const piece of pieces.flatMap((p) => fitting(p, width, size, measure))) {
    const last = line.words.at(-1);
    const joins = last?.bold === piece.bold;
    const text = joins ? `${last!.text}${piece.tight ? '' : ' '}${piece.text}` : piece.text;
    const left = joins ? last!.left : last ? line.width + space : 0;
    const end = left + measure(text, size, piece.bold);
    if (last && (end > width || (open && piece.starts))) {
      lines.push(line);
      line = { words: [{ ...piece, left: 0 }], pieces: [piece], width: measure(piece.text, size, piece.bold), ends: false };
    } else {
      line = { words: [...(joins ? line.words.slice(0, -1) : line.words), { text, bold: piece.bold, left }], pieces: [...line.pieces, piece], width: end, ends: false };
    }
  }
  if (line.words.length > 0) lines.push(line);
  return lines.map((l, i) => ({ ...l, ends: i === lines.length - 1 }));
}

/**
 * Lines of a text that goes on elsewhere (`after`), cut back to the last sentence, or line of the text, that ends in
 * them, when at most `most` lines are given up for it. A list's number ("2.") ends no sentence, nor does a stop before a
 * small letter ("40 ft. of rope").
 */
export function toSentenceEnd(taken: readonly Line[], after: readonly Piece[], most: number, size: number, measure: Measure): { taken: Line[]; after: Piece[] } | null {
  const ends = ({ text, bold }: Piece, next: Piece | undefined) => !bold && (!!next?.starts || (/[.!?]["'”’)]*$/.test(text) && !/^\d+\.$/.test(text) && !/^\p{Ll}/u.test(next?.text ?? '')));
  for (let n = taken.length - 1; n >= Math.max(0, taken.length - 1 - most); n -= 1) {
    const { pieces } = taken[n]!;
    const next = taken[n + 1]?.pieces[0] ?? after[0];
    const count = pieces.findLastIndex((piece, i) => ends(piece, pieces[i + 1] ?? next)) + 1;
    if (count > 0) return { taken: [...taken.slice(0, n), ...linesOf(pieces.slice(0, count), Infinity, size, measure)], after: [...pieces.slice(count), ...taken.slice(n + 1).flatMap((l) => l.pieces), ...after] };
  }
  return null;
}

/** Whether a line is a heading over the words after it: it does not stand alone at the foot of a box or a page. */
export const isHeading = (line: Line): boolean => !line.ends && line.words.every(({ bold }) => bold);
