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

// Words as the fold compares them: spaces collapsed, case ignored.
const sayWords = (value: string): string => value.replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * The book's blocks that no piece on the card says (#1299, mending fx3-10's drop): a block stays when its words, spaces
 * collapsed and case ignored, stand nowhere in the pieces' words (`pieceWords`, each piece's lead-in and words). A list
 * keeps only its lines no piece says ("Wants: …", "Fears: …"); a paragraph with a lead-in is judged by its words after
 * the lead-in; a table stays, as no piece holds one; a boxed aside keeps the blocks inside it that stay. A sub-heading
 * stays only when a block it heads stays, and the source only when something else stays. Pure.
 */
export function blocksNoPieceSays(blocks: readonly RuleBlock[], pieceWords: readonly string[]): RuleBlock[] {
  const said = sayWords(pieceWords.join(' \n '));
  const unsaid = (words: string): boolean => {
    const w = sayWords(words);
    return w !== '' && !said.includes(w);
  };
  const kept: RuleBlock[] = [];
  const sources: RuleBlock[] = [];
  let heading: RuleBlock | null = null;
  const keep = (block: RuleBlock) => {
    if (heading) kept.push(heading);
    heading = null;
    kept.push(block);
  };
  for (const block of blocks) {
    if (block.kind === 'h') heading = block;
    else if (block.kind === 'source') sources.push(block);
    else if (block.kind === 'p') {
      if (unsaid(block.text || block.lead)) keep(block);
    } else if (block.kind === 'list') {
      const items = block.items.filter(unsaid);
      if (items.length > 0) keep({ ...block, items });
    } else if (block.kind === 'box') {
      const inner = blocksNoPieceSays(block.blocks, pieceWords);
      if (inner.some((b) => b.kind !== 'source')) keep({ ...block, blocks: inner });
    } else keep(block);
  }
  return kept.length > 0 ? [...kept, ...sources] : [];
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
 * The book fold of one place's card (fx3-10; page 77, 77-H1; #1299). `pieceWords` holds the words of the card's pieces;
 * none means a place with no pieces (reading ahead counts as one). On a place with pieces the fold keeps only the book's
 * blocks no piece says (`blocksNoPieceSays`: a person's "Wants" and "Fears" lines stay) and the rows no piece names;
 * folded, its line names those rows, else the first of the words left; with neither, no fold. A place with no pieces
 * keeps the book's words, folded to their first line, and the rows after them. Null: no fold is drawn. Pure.
 */
export function bookFoldOf<D>(pieceWords: readonly string[], text: PlaceBookText | null, rows: { statLines: readonly HandRow<D>[]; items: readonly HandRow<D>[] } | null): BookFold<D> | null {
  const statLines = rows?.statLines ?? [];
  const items = rows?.items ?? [];
  const all = [...statLines, ...items];
  if (pieceWords.length > 0) {
    const left = text ? blocksNoPieceSays(text.blocks, pieceWords) : [];
    const words = left.length > 0 ? { blocks: left, firstLine: blocksFirstLine(left) } : null;
    if (!words && all.length === 0) return null;
    return { words, statLines, items, folded: all.length > 0 ? foldNamesLine(all) : (words?.firstLine ?? '') };
  }
  if (!text && all.length === 0) return null;
  return { words: text, statLines, items, folded: text?.firstLine ?? '' };
}
