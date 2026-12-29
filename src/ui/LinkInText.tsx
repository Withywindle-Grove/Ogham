// The Link in text (06 Components "Link in text"; pw-5, 2026-11-30; mockup december/55, frame 55-8 A, approved
// 2026-11-30). A name inside running text that opens what it names: the pack's link marks (`[[kind:id|label]]`, 07
// Links; linkMarks.ts) cut into plain runs and links. A link the caller can open is an inline control, its label
// underlined in the accent, read as a link named by its label; its tap area is 44 px tall (and at least 44 px wide)
// by an invisible box over the words, so the line keeps its height (the named exception to the 8 px gap, Component
// patterns 5). A link whose entry can't be found, or of a kind the app can't open, is its label in plain words.
// The book's bold, italic and underlined words print as the book has them (#2366, BookMarks.tsx).
// First use: the facts on the GM's place page (the place facts and the town watch's leads); then an item's notes on its
// sheet and its entry (pp-10, `LinkedNote` in src/app/LinkedNote.tsx); and a power's spell in a trait entry's Powers at
// creation's pick step (mg-12, `TraitListStep.tsx`).
import type { ReactNode } from 'react';
import { textRuns, type LinkMark } from '../modules/library/linkMarks.ts';
import { InStyle } from './BookMarks.tsx';
import './LinkInText.css';

export function LinkInText({ text, canOpen, onOpen }: { text: string; canOpen: (link: LinkMark) => boolean; onOpen: (link: LinkMark) => void }) {
  return (
    <>
      {textRuns(text).map(({ text: words, link, style }, i) => (
        <InStyle key={i} style={style}>
          {link && canOpen(link) ? (
            <TextLink onOpen={() => onOpen(link)}>
              <span className="link-in-text__words">{words}</span>
            </TextLink>
          ) : (
            words
          )}
        </InStyle>
      ))}
    </>
  );
}

/**
 * One link in text, its words given by the caller: what `LinkInText` draws for each link it can open, and the encounter
 * run's "Encounter" in its counter (es-3; page 78, 78-1), named "Encounter: read the encounter rules" (`label`) and
 * saying it opens a pop-up (`popup`).
 */
export function TextLink({ children, onOpen, label, popup = false, className, request }: { children: ReactNode; /** `at`: the link itself. */ onOpen: (at: Element) => void; label?: string; popup?: boolean; className?: string; /** The call to adventure it names, for its note to find it (`RequestNotes.tsx`). */ request?: string }) {
  // A span, not a button: a button is never truly inline (Chromium lays it out as an inline block), so its tap area
  // would push the lines apart. Focusable, and Enter opens it, as a link does.
  return (
    <span
      role="link"
      tabIndex={0}
      className={className ? `link-in-text ${className}` : 'link-in-text'}
      {...(label ? { 'aria-label': label } : {})}
      {...(request === undefined ? {} : { 'data-request': request })}
      {...(popup ? { 'aria-haspopup': 'dialog' as const } : {})}
      onClick={(event) => onOpen(event.currentTarget)}
      onKeyDown={(event) => {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        onOpen(event.currentTarget);
      }}
    >
      {children}
    </span>
  );
}
