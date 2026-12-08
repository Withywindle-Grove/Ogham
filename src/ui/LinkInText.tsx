// The Link in text (06 Components "Link in text"; pw-5, 2026-11-30; mockup december/55, frame 55-8 A, approved
// 2026-11-30). A name inside running text that opens what it names: the pack's link marks (`[[kind:id|label]]`, 07
// Links; linkMarks.ts) cut into plain runs and links. A link the caller can open is an inline control, its label
// underlined in the accent, read as a link named by its label; its tap area is 44 px tall (and at least 44 px wide)
// by an invisible box over the words, so the line keeps its height (the named exception to the 8 px gap, Component
// patterns 5). A link whose entry can't be found, or of a kind the app can't open, is its label in plain words.
// First use: the facts on the GM's place page (the place facts and the town watch's leads); then an item's notes on its
// sheet and its entry (pp-10, `LinkedNote` in src/app/LinkedNote.tsx); and a power's spell in a trait entry's Powers at
// creation's pick step (mg-12, `TraitListStep.tsx`).
import { Fragment } from 'react';
import { linkParts, type LinkMark } from '../modules/library/linkMarks.ts';
import './LinkInText.css';

export function LinkInText({ text, canOpen, onOpen }: { text: string; canOpen: (link: LinkMark) => boolean; onOpen: (link: LinkMark) => void }) {
  return (
    <>
      {linkParts(text).map((part, i) => {
        const link = part.link;
        if (!link || !canOpen(link)) return <Fragment key={i}>{part.text}</Fragment>;
        // A span, not a button: a button is never truly inline (Chromium lays it out as an inline block), so its tap
        // area would push the lines apart. Focusable, and Enter opens it, as a link does.
        return (
          <span
            key={i}
            role="link"
            tabIndex={0}
            className="link-in-text"
            onClick={() => onOpen(link)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return;
              event.preventDefault();
              onOpen(link);
            }}
          >
            {part.text}
          </span>
        );
      })}
    </>
  );
}
