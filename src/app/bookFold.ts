// "From the book, for the GM" (fx3-10; page 77, 77-H1; #1299): what the fold on one place's card holds, the book's
// words no piece says and the rows no piece names. Pure; `BookTextFold` (PlaceFacts.tsx) only draws it.
import type { HandRow } from '../modules/expedition/pieceNames.ts';
import { sectionFirstLine, type PlaceBookText } from '../modules/expedition/placeFacts.ts';
import type { RuleBlock } from '../modules/expedition/placeRules.ts';

/**
 * What "From the book, for the GM" holds (fx3-10; page 77, 77-H1; replacing sf-24's quiet line; #1299): the book's
 * words (on a place with pieces, those no piece says), the rows no piece names, and the words its folded row shows.
 */
export interface BookFold<D> {
  words: PlaceBookText | null;
  statLines: readonly HandRow<D>[];
  items: readonly HandRow<D>[];
  /** Folded, under the heading: the rows' names ("Eel, Old Harl") on a place with pieces, else the book's first line. */
  folded: string;
}

/** The fold rows' names, comma-joined, in the order drawn ("Eel, Old Harl"); a row with no name gives none. */
export const foldNamesLine = <D>(rows: readonly HandRow<D>[]): string => rows.flatMap((r) => (r.form === 'missing' ? [] : [r.name])).join(', ');

/** A piece's words as the fold reads them: its lead-in, if any, and its words (a `Piece` is one). */
export interface SaidPiece {
  lead?: string;
  text: string;
}

// Words as the fold compares them: spaces collapsed, case ignored.
const sayWords = (value: string): string => value.replace(/\s+/g, ' ').trim().toLowerCase();
const WORDISH = /[\p{L}\p{M}\p{N}]/u;
// A paragraph with a lead-in this short or shorter is judged with its lead-in ("Fears: Fire."), so a word or two is
// never said by chance.
const SHORT_WORDS = 3;

/** Whether `words` stand whole in `said`: found, and not inside a longer word ("armed" in "unarmed"). */
function standsIn(said: string, words: string): boolean {
  for (let at = said.indexOf(words); at >= 0; at = said.indexOf(words, at + 1)) {
    const before = at > 0 && WORDISH.test(words[0]!) && WORDISH.test(said[at - 1]!);
    const end = at + words.length;
    const after = end < said.length && WORDISH.test(words[words.length - 1]!) && WORDISH.test(said[end]!);
    if (!before && !after) return true;
  }
  return false;
}

/** A said paragraph as a label over the list after it: its first sentence, cut as a folded line is ("Old Harl, a ferryman."). */
const labelOf = (words: string): string => sectionFirstLine(words.split(/(?<=[.!?])\s/)[0] ?? words);

/**
 * The book's blocks that no piece on the card says (#1299, mending fx3-10's drop): a block stays when its words, spaces
 * collapsed and case ignored, stand nowhere whole in the pieces' words (each piece's "lead-in: words"). A list keeps only
 * its lines no piece says ("Wants: …", "Fears: …"); a paragraph with a lead-in is judged by its words after the lead-in,
 * or, when they are three words or fewer, with it (or as a piece's whole words); a table stays, as no piece holds one; a boxed aside keeps the blocks
 * inside it that stay. Sub-headings stay only over a block that stays (a heading heads what follows it up to the next
 * heading); a source stays in place when a block since the
 * last source stays. A said paragraph right before a list that stays gives the list a sub-heading of its first sentence,
 * so whose "Wants" they are still shows. Pure.
 */
export function blocksNoPieceSays(blocks: readonly RuleBlock[], pieces: readonly SaidPiece[]): RuleBlock[] {
  const said = sayWords(pieces.map((p) => (p.lead ? `${p.lead}: ${p.text}` : p.text)).join(' \n '));
  const unsaid = (words: string): boolean => {
    const w = sayWords(words);
    return w !== '' && !standsIn(said, w);
  };
  // A piece's own words, whole: a short lead-in paragraph a piece holds without the book's lead-in is still said.
  const whole = new Set(pieces.filter((p) => !p.lead).map((p) => sayWords(p.text)));
  const kept: RuleBlock[] = [];
  let headings: RuleBlock[] = [];
  let keptSinceSource = false;
  let saidBefore: string | null = null;
  let afterHeading = false;
  const keep = (block: RuleBlock) => {
    kept.push(...headings, block);
    headings = [];
    keptSinceSource = true;
  };
  for (const block of blocks) {
    const previous = saidBefore;
    saidBefore = null;
    const headingBefore = afterHeading;
    afterHeading = block.kind === 'h';
    // A heading heads what follows it up to the next heading: one after a block starts afresh; one straight after
    // another is its sub-heading, and both wait.
    if (block.kind === 'h') headings = headingBefore ? [...headings, block] : [block];
    else if (block.kind === 'source') {
      if (keptSinceSource) kept.push(block);
      keptSinceSource = false;
      headings = [];
    } else if (block.kind === 'p') {
      const short = block.lead !== '' && block.text.trim().split(/\s+/).length <= SHORT_WORDS;
      const heldWhole = short && whole.has(sayWords(block.text));
      if (!heldWhole && unsaid(short ? `${block.lead}: ${block.text}` : block.text || block.lead)) keep(block);
      else saidBefore = block.text || block.lead;
    } else if (block.kind === 'list') {
      const items = block.items.filter(unsaid);
      if (items.length === 0) continue;
      if (previous) headings.push({ kind: 'h', text: labelOf(previous) });
      keep({ ...block, items });
    } else if (block.kind === 'box') {
      const inner = blocksNoPieceSays(block.blocks, pieces);
      if (inner.some((b) => b.kind !== 'source')) keep({ ...block, blocks: inner });
    } else keep(block);
  }
  return kept;
}

/** The first words of some blocks, cut as a folded section's are (mc-40): the first block that has words, past any sub-heading. */
function blocksFirstLine(blocks: readonly RuleBlock[]): string {
  for (const block of blocks) {
    const words = block.kind === 'p' ? block.text || block.lead : block.kind === 'list' ? (block.items[0] ?? '') : block.kind === 'box' ? block.title || blocksFirstLine(block.blocks) : block.kind === 'table' ? block.title : '';
    if (words.trim()) return sectionFirstLine(words);
  }
  return '';
}

/**
 * The book fold of one place's card (fx3-10; page 77, 77-H1; #1299). `pieces` are the card's pieces (their lead-ins and
 * words); none means a place with no pieces (reading ahead counts as one). On a place with pieces the fold keeps only the book's
 * blocks no piece says (`blocksNoPieceSays`: a person's "Wants" and "Fears" lines stay) and the rows no piece names;
 * folded, its line names those rows, else the first of the words left; with neither, no fold. A place with no pieces
 * keeps the book's words, folded to their first line, and the rows after them. Null: no fold is drawn. Pure.
 */
export function bookFoldOf<D>(pieces: readonly SaidPiece[], text: PlaceBookText | null, rows: { statLines: readonly HandRow<D>[]; items: readonly HandRow<D>[] } | null): BookFold<D> | null {
  const statLines = rows?.statLines ?? [];
  const items = rows?.items ?? [];
  const all = [...statLines, ...items];
  if (pieces.length > 0) {
    const left = text ? blocksNoPieceSays(text.blocks, pieces) : [];
    const words = left.length > 0 ? { blocks: left, firstLine: blocksFirstLine(left) } : null;
    if (!words && all.length === 0) return null;
    return { words, statLines, items, folded: all.length > 0 ? foldNamesLine(all) : (words?.firstLine ?? '') };
  }
  if (!text && all.length === 0) return null;
  return { words: text, statLines, items, folded: text?.firstLine ?? '' };
}
