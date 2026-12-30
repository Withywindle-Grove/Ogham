// A table of a place's book text (06, Components, "Book rows"), as BookRows.tsx draws it among the rows and in a box.
import type { ReactNode } from 'react';
import type { BookCardTable } from '../modules/expedition/bookCard.ts';
import { plainLinks } from '../modules/library/linkMarks.ts';
import { DiceWords } from './dice.tsx';
import { LinkedWords } from './LinkedWords.tsx';
import './BookRows.css';

/**
 * A table: its name and die, then its rows, each with its eye where the GM may show it; `tap` opens its rows, or its trap.
 * `stop`: a keyboard reaches the table to scroll it, for one that holds no button (the players' look).
 */
export function BookRowsTable({ table, eye, tap, stop = false }: { table: BookCardTable; eye?: (at: number, name: string) => ReactNode; tap?: { label: string; open: (button: Element) => void } | undefined; stop?: boolean }) {
  const { title, die, columns, rows, byRoll } = table;
  const heads = columns.slice(byRoll ? 1 : 0).some((c) => c.trim() !== '');
  const drawn = (
    <table className={byRoll ? 'book-rows__table book-rows__table--by-roll' : 'book-rows__table'}>
      {(title || die) && (
        <caption>
          {title && <span className="book-rows__entry">{title}</span>}
          {die && (
            <span className="book-rows__die">
              <DiceWords>{die}</DiceWords>
            </span>
          )}
        </caption>
      )}
      {heads && (
        <thead>
          <tr>
            {columns.map((c, i) => (
              <th key={i} scope="col">
                {c}
              </th>
            ))}
            {eye && (
              <th scope="col">
                <span className="visually-hidden">Shown to players</span>
              </th>
            )}
          </tr>
        </thead>
      )}
      <tbody>
        {rows.map(({ at, cells }) => (
          <tr key={at}>
            {cells.map((cell, i) => (
              <td key={i}>
                <LinkedWords>{cell}</LinkedWords>
              </td>
            ))}
            {eye && <td className="book-rows__table-eye">{eye(at, `${title}, ${cells.map(plainLinks).join(', ')}`)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
  return (
    <div className="book-rows__table-wrap" {...(stop ? { role: 'region', 'aria-label': title || 'Table', tabIndex: 0 } : {})}>
      {tap ? (
        <div className="book-rows__table-tap">
          <button type="button" className="book-rows__tap" aria-label={tap.label} onClick={(event) => tap.open(event.currentTarget)} />
          {drawn}
        </div>
      ) : (
        drawn
      )}
    </div>
  );
}
