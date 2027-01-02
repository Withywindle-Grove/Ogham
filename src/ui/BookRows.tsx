// A place's book text on the Scene's card (#1671; scene-build SB3; page 97, 97-G1 and 97-H2, approved 2026-12-21): the
// book's own words, set out as the book does. The read-aloud words stand behind a rule; a row is led by ➽, its list
// and a row the book gives a small arrow by ▸ (#2415); a Danger box and the boxes of people, items and rules are shaded; a table's rows stand under its name; the page
// is at the foot. A row the GM may show carries the app's eye at its right. A name the pack links is
// the app's Link in text where the packs can open it (`links`, #2355), over its row's own tap; else it is words. A box's tap covers the box, and a stat line in it is a button of its own beside that one:
// no button stands inside another. A table the pack names by id is a tap too, over its words and never its eyes (#1675).
// A trap's row (#1697; 97-G70): the name that begins it is underlined and opens the trap, beside the row's own tap where it
// has one; a row that begins with no name is a tap as a whole. Nothing else says that it is a trap.
// Each heading folds what stands under it, shut at first (#2038, BookSection.tsx); what stands before the first never does.
// The text's pictures (sfm-1, #2043): each above the words of its own section, a picture with its eye in the eyes' column,
// a diagram with none; a shut section shows a small copy of its first at the heading's right (BookRowPictures.tsx).
// The book's bold, italic and underlined words print as the pack marks them, and no words get a look of their own (#2366).
// A row whose tap gives treasure has an open hand after its words (#2383, GiveSign.tsx); so has a thing that a sentence
// names (#2385), but in a row or a box that has the hand itself. A request that the words link has the stabbed note after
// its paragraph's last word (#2417, RequestNotes.tsx), before the row's own hand.
// Words in, taps out; the wiring is src/app/PlaceBook.tsx.
import { Fragment, useContext, type ReactNode } from 'react';
import { wordsUnderHead } from '../modules/expedition/bookTiles.ts';
import { allParts, bookCardTable, bookRowName, shownIn, type BookCard, type BookCardPart, type BookCardSection } from '../modules/expedition/bookCard.ts';
import { ownStatBlock, type BookFoe, type BookRow, type BookRowPicture, type BookTap } from '../modules/expedition/bookRows.ts';
import type { TableEntry } from '../modules/expedition/placeRules.ts';
import { plainLinks, type LinkMark } from '../modules/library/linkMarks.ts';
import { leadWords, type RuleBlock } from '../modules/library/ruleText.ts';
import type { Giving } from '../modules/expedition/treasureHere.ts';
import { BookLinksContext, type BookLinks } from './bookLinks.ts';
import { beginsWithName, tapWords, type NamedEntry } from './bookRowTaps.ts';
import { pictureRow, smallCopy, type BookRowPictures } from './BookRowPictures.tsx';
import { BookSection } from './BookSection.tsx';
import { BookRowsTable } from './BookRowsTable.tsx';
import { GiveSign } from './GiveSign.tsx';
import { useRequestNotes } from './RequestNotes.tsx';
import { LinkedWords, type NameTap } from './LinkedWords.tsx';
import { TextLink } from './LinkInText.tsx';
import { EyeToggle, Spark } from './parts.tsx';
import { BookStatLine } from './StatWords.tsx';
import './BookRows.css';

/** The eyes of the rows, as one group is shown them; `tableRow` a table's row, in the pack's own count. */
export interface BookRowEyes {
  shown: (rowId: string, tableRow: number | null) => boolean;
  /** How much of a row players see: 1 for a row shown, and each shown row of a table, also of a table no pack has now. */
  shownOf: (rowId: string) => number;
  onToggle: (rowId: string, tableRow: number | null) => void;
  /** An eye's wrapper class: the reveal glow after its tap (92-6). */
  glowClass: (className: string, rowId: string, tableRow: number | null) => string;
}

/** The rows that are traps, and what a tap on one opens. */
export interface BookRowTraps {
  has: (rowId: string) => boolean;
  onOpen: (rowId: string) => void;
}

export interface BookRowsProps<E extends NamedEntry> {
  card: BookCard<E>;
  /** A table named by id, from the packs. */
  tableEntry: (tableId: string) => TableEntry | null;
  /** Null until the eyes have been read, a failed first read too (#1962): their column stays empty. */
  eyes: BookRowEyes | null;
  /** Without them the text's pictures are left out. */
  pictures?: BookRowPictures;
  onTap: (tap: BookTap<E>, button: Element) => void;
  /** A stat line's tap: the creature it names, and whom the box it stands in meets (none: not a danger box). */
  onCreature: (statBlockId: string, button: Element, box: readonly BookFoe<E>[]) => void;
  /** A named table's tap opens its rows (97-G34); without it, and for a table written in the text, there is none. */
  onTable?: (tableId: string, button: Element) => void;
  /** What a row's tap can give, the GM's alone (#2383); null for one that never gives. Without it no row has the sign. */
  giving?: (tap: BookTap<E>) => Giving | null;
  /** What the names the pack links open; without it none is a tap. */
  links?: BookLinks;
  /** The GM's traps; without it a trap's row is words like any other. */
  traps?: BookRowTraps;
  /** The players' look (`PlayersBookRows`): no box is shaded; the class each row adds, by its place (`BookCardPart.at`). */
  rowClass?: (at: number) => string;
  /** Whether a box names an item its reader knows is magic: the Spark before its title (SB4). The players' look alone. */
  spark?: (at: number) => boolean;
  /** The rows stand in a full tile (`BookTile`, #2246), whose head has the box's title and its eye: neither is drawn here. */
  inTile?: boolean;
}

export function BookRows<E extends NamedEntry>({ card, tableEntry, eyes, pictures, onTap, onCreature, onTable, giving, links, traps, rowClass, spark, inTile = false }: BookRowsProps<E>) {
  const box = rowClass ? ' book-rows__row--box' : ' book-rows__box';
  const own = (at: number) => rowClass?.(at) ?? '';
  const mark = (at: number) => spark?.(at) && MAGIC;
  const eyeOf = (row: BookRow<E>, tableRow: number | null = null, name = bookRowName(row)): ReactNode => {
    const { id } = row;
    if (id === null || inTile) return null;
    return (
      <span className="book-rows__eye">
        {eyes && (
          <span className={eyes.glowClass('book-rows__glow', id, tableRow)}>
            <EyeToggle label={`Show players: ${name}`} shown={eyes.shown(id, tableRow)} onChange={() => eyes.onToggle(id, tableRow)} />
          </span>
        )}
      </span>
    );
  };
  const trapOf = ({ id }: BookRow<E>) => (id !== null && traps?.has(id) ? () => traps.onOpen(id) : null);
  /** The trap's tap on the name that begins its row; undefined for a row that is none, or that begins with no name. */
  const nameTapOf = (row: BookRow<E>): NameTap | undefined => {
    const open = trapOf(row);
    if (!open || !beginsWithName(row.block)) return undefined;
    return (name) => (
      <TextLink className="book-rows__trap" label={`Open the trap: ${bookRowName(row)}`} popup onOpen={open}>
        {name}
      </TextLink>
    );
  };
  /** What the row's own tap can give; a trap with no name takes the whole row's tap, so it gives nothing. */
  const givingOf = (row: BookRow<E>) => (row.tap && giving && !(trapOf(row) && !beginsWithName(row.block)) ? giving(row.tap) : null);
  const endOf = (row: BookRow<E>) => {
    const gives = givingOf(row);
    return gives && <GiveSign giving={gives} />;
  };
  const tapOf = (row: BookRow<E>) => {
    const { tap } = row;
    const trap = trapOf(row);
    if (trap && !beginsWithName(row.block)) return <button type="button" className="book-rows__tap" aria-label={`Open the trap: ${bookRowName(row)}`} onClick={trap} />;
    return tap && <button type="button" className="book-rows__tap" aria-label={`${tapWords(tap, bookRowName(row))}${givingOf(row) === 'given' ? ', given' : ''}`} onClick={(event) => onTap(tap, event.currentTarget)} />;
  };
  /** The links of a row that has the sign itself: the things its words name have none of their own. */
  const unsigned: BookLinks | null = links ? { canOpen: links.canOpen, onOpen: links.onOpen, ...(links.telling && { telling: links.telling }) } : null;
  const signedOnce = (row: BookRow<E>, words: ReactNode) => ((givingOf(row) ?? 'none') === 'none' ? words : <BookLinksContext.Provider value={unsigned}>{words}</BookLinksContext.Provider>);
  /** A row and its eye, side by side. */
  const line = (row: BookRow<E>, key: number, words: ReactNode, className = '') => (
    <div key={key} className={`book-rows__row${row.id === null || inTile ? '' : ' book-rows__row--eye'}${className}${own(key)}`}>
      <div className="book-rows__words">
        {tapOf(row)}
        {signedOnce(row, words)}
      </div>
      {eyeOf(row)}
    </div>
  );
  const table = (row: BookRow<E>, key: number) => {
    const drawn = bookCardTable(row.block, tableEntry);
    if (!drawn) return null;
    const eye = row.id === null ? undefined : (at: number, name: string) => eyeOf(row, at, name);
    const { block } = row;
    // A trap whose row is a table has no name in a sentence: the table as a whole is its tap.
    const trap = trapOf(row);
    const rows = onTable && block.kind === 'tableRef' ? { label: `Open the table: ${drawn.title}`, open: (button: Element) => onTable(block.tableId, button) } : undefined;
    return (
      <div key={key} className={rowClass ? `book-rows__row${own(key)}` : 'book-rows__box'}>
        <BookRowsTable table={drawn} eye={eye} stop={!!rowClass} tap={trap ? { label: `Open the trap: ${drawn.title}`, open: trap } : rows} />
      </div>
    );
  };
  const part = ({ at, row, under }: BookCardPart<E>) => {
    const { block } = row;
    if (block.kind === 'table' || block.kind === 'tableRef') return table(row, at);
    if (block.kind === 'box') return line(row, at, <Box row={row} untitled={inTile} mark={mark(at)} tableEntry={tableEntry} onCreature={onCreature} nameTap={nameTapOf(row)} end={endOf(row)} />, row.aloud ? '' : `${box}${row.tap?.kind === 'fight' ? ' book-rows__box--danger' : ''}`);
    if (under.length === 0) return line(row, at, <Block block={block} aloud={row.aloud} mark={mark(at)} nameTap={nameTapOf(row)} end={endOf(row)} />);
    return (
      <div key={at} className="book-rows__group">
        {line(row, at, <Block block={block} aloud={row.aloud} mark={mark(at)} nameTap={nameTapOf(row)} end={endOf(row)} />)}
        {under.map(({ at: under, row: one }) => line(one, under, <Block block={one.block} aloud={false} nameTap={nameTapOf(one)} end={endOf(one)} />, ' book-rows__row--under'))}
      </div>
    );
  };
  const picture = (one: BookRowPicture, key: number) => pictureRow(pictures, one, key);
  /** How much of a section players see, its pictures too; null while any eye of it is unread. */
  const shownUnder = ({ parts, pictures: own }: BookCardSection<E>): number | null => {
    const seen = pictures?.eyes?.shown;
    // A place whose text has only pictures reads no eyes of rows.
    if ((!eyes && shownIn(parts, () => 1) > 0) || (pictures && own.length > 0 && !seen)) return null;
    return (eyes ? shownIn(parts, eyes.shownOf) : 0) + new Set(own.flatMap(({ id }) => (seen?.(id) ? [id] : []))).size;
  };
  const drawn = (
    <div className={rowClass ? 'book-rows book-rows--players' : 'book-rows'}>
      {!rowClass && card.pictures.map(picture)}
      {(rowClass ? allParts(card) : card.parts).map(part)}
      {!rowClass && card.sections.length > 0 && (
        <div className="book-rows__sections">
          {card.sections.map((section) => {
            const { heading: { at, row }, parts, pictures: own } = section;
            const hasUnder = parts.length > 0 || own.some((one, i) => picture(one, i) !== null);
            // A heading that is a tap itself holds no other: its words are plain.
            const under = () => (
              <>
                {own.map(picture)}
                {parts.map(part)}
              </>
            );
            return <BookSection key={at} row={row} name={row.block.kind === 'h' && (hasUnder || trapOf(row) ? plainLinks(row.block.text) : <Words>{row.block.text}</Words>)} eye={eyeOf(row)} shown={shownUnder(section)} small={smallCopy(pictures, own)} under={hasUnder ? under : null} onTrap={trapOf(row)} />;
          })}
        </div>
      )}
      {card.sources.map((source, i) => (
        <p key={i} className="book-rows__source">
          {plainLinks(source)}
        </p>
      ))}
    </div>
  );
  return <BookLinksContext.Provider value={links ?? null}>{drawn}</BookLinksContext.Provider>;
}

/** A row's words alone, with what stands under it: the trap's pop-up and "Who is caught?" (#1697). No eye and no tap. */
export function BookPartWords<E extends NamedEntry>({ part, tableEntry }: { part: Pick<BookCardPart<E>, 'row' | 'under'>; tableEntry: (tableId: string) => TableEntry | null }) {
  const words = (row: BookRow<E>) => {
    const table = bookCardTable(row.block, tableEntry);
    return table ? <BookRowsTable table={table} /> : row.block.kind === 'box' ? <Box row={row} tableEntry={tableEntry} /> : <Block block={row.block} aloud={row.aloud} />;
  };
  return (
    <div className="book-rows">
      <div className="book-rows__group">
        {words(part.row)}
        {part.under.map(({ at, row }) => <Fragment key={at}>{words(row)}</Fragment>)}
      </div>
    </div>
  );
}

const nothing = () => undefined;

/**
 * The rows a player was shown (#1688; 97-P2): the same card with no eye, no shaded box and nothing to tap, a name bold,
 * and no section folded: a shut one would hide what the GM just showed. `rowClass`: a class of the
 * row's own, " reveal-glow" say, by its place in the card. `inTile`: the words of a full tile of a town's page (#2248).
 */
export function PlayersBookRows({ card, rowClass, spark, inTile = false }: { card: BookCard<never>; rowClass: (at: number) => string; spark: (at: number) => boolean; inTile?: boolean }) {
  return <BookRows card={card} tableEntry={() => null} eyes={null} onTap={nothing} onCreature={nothing} rowClass={rowClass} spark={spark} inTile={inTile} />;
}

/** Before a magic item's title: the Spark, and the word for a screen reader. */
const MAGIC = (
  <>
    <Spark />
    <span className="visually-hidden">Magic: </span>
  </>
);

/** Words of the card: a name the pack links, as the card's reader has it. */
const Words = ({ children, nameTap, end }: { children: string; nameTap?: NameTap | undefined; end?: ReactNode }) => (
  <LinkedWords marked nameTap={nameTap} end={end}>
    {children}
  </LinkedWords>
);

/** A paragraph's or a point's words, with the note of each request they link; `lead`: the name before them, which may be the link. */
const Paragraph = ({ children, nameTap, lead = '' }: { children: string; nameTap?: NameTap | undefined; lead?: string }) => (
  <Words nameTap={nameTap} end={useRequestNotes(lead, children)}>
    {children}
  </Words>
);

/** The name that begins a row, then its words: `nameTap` takes the name alone, the space after it left out. `asPrinted`: no full stop of the app's. */
function Lead({ children, asPrinted, nameTap }: { children: string; asPrinted?: true | undefined; nameTap?: NameTap | undefined }) {
  const term = leadWords(children, asPrinted);
  const name = <strong>{nameTap ? plainLinks(term) : <Words>{term}</Words>}</strong>;
  return <>{nameTap ? nameTap(name) : name} </>;
}

const SMALL_ROW = 'book-rows__p book-rows__p--small';

/** The book's sign before a row: its large arrow, or its small one, which a list's lines have too (#2415). */
const Arrow = ({ small }: { small?: boolean | undefined }) => (
  <span className={small ? 'book-rows__mark book-rows__mark--small' : 'book-rows__mark'} aria-hidden="true">
    {small ? '▸' : '➽'}
  </span>
);

/**
 * One block of plain words: a paragraph, a term and its words, a list, a heading. `title`: a box's own, which its first
 * words follow. `nameTap` draws the name that begins it; `mark` stands before it, `end` after its last word.
 */
function Block({ block, aloud, title = null, mark, nameTap, end }: { block: RuleBlock; aloud: boolean; title?: string | null; mark?: ReactNode; nameTap?: NameTap | undefined; end?: ReactNode }) {
  switch (block.kind) {
    case 'h':
      return (
        <h3 className="book-rows__heading">
          {mark}
          <Words>{block.text}</Words>
        </h3>
      );
    case 'lead':
      return (
        <p className={block.sub && !title ? SMALL_ROW : 'book-rows__p'}>
          {!title && <Arrow small={block.sub} />}
          {mark}
          {title && <Lead nameTap={nameTap}>{title}</Lead>}
          <Lead asPrinted={block.asPrinted} nameTap={title ? undefined : nameTap}>
            {block.lead}
          </Lead>
          <Paragraph lead={block.lead}>{block.text}</Paragraph>
          {end}
        </p>
      );
    case 'list': {
      const Items = block.numbered ? 'ol' : 'ul';
      return (
        <Items className="book-rows__list">
          {block.items.map((item, i) => (
            <li key={i}>
              <Paragraph>{item}</Paragraph>
              {i === block.items.length - 1 && end}
            </li>
          ))}
        </Items>
      );
    }
    case 'p':
    case 'source':
    case 'statLine': {
      const small = block.kind === 'p' && block.sub && !aloud && !title;
      const words = (
        <p className={small ? SMALL_ROW : 'book-rows__p'}>
          {small && <Arrow small />}
          {mark}
          {title && <Lead nameTap={nameTap}>{title}</Lead>}
          <Paragraph nameTap={title ? undefined : nameTap}>{block.text}</Paragraph>
          {end}
        </p>
      );
      return aloud ? <blockquote className="book-rows__aloud">{words}</blockquote> : words;
    }
    // Drawn by the card itself: a table with its rows' eyes, a box with its tap.
    case 'table':
    case 'tableRef':
    case 'box':
      return null;
  }
}

/**
 * A box's words. A Danger box, a rule's and a plain one lead their first words with the title; a person's, an item's and
 * a creature's set it as the entry's name, a dash and the first words (97-H2), in italics only where the book has them (#2366). A person's own stat line in
 * their box is the box's words: a tap on it opens the person (#1673), as anywhere on the box.
 */
function Box<E extends NamedEntry>({ row, untitled = false, mark, tableEntry, onCreature, nameTap, end }: { row: BookRow<E>; untitled?: boolean; mark?: ReactNode; tableEntry: (tableId: string) => TableEntry | null; onCreature?: BookRowsProps<E>['onCreature']; nameTap?: NameTap | undefined; end?: ReactNode }) {
  const foes = row.tap?.kind === 'fight' ? row.tap.foes : [];
  const links = useContext(BookLinksContext);
  if (row.block.kind !== 'box') return null;
  // Under a tile's own head, a text that begins with the same name does not say it again (F47).
  const blocks = untitled ? wordsUnderHead(row.block.title, row.block.blocks) : row.block.blocks;
  const title = untitled ? null : row.block.title;
  const named = !row.aloud && row.tap?.kind !== 'fight' && (row.named || row.tap?.kind === 'npc' || row.tap?.kind === 'item' || blocks.some((b) => b.kind === 'statLine'));
  const [first] = blocks;
  // Only the same id as the line's makes it their own line; trimmed, as the line's is (`ruleText.ts`).
  const own = row.tap?.kind === 'npc' ? ownStatBlock(row.tap.entry?.data) : null;
  const leads = !!title && first !== undefined && (first.kind === 'p' || (first.kind === 'lead' && !named));
  const titleName = (className?: string) => {
    const name = <span className={className}>{plainLinks(title ?? '')}</span>;
    return nameTap ? nameTap(name) : name;
  };
  // After the last word: in the last block's own line, or on a line of its own after a stat line or a table.
  const last = blocks[blocks.length - 1]?.kind;
  const ends = last === 'p' || last === 'lead' || last === 'list';
  const inner = blocks.map((block, i) => {
    const tail = ends && i === blocks.length - 1 ? end : null;
    if (block.kind === 'statLine') return <BookStatLine key={i} block={own !== null && block.statBlockId === own ? { ...block, statBlockId: null } : block} names={(block.statBlockId !== null && row.statNames?.get(block.statBlockId)) || null} {...(onCreature && { onCreature: (id: string, button: Element) => onCreature(id, button, foes) })} />;
    if (block.kind === 'table' || block.kind === 'tableRef') {
      const table = bookCardTable(block, tableEntry);
      return table && <BookRowsTable key={i} table={table} />;
    }
    if (i === 0 && leads) {
      if (named && block.kind === 'p')
        return (
          <p key={i} className="book-rows__p">
            {mark}
            {titleName('book-rows__entry')}
            {' – '}
            <Paragraph>{block.text}</Paragraph>
            {tail}
          </p>
        );
      return <Block key={i} block={block} aloud={false} title={title} mark={mark} nameTap={nameTap} end={tail} />;
    }
    return <Block key={i} block={block} aloud={false} end={tail} />;
  });
  const words = (
    <>
      {title && !leads && (
        <p className={named ? 'book-rows__p book-rows__entry' : 'book-rows__p book-rows__title'}>
          {mark}
          {titleName()}
        </p>
      )}
      {inner}
      {!ends && end && <p className="book-rows__p">{end}</p>}
    </>
  );
  if (row.aloud) return <blockquote className="book-rows__aloud">{words}</blockquote>;
  // A creature linked in a danger box is met as its stat line's tap meets it: as the box does (#2096).
  const boxed = links && foes.length > 0 ? { ...links, onOpen: (link: LinkMark, at: Element) => links.onOpen(link, at, foes) } : links;
  return (
    <BookLinksContext.Provider value={boxed}>
      <div className="book-rows__inner">{words}</div>
    </BookLinksContext.Provider>
  );
}
