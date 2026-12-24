// A place's book text on the Scene's card (#1671; scene-build SB3; page 97, 97-G1 and 97-H2, approved 2026-12-21): the
// book's own words, set out as the book does. The read-aloud words stand behind a rule; a row is led by ➽ and its list
// by ▸; a Danger box and the boxes of people, items and rules are shaded; a table's rows stand under its name; the page
// is at the foot. A row the GM may show carries the app's eye at its right. A name the pack marks is bold and underlined,
// and never a tap (srp-1). A box's tap covers the box, and a stat line in it is a button of its own beside that one:
// no button stands inside another. A table the pack names by id is a tap too, over its words and never its eyes (#1675).
// Each heading of the text folds what stands under it (sfm-1, #2038; page 102, 102-G1, 102-G2, 102-H1): every section
// starts shut, and a shut one says how many of its rows players see. What stands before the first heading never folds.
// Words in, taps out; the wiring is src/app/PlaceBook.tsx.
import { Fragment, useId, useState, type ReactNode } from 'react';
import { allParts, bookCardTable, bookRowName, shownIn, type BookCard, type BookCardPart } from '../modules/expedition/bookCard.ts';
import type { BookRow, BookTap } from '../modules/expedition/bookRows.ts';
import type { TableEntry } from '../modules/expedition/placeRules.ts';
import { linkParts, plainLinks } from '../modules/library/linkMarks.ts';
import type { RuleBlock } from '../modules/library/ruleText.ts';
import { BookRowsTable } from './BookRowsTable.tsx';
import { Icon } from './icons.tsx';
import { EyeToggle, Spark } from './parts.tsx';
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

/** An entry a box names, as its button says it. */
export interface NamedEntry {
  name: string;
  /** The entry as the pack has it: a person's `statBlockId` is read here. */
  data?: unknown;
}

export interface BookRowsProps<E extends NamedEntry> {
  card: BookCard<E>;
  /** A table named by id, from the packs. */
  tableEntry: (tableId: string) => TableEntry | null;
  /** Null until the eyes have been read, a failed first read too (#1962): their column stays empty. */
  eyes: BookRowEyes | null;
  onTap: (tap: BookTap<E>, button: Element) => void;
  /** A stat line's tap: the creature it names. */
  onCreature: (statBlockId: string, button: Element) => void;
  /** A named table's tap opens its rows (97-G34); without it, and for a table written in the text, there is none. */
  onTable?: (tableId: string, button: Element) => void;
  /** The players' look (`PlayersBookRows`): no box is shaded; the class each row adds, by its place (`BookCardPart.at`). */
  rowClass?: (at: number) => string;
  /** Whether a box names an item its reader knows is magic: the Spark before its title (SB4). The players' look alone. */
  spark?: (at: number) => boolean;
}

/** What a box's tap does, in its button's spoken name; `title` the box's own title. */
export function tapWords(tap: BookTap<NamedEntry>, title: string): string {
  switch (tap.kind) {
    case 'fight': {
      const names = tap.foes.flatMap((foe) => (foe.entry ? [foe.entry.name] : []));
      return `Open the encounter: ${names.length > 0 ? names.join(', ') : title}`;
    }
    case 'npc':
    case 'item':
      return `Open ${tap.entry?.name ?? title}`;
    case 'rule':
      return `Open the rule: ${tap.rule?.name ?? title}`;
    case 'hoard':
      return `Open the treasure: ${tap.name}`;
  }
}

export function BookRows<E extends NamedEntry>({ card, tableEntry, eyes, onTap, onCreature, onTable, rowClass, spark }: BookRowsProps<E>) {
  const box = rowClass ? ' book-rows__row--box' : ' book-rows__box';
  const own = (at: number) => rowClass?.(at) ?? '';
  const mark = (at: number) => spark?.(at) && MAGIC;
  const eyeOf = (row: BookRow<E>, tableRow: number | null = null, name = bookRowName(row)): ReactNode => {
    const { id } = row;
    if (id === null) return null;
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
  const tapOf = (row: BookRow<E>) => {
    const { tap } = row;
    return tap && <button type="button" className="book-rows__tap" aria-label={tapWords(tap, bookRowName(row))} onClick={(event) => onTap(tap, event.currentTarget)} />;
  };
  /** A row and its eye, side by side. */
  const line = (row: BookRow<E>, key: number, words: ReactNode, className = '') => (
    <div key={key} className={`book-rows__row${row.id === null ? '' : ' book-rows__row--eye'}${className}${own(key)}`}>
      <div className="book-rows__words">
        {tapOf(row)}
        {words}
      </div>
      {eyeOf(row)}
    </div>
  );
  const table = (row: BookRow<E>, key: number) => {
    const drawn = bookCardTable(row.block, tableEntry);
    if (!drawn) return null;
    const eye = row.id === null ? undefined : (at: number, name: string) => eyeOf(row, at, name);
    const { block } = row;
    const tap = onTable && block.kind === 'tableRef' ? (button: Element) => onTable(block.tableId, button) : undefined;
    return (
      <div key={key} className={rowClass ? `book-rows__row${own(key)}` : 'book-rows__box'}>
        <BookRowsTable table={drawn} eye={eye} onTap={tap} stop={!!rowClass} />
      </div>
    );
  };
  const part = ({ at, row, under }: BookCardPart<E>) => {
    const { block } = row;
    if (block.kind === 'table' || block.kind === 'tableRef') return table(row, at);
    if (block.kind === 'box') return line(row, at, <Box row={row} mark={mark(at)} tableEntry={tableEntry} onCreature={onCreature} />, row.aloud ? '' : `${box}${row.tap?.kind === 'fight' ? ' book-rows__box--danger' : ''}`);
    if (under.length === 0) return line(row, at, <Block block={block} aloud={row.aloud} mark={mark(at)} />);
    return (
      <div key={at} className="book-rows__group">
        {line(row, at, <Block block={block} aloud={row.aloud} mark={mark(at)} />)}
        {under.map((list) => line(list.row, list.at, <Block block={list.row.block} aloud={false} />, ' book-rows__row--under'))}
      </div>
    );
  };
  return (
    <div className={rowClass ? 'book-rows book-rows--players' : 'book-rows'}>
      {(rowClass ? allParts(card) : card.parts).map(part)}
      {!rowClass && card.sections.length > 0 && (
        <div className="book-rows__sections">
          {card.sections.map(({ heading, parts }) => (
            <Section key={heading.at} heading={heading.row} eye={eyeOf(heading.row)} shown={eyes && shownIn(parts, eyes.shownOf)} under={parts.length > 0 ? () => parts.map(part) : null} />
          ))}
        </div>
      )}
      {card.sources.map((source, i) => (
        <p key={i} className="book-rows__source">
          {plainLinks(source)}
        </p>
      ))}
    </div>
  );
}

/**
 * A heading and what it folds, shut at first. `under` draws what stands under it; null: nothing does, and the heading is
 * words alone. `shown`: how many of its rows players see; null while the eyes are unread.
 */
function Section({ heading, eye, shown, under }: { heading: BookRow<unknown>; eye: ReactNode; shown: number | null; under: (() => ReactNode) | null }) {
  const [open, setOpen] = useState(false);
  const underId = useId();
  if (heading.block.kind !== 'h') return null;
  const name = (
    <span className="book-rows__fold-name">
      <Words>{heading.block.text}</Words>
    </span>
  );
  return (
    <div className="book-rows__section">
      <div className={`book-rows__row${heading.id === null ? '' : ' book-rows__row--eye'} book-rows__head`}>
        <h3 className="book-rows__heading">
          {!under ? (
            <span className="book-rows__fold book-rows__fold--none">{name}</span>
          ) : (
            <button type="button" className="book-rows__fold book-rows__fold--tap" aria-expanded={open} aria-controls={underId} onClick={() => setOpen(!open)}>
              <Icon name={open ? 'chevron-down' : 'chevron'} />
              {name}
              {!open && !!shown && (
                <>
                  {' '}
                  <span className="book-rows__shown">{shown} shown</span>
                </>
              )}
            </button>
          )}
        </h3>
        {eye}
      </div>
      {under && (
        <div id={underId} className="book-rows__under" hidden={!open}>
          {open && under()}
        </div>
      )}
    </div>
  );
}

const nothing = () => undefined;

/**
 * The rows a player was shown (#1688; 97-P2): the same card with no eye, no shaded box and nothing to tap, a name bold
 * with no line under it, and no section folded: a shut one would hide what the GM just showed. `rowClass`: a class of the row's own, " reveal-glow" say, by its place in the card.
 */
export function PlayersBookRows({ card, rowClass, spark }: { card: BookCard<never>; rowClass: (at: number) => string; spark: (at: number) => boolean }) {
  return <BookRows card={card} tableEntry={() => null} eyes={null} onTap={nothing} onCreature={nothing} rowClass={rowClass} spark={spark} />;
}

/** Before a magic item's title: the Spark, and the word for a screen reader. */
const MAGIC = (
  <>
    <Spark />
    <span className="visually-hidden">Magic: </span>
  </>
);

/** Words of the pack: a name it marks is bold and underlined, never a tap (srp-1). */
function Words({ children }: { children: string }) {
  return (
    <>
      {linkParts(children).map((run, i) =>
        run.link ? (
          <strong key={i} className="book-rows__name">
            {run.text}
          </strong>
        ) : (
          <Fragment key={i}>{run.text}</Fragment>
        ),
      )}
    </>
  );
}

/** A term with its own mark, or a full stop, as the shared rule text ends one. */
const term = (words: string) => `${words}${/[.:!?]$/.test(plainLinks(words)) ? '' : '.'} `;

/** One block of plain words: a paragraph, a term and its words, a list, a heading. */
function Block({ block, aloud, title = null, mark }: { block: RuleBlock; aloud: boolean; title?: string | null; mark?: ReactNode }) {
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
        <p className="book-rows__p">
          {!title && (
            <span className="book-rows__mark" aria-hidden="true">
              ➽
            </span>
          )}
          {mark}
          {title && <strong>{term(title)}</strong>}
          <strong>
            <Words>{term(block.lead)}</Words>
          </strong>
          <Words>{block.text}</Words>
        </p>
      );
    case 'list': {
      const Items = block.numbered ? 'ol' : 'ul';
      return (
        <Items className="book-rows__list">
          {block.items.map((item, i) => (
            <li key={i}>
              <Words>{item}</Words>
            </li>
          ))}
        </Items>
      );
    }
    case 'p':
    case 'source':
    case 'statLine': {
      const words = (
        <p className="book-rows__p">
          {mark}
          {title && <strong>{term(title)}</strong>}
          <Words>{block.text}</Words>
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

/** The stat block a person uses, from their entry as the pack has it; null: none named. */
function ownStatBlock(data: unknown): string | null {
  const id = typeof data === 'object' && data !== null && 'statBlockId' in data ? data.statBlockId : null;
  return typeof id === 'string' ? id.trim() || null : null;
}

/**
 * A box's words. A Danger box, a rule's and a plain one lead their first words with the title; a person's, an item's and
 * a creature's set it as the entry's name, a dash and the first words in italics (97-H2). A person's own stat line in
 * their box is the box's words: a tap on it opens the person (#1673), as anywhere on the box.
 */
function Box<E extends NamedEntry>({ row, mark, tableEntry, onCreature }: { row: BookRow<E>; mark: ReactNode; tableEntry: (tableId: string) => TableEntry | null; onCreature: (statBlockId: string, button: Element) => void }) {
  if (row.block.kind !== 'box') return null;
  const { title, blocks } = row.block;
  const named = !row.aloud && row.tap?.kind !== 'fight' && (row.named || row.tap?.kind === 'npc' || row.tap?.kind === 'item' || blocks.some((b) => b.kind === 'statLine'));
  const [first] = blocks;
  // Only the same id as the line's makes it their own line; trimmed, as the line's is (`ruleText.ts`).
  const own = row.tap?.kind === 'npc' ? ownStatBlock(row.tap.entry?.data) : null;
  const leads = !!title && first !== undefined && (first.kind === 'p' || (first.kind === 'lead' && !named));
  const inner = blocks.map((block, i) => {
    if (block.kind === 'statLine') return <StatLine key={i} block={own !== null && block.statBlockId === own ? { ...block, statBlockId: null } : block} onCreature={onCreature} />;
    if (block.kind === 'table' || block.kind === 'tableRef') {
      const table = bookCardTable(block, tableEntry);
      return table && <BookRowsTable key={i} table={table} />;
    }
    if (i === 0 && leads) {
      if (named && block.kind === 'p')
        return (
          <p key={i} className="book-rows__p">
            {mark}
            <span className="book-rows__entry">{plainLinks(title)}</span>
            <span className="book-rows__descriptor">
              {' – '}
              <Words>{block.text}</Words>
            </span>
          </p>
        );
      return <Block key={i} block={block} aloud={false} title={title} mark={mark} />;
    }
    return <Block key={i} block={block} aloud={false} />;
  });
  const words = (
    <>
      {title && !leads && (
        <p className={named ? 'book-rows__p book-rows__entry' : 'book-rows__p book-rows__title'}>
          {mark}
          {plainLinks(title)}
        </p>
      )}
      {inner}
    </>
  );
  return row.aloud ? <blockquote className="book-rows__aloud">{words}</blockquote> : <div className="book-rows__inner">{words}</div>;
}

/** The book's stat line, as printed: a button that opens its creature, where the pack names one. */
function StatLine({ block, onCreature }: { block: Extract<RuleBlock, { kind: 'statLine' }>; onCreature: (statBlockId: string, button: Element) => void }) {
  const { statBlockId } = block;
  if (statBlockId === null) return <p className="book-rows__p book-rows__stat">{plainLinks(block.text)}</p>;
  return (
    <button type="button" className="book-rows__stat book-rows__stat--tap" onClick={(event) => onCreature(statBlockId, event.currentTarget)}>
      {plainLinks(block.text)}
    </button>
  );
}
