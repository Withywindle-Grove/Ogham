// The book's text for the GM (fx3-10; page 77, 77-H1; book mode since pp93-1, 93-16; bk-1, 2026-12-20): what book mode
// on one place's card holds, the book's words whole and the rows no piece names. Pure; `BookTextBody` (PlaceFacts.tsx)
// only draws it.
import type { HandRow } from '../modules/expedition/pieceNames.ts';
import type { PlaceBookText } from '../modules/expedition/placeFacts.ts';

/**
 * What book mode holds (fx3-10; page 77, 77-H1; replacing sf-24's quiet line; pp93-1): the book's words, whole, word for
 * word, even where a piece says them too (Francis, 2026-12-20: it is the table's fallback when the app can't model
 * something; it replaced #1299's "only the words no piece says"), and the rows no piece names.
 */
export interface BookFold<D> {
  words: PlaceBookText | null;
  statLines: readonly HandRow<D>[];
  items: readonly HandRow<D>[];
}

/**
 * The book fold of one place's card (fx3-10; page 77, 77-H1; bk-1). `text` is the place's book text; `rows` the stat
 * lines and items no piece names. Null: no book text and no rows, so no book button. Pure.
 */
export function bookFoldOf<D>(text: PlaceBookText | null, rows: { statLines: readonly HandRow<D>[]; items: readonly HandRow<D>[] } | null): BookFold<D> | null {
  const statLines = rows?.statLines ?? [];
  const items = rows?.items ?? [];
  if (!text && statLines.length === 0 && items.length === 0) return null;
  return { words: text, statLines, items };
}
