// The book's own bold, italic and underlined words (#2365's marks, `textRuns`; #2366; Francis, 2026-12-28: a text keeps
// the source's formatting exactly), for every part that prints a pack's text: the place card (LinkedWords.tsx), a rule's
// text (RuleText.tsx) and words with links (LinkInText.tsx). The underline is a plain line in the ink, never a link's
// dotted line in the accent.
import type { ReactNode } from 'react';
import { textRuns } from '../modules/library/linkMarks.ts';
import './BookMarks.css';

/** One run of words in its style: '' for none, else the letters of `TextRun`. */
export function InStyle({ style, children }: { style: string; children: ReactNode }) {
  let drawn = children;
  if (style.includes('u')) drawn = <u className="book-mark-u">{drawn}</u>;
  if (style.includes('i')) drawn = <i>{drawn}</i>;
  if (style.includes('b')) drawn = <b className="book-mark-b">{drawn}</b>;
  return <>{drawn}</>;
}

/** Words with the book's styles and no link to tap: a link is its label. */
export function StyledWords({ children }: { children: string }) {
  return (
    <>
      {textRuns(children).map(({ text, style }, i) => (
        <InStyle key={i} style={style}>
          {text}
        </InStyle>
      ))}
    </>
  );
}
