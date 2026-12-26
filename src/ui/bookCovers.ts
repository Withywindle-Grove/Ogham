// The six spell books of Copy (MGT4, #2131; mgt-60 to mgt-62; page 104, 104-D7 and 104-D10, approved by Francis
// 2026-12-24): a closed book with a quiet cover, brass corners, a ribbon and a gold symbol. Pictures, never live SVG:
// `node scripts/draw-book-covers.mjs` draws them from the `--cover-*` tokens and the icon set's symbols, and
// tests/layout/magicLooks.spec.ts checks each file against that drawing. One file each, on a clear ground: the drawing
// is the same in light and dark. The symbols' authors are in the Credits, from the icon set.
import iron from './bookCovers/iron.png';
import moss from './bookCovers/moss.png';
import plum from './bookCovers/plum.png';
import russet from './bookCovers/russet.png';
import slate from './bookCovers/slate.png';
import umber from './bookCovers/umber.png';

export interface BookCover {
  /** The cover's colour: its tokens are `--cover-<id>` and `--cover-<id>-edge`. */
  id: string;
  /** The picture's address. */
  src: string;
}

/** The covers in the order books are given them (page 104's note on 104-D7). */
export const BOOK_COVERS: readonly BookCover[] = [
  { id: 'moss', src: moss },
  { id: 'slate', src: slate },
  { id: 'russet', src: russet },
  { id: 'umber', src: umber },
  { id: 'plum', src: plum },
  { id: 'iron', src: iron },
];
