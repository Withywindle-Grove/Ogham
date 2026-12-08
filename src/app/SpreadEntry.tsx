// A class's or a kindred's entry as the book's spread, in pages, from the Player tab's Details (FX2-11a, #752;
// fx2-18 to fx2-22, fx2-26, fx2-27; mockup december/72, frames 72-B6, B6b and P3, approved 2026-12-07). The pop-up's
// head (the name, ✕), the pages (`SpreadPages`), the source line and "Got it" in the foot beside the page count. A
// link mark in the text opens its book entry, as an item's notes do (pp-10, `LinkedNote`): a link the reader's setting
// holds an entry for, of a kind the book entry pop-up draws; any other is its label (07 Links). An entry with no spread
// never comes here: it keeps today's pop-up (fx2-28, B2).
import { useState, type ReactNode } from 'react';
import type { Db } from '../core/supabase.ts';
import type { LinkMark } from '../modules/library/linkMarks.ts';
import type { ValueEntry } from '../modules/characters/listEntries.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { SpreadPages } from '../ui/SpreadPages.tsx';
import { BookDetailPopUp, type BookDetail } from './BookDetail.tsx';
import { useLinkDetails } from './LinkedNote.tsx';

export function SpreadEntry({
  db,
  campaignId,
  name,
  spread,
  level,
  headAction,
  onClose,
}: {
  db: Db;
  campaignId: string | null;
  name: string;
  spread: NonNullable<ValueEntry['spread']>;
  /** The character's level: its row is bold in a table whose first column is the level. */
  level?: number;
  /** A button beside ✕ (the Pin star, where the entry is pinnable). */
  headAction?: ReactNode;
  onClose: () => void;
}) {
  const links = useLinkDetails(db, campaignId);
  const [reading, setReading] = useState<BookDetail | null>(null);
  const open = (link: LinkMark) => links?.(link, spread.packId) ?? null;
  return (
    <>
      <Dialog label={name} onClose={onClose} {...(headAction ? { headAction } : {})}>
        <SpreadPages
          name={name}
          blocks={spread.blocks}
          source={spread.source}
          {...(level !== undefined ? { level } : {})}
          links={{ canOpen: (link) => open(link) !== null, onOpen: (link) => setReading(open(link)) }}
          foot={
            <button type="button" className="button-secondary" onClick={onClose}>
              Got it
            </button>
          }
        />
      </Dialog>
      {reading && <BookDetailPopUp detail={reading} onClose={() => setReading(null)} />}
    </>
  );
}
