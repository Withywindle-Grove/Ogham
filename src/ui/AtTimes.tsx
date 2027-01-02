// "Only at times" (#2597; docs/06, Components; drawings situation-attack-* and situation-score-*, approved 2026-12-30):
// the bonuses of one figure that hold in a situation only. They never join the figure's number: only the table knows.
import type { ReactNode } from 'react';
import { plainLinks } from '../modules/library/linkMarks.ts';
import './AtTimes.css';

export interface AtTimesRow {
  /** The situation as a sentence begins: "In bright light". */
  words: string;
  /** Quiet words under it: who gives it, and what it adds ("−1 to hit, from Bog folk"). */
  from: string;
  /** What to roll or count then, one line each: "+1 to hit", or a die's glyph with its roll. */
  then: readonly ReactNode[];
}

/** The rows under their quiet label. No row, nothing at all. */
export function OnlyAtTimes({ rows }: { rows: readonly AtTimesRow[] }) {
  if (rows.length === 0) return null;
  return (
    <section className="at-times" aria-label="Only at times">
      <p className="at-times__label">Only at times</p>
      {rows.map((row, i) => (
        <div key={`${i}:${row.words}`} className="at-times__row">
          <p className="at-times__words">
            {plainLinks(row.words)}
            <span className="at-times__from">{plainLinks(row.from)}</span>
          </p>
          <div className="at-times__then">
            {row.then.map((line, n) => (
              <p key={n}>{line}</p>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
