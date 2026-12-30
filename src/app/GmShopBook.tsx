// The book's words of a shop's place in the GM's pop-up (#2260; M50, twn-58): the place's own words over the table, its
// people apart as on the town's page, and its boxed rules under it, where the book says what the shop cannot hold. The GM
// reads them all here; their eyes and taps are the town page's (GmTownPage.tsx).
import { bookCardOf, type BookCard, type BookCardPart } from '../modules/expedition/bookCard.ts';
import { bookRowsOf } from '../modules/expedition/bookRows.ts';
import { bookTilesOf } from '../modules/expedition/bookTiles.ts';
import { tableEntriesOf } from '../modules/expedition/placeRules.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import type { ResolvedEntry } from '../modules/library/stack.ts';
import { BookRows } from '../ui/BookRows.tsx';

type Part = BookCardPart<ResolvedEntry>;
export interface ShopBook {
  card: BookCard<ResolvedEntry>;
  rules: BookCard<ResolvedEntry>;
  tableEntry: ReturnType<typeof tableEntriesOf>;
}

/** Only to read: no eye, and no tap. */
const plain = (part: Part): Part => ({ ...part, row: { ...part.row, id: null, tap: null }, under: part.under.map((list) => ({ ...list, row: { ...list.row, id: null, tap: null } })) });

export function shopBookOf(place: ResolvedEntry, setting: CampaignSetting): ShopBook {
  const own = setting.ownEntries ?? setting.all;
  const { card, tiles } = bookTilesOf(bookCardOf(bookRowsOf(place.data, own)));
  return {
    card: { pictures: [], parts: card.parts.map(plain), sections: card.sections.map(({ heading, parts }) => ({ heading: plain(heading), pictures: [], parts: parts.map(plain) })), sources: [] },
    rules: { pictures: [], parts: tiles.flatMap(({ kind, part }) => (kind === 'rule' ? [plain(part)] : [])), sections: [], sources: [] },
    tableEntry: tableEntriesOf(own, place.packId),
  };
}

const nothing = () => undefined;

export function ShopBookWords({ book, part }: { book: ShopBook; part: 'card' | 'rules' }) {
  const card = book[part];
  if (card.parts.length === 0 && card.sections.length === 0) return null;
  return <BookRows card={card} tableEntry={book.tableEntry} eyes={null} onTap={nothing} onCreature={nothing} />;
}
