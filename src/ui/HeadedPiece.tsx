// One headed piece of the book's words (page 97, 97-G68; #1742, shared by #1688): its heading in the accent, what stands at
// the heading's right end (Region's eye), then the words. A piece the book gives no heading is its words. The host sets
// the words' size (`--rule-text-size`).
import type { ReactNode } from 'react';
import './HeadedPiece.css';

export function HeadedPiece({ heading, end = null, className, children }: { heading: string; end?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <div className={className ? `headed-piece ${className}` : 'headed-piece'}>
      {(heading || end) && (
        <div className="headed-piece__head">
          {heading && <h4 className="headed-piece__heading">{heading}</h4>}
          {end}
        </div>
      )}
      {children}
    </div>
  );
}
