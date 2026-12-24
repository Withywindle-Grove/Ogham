// A table of a place's book text (06, Components, "Book rows"), as BookRows.tsx draws it among the rows and in a box.
import type { ReactNode } from 'react';
import type { BookCardTable } from '../modules/expedition/bookCard.ts';
import { DiceWords } from './dice.tsx';
import './BookRows.css';

/** A table: its name and die, then its rows, each with its eye where the GM may show it; `tap` opens its rows, or its trap. */
export function BookRowsTable({ table, eye, tap }: { table: BookCardTable; eye?: (at: number, name: string) => ReactNode; tap?: { label: string; open: (button: Element) => void } | undefined }) {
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
              <td key={i}>{cell}</td>
            ))}
            {eye && <td className="book-rows__table-eye">{eye(at, `${title}, ${cells.join(', ')}`)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
  return (
    <div className="book-rows__table-wrap">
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
