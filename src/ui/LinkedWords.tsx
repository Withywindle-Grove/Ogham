// Words of a place's book text with the names the pack links (#2355; Francis, 2026-12-28): on the GM's card a link that
// the packs can open is the app's Link in text, over the row's own tap; any other is its words. Drawn by BookRows.tsx
// and BookRowsTable.tsx. A thing that can be given here has the open hand after its name, then "✓ Given" (#2385). The book's bold, italic and underlined words print as the book has them (#2366).
import { useContext, type ReactNode } from 'react';
import { textRuns, type TextRun } from '../modules/library/linkMarks.ts';
import { InStyle } from './BookMarks.tsx';
import { BookLinksContext } from './bookLinks.ts';
import { NamedWithSign } from './GiveSign.tsx';
import { TextLink } from './LinkInText.tsx';

/** Draws the name that begins a row as its trap's tap. */
export type NameTap = (name: ReactNode) => ReactNode;

/** A name up to this long fits a line of the narrowest card, so it moves whole to the next one (cef-5); a longer one breaks. */
const WHOLE_NAME = 24;

/**
 * `nameTap` draws the name they begin with; `marked`: where no link opens at all, a name is bold, in words
 * that the pack gives no styles of the book's own.
 */
export function LinkedWords({ children, nameTap, marked = false }: { children: string; nameTap?: NameTap | undefined; marked?: boolean }) {
  const links = useContext(BookLinksContext);
  const runs = textRuns(children);
  const bold = marked && !runs.some(({ style }) => style);
  const drawn = ({ text, link }: TextRun, first: boolean): ReactNode => {
    if (!link) return text;
    const name = <strong className="book-rows__name">{text}</strong>;
    if (first && nameTap) return nameTap(name);
    if (!links) return bold ? name : text;
    if (!links.canOpen(link)) return text;
    const gives = links.giving?.(link) ?? 'none';
    return (
      <TextLink {...(gives === 'given' && { label: `${text}, given` })} {...(text.length > WHOLE_NAME ? { className: 'book-rows__long-link' } : {})} onOpen={(at) => links.onOpen(link, at, [])}>
        {gives === 'none' ? text : <NamedWithSign giving={gives}>{text}</NamedWithSign>}
      </TextLink>
    );
  };
  return (
    <>
      {runs.map((run, i) => (
        <InStyle key={i} style={run.style}>
          {drawn(run, i === 0)}
        </InStyle>
      ))}
    </>
  );
}
