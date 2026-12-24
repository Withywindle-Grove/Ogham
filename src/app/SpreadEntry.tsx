// A class's or a kindred's entry as the book's spread, on one page that scrolls, from the Player tab's Details
// (FX2-11a, #752; fx2-18 to fx2-22, fx2-26, fx2-27; one page: Francis, 24 Dec 2026, #2118). The pop-up's head (the name,
// ✕) stays in view over the words (`SpreadReader`), which end with the source line; no "Got it", as the ✕ is always in
// sight. A link mark in the text opens its book entry, as an item's notes do (pp-10, `LinkedNote`): a link the reader's setting
// holds an entry for, of a kind the book entry pop-up draws; any other is its label (07 Links). An entry with no spread
// never comes here: it keeps today's pop-up (fx2-28, B2).
import { useState, type ReactNode } from 'react';
import type { Db } from '../core/supabase.ts';
import type { LinkMark } from '../modules/library/linkMarks.ts';
import type { ValueEntry } from '../modules/characters/listEntries.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { SpreadReader } from '../ui/SpreadReader.tsx';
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
        <SpreadReader
          name={name}
          blocks={spread.blocks}
          source={spread.source}
          {...(level !== undefined ? { level } : {})}
          links={{ canOpen: (link) => open(link) !== null, onOpen: (link) => setReading(open(link)) }}
        />
      </Dialog>
      {reading && <BookDetailPopUp detail={reading} onClose={() => setReading(null)} />}
    </>
  );
}
