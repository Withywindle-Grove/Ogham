// Rule text in blocks (pf-18) in the book format's own faces (FX2-9, #750; fx2-10, cef-1; mockup december/72, frame
// 72-B2, approved 2026-12-07): what an entry's pop-up (`EntryPanel`) draws for an ability its pack writes in blocks. A
// heading is the book's sub-heading, a lead-in a labelled line, a table the Book table, a list the book's list, and a
// link the reader can open the Link in text. No look of its own: each part is the one the entry's other lines use. The
// blocks have no box round them, so the card spaces them as it spaces its own lines.
// A lead-in that ends as a sentence ("A lost book.") is a special case, and one with no stop ("When") a label: the open
// book draws the two apart (`book-line--case`; 104-G1).
import { Fragment } from 'react';
import { blocksOfRead, type TableOf } from '../modules/expedition/placeRules.ts';
import { plainLinks, type LinkMark } from '../modules/library/linkMarks.ts';
import type { RuleBlock, RuleTextBlocks } from '../modules/library/ruleText.ts';
import { StyledWords } from './BookMarks.tsx';
import { BookTable } from './BookTable.tsx';
import { LinkInText } from './LinkInText.tsx';
import './BookBlocks.css';
import './RuleText.css';

/** The links the caller can open, and what a tap does (the Link in text, pw-5). Without it every link is its label. */
export interface BookLinks {
  canOpen: (link: LinkMark) => boolean;
  onOpen: (link: LinkMark) => void;
}

/** Words with their link marks: a link the caller can open is a tap (the Link in text), else its label; the book's styles print either way (#2366). */
export function BookWords({ text, links }: { text: string; links: BookLinks | undefined }) {
  if (!links) return <StyledWords>{text}</StyledWords>;
  return <LinkInText text={text} canOpen={links.canOpen} onOpen={links.onOpen} />;
}

/** The longest cell that stays on one line: "3 or less", "9 to 11", "+4 to hit". A column with a longer one is words. */
const ONE_LINE = 16;

/** A table's columns of words, which wrap; its columns of figures and short ranges do not. */
const wordsColumns = (rows: readonly (readonly string[])[]): number[] => {
  const count = Math.max(0, ...rows.map((row) => row.length));
  return Array.from({ length: count }, (_, m) => m).filter((m) => rows.some((row) => plainLinks(row[m] ?? '').length > ONE_LINE));
};

type TableBlock = Extract<RuleBlock, { kind: 'table' }>;

function Table({ table, links, ownRow }: { table: TableBlock; links: BookLinks | undefined; ownRow: ((table: TableBlock) => number | null) | undefined }) {
  const { title, columns, rows } = table;
  const own = ownRow?.(table) ?? null;
  return (
    <BookTable
      title={plainLinks(title) || 'Table'}
      bar={title !== ''}
      titleStart
      head={columns.map(plainLinks)}
      rows={rows.map((row) => row.map((cell, m) => <BookWords key={m} text={cell} links={links} />))}
      wordsColumn={wordsColumns(rows)}
      {...(own !== null ? { marked: own, markedSpoken: ', your level' } : {})}
    />
  );
}

/**
 * A text's blocks, in the pack's order, every one drawn (mc-34). `tableOf`: the tables the reader's setting holds.
 * `ownRow`: the row of a table that is the character's own level's, drawn bold (`ownLevelRow`); null for none.
 */
export function BookBlocks({ text, tableOf, links, ownRow }: { text: RuleTextBlocks; tableOf?: TableOf; links?: BookLinks; ownRow?: (table: TableBlock) => number | null }) {
  const drawn = (block: RuleBlock) => {
    switch (block.kind) {
      case 'h':
        return <h3 className="book-subhead">{plainLinks(block.text)}</h3>;
      case 'lead':
        return (
          <p className={/[.!?]$/.test(plainLinks(block.lead).trim()) ? 'book-line book-line--case' : 'book-line'}>
            <span className="book-label">
              <BookWords text={block.lead} links={links} />
            </span>{' '}
            <BookWords text={block.text} links={links} />
          </p>
        );
      case 'p':
      case 'statLine':
        return (
          <p className="book-paragraph">
            <BookWords text={block.text} links={links} />
          </p>
        );
      case 'list': {
        const Items = block.numbered ? 'ol' : 'ul';
        return (
          <Items className="book-list">
            {block.items.map((item, i) => (
              <li key={i}>
                <BookWords text={item} links={links} />
              </li>
            ))}
          </Items>
        );
      }
      case 'table':
        return <Table table={block} links={links} ownRow={ownRow} />;
      case 'tableRef': {
        // A table the setting holds, drawn where the text names it (pp-9); one it lacks draws nothing.
        const [found] = blocksOfRead({ blocks: [block] }, tableOf);
        return found?.kind === 'table' ? <Table table={{ ...found, die: null }} links={undefined} ownRow={ownRow} /> : null;
      }
      case 'box':
        // A box left with nothing to draw and no title draws nothing, as the shared reader has it.
        if (blocksOfRead({ blocks: [block] }, tableOf).length === 0) return null;
        return (
          <div className="rule-text__box book-box">
            {block.title && <p className="rule-text__box-title">{plainLinks(block.title)}</p>}
            {block.blocks.map((inner, i) => (
              <Fragment key={i}>{drawn(inner)}</Fragment>
            ))}
          </div>
        );
      case 'source':
        return <p className="rule-text__source">{plainLinks(block.text)}</p>;
    }
  };
  return (
    <>
      {text.blocks.map((block, i) => (
        <Fragment key={i}>{drawn(block)}</Fragment>
      ))}
    </>
  );
}
