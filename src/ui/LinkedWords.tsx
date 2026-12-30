// Words of a place's book text with the names the pack links (#2355; Francis, 2026-12-28): on the GM's card a link that
// the packs can open is the app's Link in text, over the row's own tap; any other is its words. Drawn by BookRows.tsx
// and BookRowsTable.tsx.
import { Fragment, useContext, type ReactNode } from 'react';
import { linkParts } from '../modules/library/linkMarks.ts';
import { BookLinksContext } from './bookLinks.ts';
import { TextLink } from './LinkInText.tsx';

/** Draws the name that begins a row as its trap's tap. */
export type NameTap = (name: ReactNode) => ReactNode;

/** A name up to this long fits a line of the narrowest card, so it moves whole to the next one (cef-5); a longer one breaks. */
const WHOLE_NAME = 24;

/** `nameTap` draws the name they begin with; `marked`: where no link opens at all, a name is still told from the words round it. */
export function LinkedWords({ children, nameTap, marked = false }: { children: string; nameTap?: NameTap | undefined; marked?: boolean }) {
  const links = useContext(BookLinksContext);
  return (
    <>
      {linkParts(children).map(({ text, link }, i) => {
        if (!link) return <Fragment key={i}>{text}</Fragment>;
        const name = <strong className="book-rows__name">{text}</strong>;
        if (i === 0 && nameTap) return <Fragment key={i}>{nameTap(name)}</Fragment>;
        if (!links) return <Fragment key={i}>{marked ? name : text}</Fragment>;
        if (!links.canOpen(link)) return <Fragment key={i}>{text}</Fragment>;
        return (
          <TextLink key={i} {...(text.length > WHOLE_NAME ? { className: 'book-rows__long-link' } : {})} onOpen={(at) => links.onOpen(link, at, [])}>
            {text}
          </TextLink>
        );
      })}
    </>
  );
}
