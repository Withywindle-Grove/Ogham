// The sign of a request in a place's book text, on the GM's card (#2417; raq-2, raq-3; approved by Francis, 28 Dec 2026): a
// call to adventure that the words link has the stabbed note after the last word of its paragraph or its point of a list,
// then a quiet "✓ Given" once it was told. The note opens what the link opens. The link says it to a screen reader
// (`LinkedWords`), so the note is hidden from it and is no stop of its own.
import { useContext, type ReactNode } from 'react';
import type { Giving } from '../modules/expedition/treasureHere.ts';
import { linksIn, type LinkMark } from '../modules/library/linkMarks.ts';
import { BookLinksContext, requestKey, type BookLinks } from './bookLinks.ts';
import { Given } from './GiveSign.tsx';
import { Icon } from './icons.tsx';

/** The notes of the requests that one paragraph links, each request once, in the order of its words; null for none. */
export function useRequestNotes(...words: readonly string[]): ReactNode {
  const links = useContext(BookLinksContext);
  if (!links?.telling) return null;
  const { telling } = links;
  const found = new Map<string, { link: LinkMark; tells: Exclude<Giving, 'none'> }>();
  for (const link of words.flatMap(linksIn)) {
    const tells = links.canOpen(link) ? telling(link) : null;
    if (tells && tells !== 'none') found.set(requestKey(link), { link, tells });
  }
  if (found.size === 0) return null;
  return [...found].map(([key, one]) => <Note key={key} {...one} links={links} />);
}

function Note({ link, tells, links }: { link: LinkMark; tells: Exclude<Giving, 'none'>; links: BookLinks }) {
  const open = (note: Element) => {
    const all = note.closest('p, li')?.querySelectorAll<HTMLElement>('[data-request]') ?? [];
    const at = [...all].find((one) => one.dataset.request === requestKey(link));
    // The focus comes back to the link, as after a tap on it.
    at?.focus({ preventScroll: true });
    links.onOpen(link, at ?? note, []);
  };
  return (
    <span aria-hidden="true">
      {' '}
      {/* Not read yet: the note's room is kept, so no word moves when it comes. */}
      {tells === 'unread' ? (
        <span className="book-rows__hand book-rows__hand--request book-rows__hand--unread">
          <Icon name="stabbed-note" size={24} />
        </span>
      ) : (
        <span className="book-rows__request" onClick={(event) => open(event.currentTarget)}>
          {tells === 'given' ? (
            <Given />
          ) : (
            <span className="book-rows__hand book-rows__hand--request">
              <Icon name="stabbed-note" size={24} />
            </span>
          )}
        </span>
      )}
    </span>
  );
}
