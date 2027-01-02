// The Book table (06 Components, Entry, book format: variant book table; ds-8, dec-10 S3), in a file of its own so that
// the book's blocks (`BookBlocks`) and creation's entry (`creation.tsx`, which hands it on) both draw it. Its look is
// `.book-table` in bookEntry.css.
import type { ReactNode } from 'react';
import { WithInfo } from './WithInfo.tsx';
import './creation.css';

/**
 * A table in the book's style (ds-8, dec-10 S3): a filled title bar with the table's name, a head row over a rule, the
 * rows banded. It reads as one table to a screen reader, named by its title.
 */
export function BookTable({
  title,
  titleInfo,
  head,
  rows,
  marked,
  markedSpoken,
  wordsColumn,
  titleStart = false,
  bar = true,
  tile = false,
  stack,
  className,
}: {
  title: string;
  /** The ⓘ after the title's words in the bar (std-21, #2456), in the bar's own color. */
  titleInfo?: ReactNode;
  /** Each column's head: its words, or its words with their ⓘ (`WithInfo`). */
  head: readonly ReactNode[];
  /** Each row's cells: words, or a part (a link, a toggle) in the stock table's. */
  rows: readonly (readonly ReactNode[])[];
  /**
   * Variant "title at the start": the title bar's words left-aligned, as frame M2h draws the Burden pop-up's tables
   * (tfb-4; Francis's fix of 2026-11-20). Off, the title stays centred as creation's tables draw it.
   */
  titleStart?: boolean;
  /** A row drawn in bold (the character's own band, B4); `markedSpoken` is said after its first cell, not shown. */
  marked?: number;
  markedSpoken?: string;
  /** A table's column of words (a level table's titles), or its columns, which alone wrap; every other column stays on
   * one line, and a table of figures alone (no words column) keeps every cell on one line (cs-40a, F8: a cell never
   * wraps its value); its box scrolls sideways when it cannot fit. */
  wordsColumn?: number | readonly number[];
  /** Off: no title bar drawn (the title still names the table for a screen reader): the stock table's folds (TW8). */
  bar?: boolean;
  /**
   * Variant "tile" (the standard look, std-15; #2515): the table stands on a raised white tile under its page's own
   * heading (`SectionHeading`), with no bar: thin lines, none under the last row, no shaded rows, the last column at the
   * right.
   */
  tile?: boolean;
  /**
   * Variant "stacked" (TW8k, ap-13): in a narrow box each row stacks, the first cell on its own line and the others on
   * the line under it, the heads the same way; each column's class (`stack[m]`) lets the caller place it on that line.
   */
  stack?: readonly string[];
  className?: string;
}) {
  const isWords = (m: number) => (typeof wordsColumn === 'number' ? m === wordsColumn : !!wordsColumn?.includes(m));
  const cellClass = (m: number) => [!isWords(m) ? 'book-table__figure' : '', stack?.[m] ?? ''].filter(Boolean).join(' ') || undefined;
  const tableClass = ['book-table', titleStart ? 'book-table--title-start' : '', stack ? 'book-table--stack' : '', className ?? ''].filter(Boolean).join(' ');
  return (
    // Its own box scrolls sideways when the table truly cannot fit (the largest text size), never the page.
    // The roles are written out: a table that stacks on a phone is laid out as a grid, and a browser may then stop
    // reading it as a table (#2477).
    <div className={['book-table__box', stack ? 'book-table__box--stack' : '', tile ? 'book-table__box--tile tile-surface' : ''].filter(Boolean).join(' ')} role="region" aria-label={title} tabIndex={0}>
      <table role="table" className={tableClass}>
        <caption role="caption" className={bar && !tile ? undefined : 'visually-hidden'}>
          <WithInfo info={titleInfo}>{title}</WithInfo>
        </caption>
        {/* A table a pack gives no heads has no head row. */}
        {head.some(Boolean) && (
          <thead role="rowgroup">
            <tr role="row">
              {head.map((cell, m) => (
                // Keyed by place: a head may be empty, and two may be (Add item's last two columns, 85-C1).
                <th key={m} role="columnheader" scope="col" className={cellClass(m)}>
                  {cell}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody role="rowgroup">
          {rows.map((row, n) => (
            <tr key={n} role="row" className={n === marked ? 'book-table__marked' : undefined}>
              {row.map((cell, m) => (
                <td key={m} role="cell" className={cellClass(m)}>
                  {cell}
                  {n === marked && m === 0 && markedSpoken && <span className="visually-hidden">{markedSpoken}</span>}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
