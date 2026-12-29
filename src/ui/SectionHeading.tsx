// The section heading (docs/06, The standard look; std-4, std-13, prt-4; page 105, frame 105-5, approved 2026-12-27):
// one look on every page, with its own space above and below.
import type { ReactNode } from 'react';
import './SectionHeading.css';

/** `level` is its place in the page's outline: one under the heading that holds it, so no level is skipped. */
export function SectionHeading({ level, id, children }: { level: 2 | 3 | 4; id?: string; children: ReactNode }) {
  const Heading = `h${level}` as const;
  return (
    <Heading className="section-heading" id={id}>
      {children}
    </Heading>
  );
}
