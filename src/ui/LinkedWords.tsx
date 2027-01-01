// Words of a place's book text with the names the pack links (#2355; Francis, 2026-12-28): on the GM's card a link that
// the packs can open is the app's Link in text, over the row's own tap; any other is its words. Drawn by BookRows.tsx
// and BookRowsTable.tsx. A thing that can be given here has the open hand after its name, then "✓ Given" (#2385); a
// request says it is told, or can be, in its spoken name (#2417). The book's bold, italic and underlined words print as the book has them (#2366).
import { useContext, type ReactNode } from 'react';
import { textRuns, type TextRun } from '../modules/library/linkMarks.ts';
import { InStyle } from './BookMarks.tsx';
import { BookLinksContext, requestKey } from './bookLinks.ts';
import { NamedWithSign } from './GiveSign.tsx';
import { TextLink } from './LinkInText.tsx';

/** Draws the name that begins a row as its trap's tap. */
export type NameTap = (name: ReactNode) => ReactNode;

/** A name up to this long fits a line of the narrowest card, so it moves whole to the next one (cef-5); a longer one breaks. */
const WHOLE_NAME = 24;
/** The most letters that stay on one line with the sign after them. */
const WHOLE_WORD = 16;

/** Where a text's last word begins, or the end of a very long one, which breaks before it. */
const lastWordAt = (text: string): number => Math.max(text.search(/\S+\s*$/), text.trimEnd().length - WHOLE_WORD, 0);

/**
 * `nameTap` draws the name they begin with; `marked`: where no link opens at all, a name is bold, in words
 * that the pack gives no styles of the book's own. `end`: what stands after the last word, never on a line without it.
 */
export function LinkedWords({ children, nameTap, marked = false, end }: { children: string; nameTap?: NameTap | undefined; marked?: boolean; end?: ReactNode }) {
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
    const tells = links.telling?.(link) ?? null;
    const said = gives === 'given' || tells === 'given' ? 'given' : tells === 'toGive' ? 'tell the players' : null;
    return (
      <TextLink {...(said && { label: `${text}, ${said}` })} {...(tells && { request: requestKey(link) })} {...(text.length > WHOLE_NAME ? { className: 'book-rows__long-link' } : {})} onOpen={(at) => links.onOpen(link, at, [])}>
        {gives === 'none' ? text : <NamedWithSign giving={gives}>{text}</NamedWithSign>}
      </TextLink>
    );
  };
  const styled = (run: TextRun, i: number) => (
    <InStyle key={i} style={run.style}>
      {drawn(run, i === 0)}
    </InStyle>
  );
  if (!end) return <>{runs.map(styled)}</>;
  const last = runs.reduce((at, { text }, i) => (text.trim() ? i : at), -1);
  const run = runs[last];
  if (!run) return end;
  // A link that is a tap stays whole, or breaks by itself; plain words part before the last one.
  const { text, link } = run;
  const cut = link && ((last === 0 && nameTap) || links?.canOpen(link)) ? 0 : lastWordAt(text);
  return (
    <>
      {runs.slice(0, last).map(styled)}
      {cut > 0 && <InStyle style={run.style}>{text.slice(0, cut)}</InStyle>}
      <span className="book-rows__signed">
        {styled(cut > 0 ? { ...run, link: null, text: text.slice(cut).trimEnd() } : { ...run, text: text.trimEnd() }, last)}
        {end}
      </span>
    </>
  );
}
