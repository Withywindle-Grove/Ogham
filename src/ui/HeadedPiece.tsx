// One headed piece of the book's words (page 97, 97-G68; #1742, shared by #1688): its heading the shared one (SectionHeading), what stands at
// the heading's right end (Region's eye), then the words. A piece the book gives no heading is its words. The host sets
// the words' size (`--rule-text-size`). `level`: the heading's place in the page's outline.
import type { ReactNode } from 'react';
import { SectionHeading } from './SectionHeading.tsx';
import './HeadedPiece.css';

export function HeadedPiece({ heading, end = null, className, level = 4, children }: { heading: string; end?: ReactNode; className?: string; level?: 3 | 4; children: ReactNode }) {
  return (
    <div className={className ? `headed-piece ${className}` : 'headed-piece'}>
      {(heading || end) && (
        <div className="headed-piece__head">
          {heading && <SectionHeading level={level}>{heading}</SectionHeading>}
          {end}
        </div>
      )}
      {children}
    </div>
  );
}
