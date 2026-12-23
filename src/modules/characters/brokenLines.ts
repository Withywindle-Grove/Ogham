// Words broken into lines, for the printed sheet (filledPages.ts): what stays together, where a line ends, and how wide it
// is. Pure: `Measure` says how wide letters are.
/** How wide words are, in points, at a size in points. */
export type Measure = (text: string, size: number, bold: boolean) => number;

/** Words that stay together on a line. */
export interface Piece {
  text: string;
  bold: boolean;
}

export interface Paragraph {
  pieces: Piece[];
  /** Words at the right end of its last line: a thing's weight. */
  right: string;
  /** It may break anywhere between two pieces; one that may not moves whole. */
  breaks: boolean;
  /** The label over a list: it is not one of the list's things. */
  heading: boolean;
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
export const lead = (name: string): Piece[] => splitWords(/[.:!?]$/.test(name.trim()) || !name.trim() ? name : `${name.trim()}.`, true);
export const paragraph = (pieces: Piece[], more: Partial<Paragraph> = {}): Paragraph => ({ pieces, right: '', breaks: false, heading: false, ...more });
/** Names after each other, each kept whole: "Common, Marsh, Old Reed". */
export const joined = (names: readonly string[]): Piece[] => names.map((name, i) => ({ text: i < names.length - 1 ? `${name},` : name, bold: false }));

/** A piece wider than a whole line, cut into parts that fit. */
function fitting(piece: Piece, width: number, size: number, measure: Measure): Piece[] {
  if (measure(piece.text, size, piece.bold) <= width) return [piece];
  const spaced = splitWords(piece.text, piece.bold);
  if (spaced.length > 1) return spaced.flatMap((word) => fitting(word, width, size, measure));
  const parts: Piece[] = [];
  let part = '';
  for (const letter of piece.text) {
    if (part && measure(part + letter, size, piece.bold) > width) {
      parts.push({ text: part, bold: piece.bold });
      part = '';
    }
    part += letter;
  }
  return [...parts, { text: part, bold: piece.bold }];
}

/** The lines a paragraph takes at a size, in a width. */
export function linesOf(pieces: readonly Piece[], width: number, size: number, measure: Measure): Line[] {
  const space = measure(' ', size, false);
  const lines: Line[] = [];
  let line: Line = { words: [], pieces: [], width: 0, ends: false };
  for (const piece of pieces.flatMap((p) => fitting(p, width, size, measure))) {
    const last = line.words.at(-1);
    const joins = last?.bold === piece.bold;
    const text = joins ? `${last!.text} ${piece.text}` : piece.text;
    const left = joins ? last!.left : last ? line.width + space : 0;
    const end = left + measure(text, size, piece.bold);
    if (last && end > width) {
      lines.push(line);
      line = { words: [{ ...piece, left: 0 }], pieces: [piece], width: measure(piece.text, size, piece.bold), ends: false };
    } else {
      line = { words: [...(joins ? line.words.slice(0, -1) : line.words), { text, bold: piece.bold, left }], pieces: [...line.pieces, piece], width: end, ends: false };
    }
  }
  if (line.words.length > 0) lines.push(line);
  return lines.map((l, i) => ({ ...l, ends: i === lines.length - 1 }));
}
