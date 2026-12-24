// An entry whose words may link to others (FX2-9, #750; mockup december/72, frame 72-B2): the shared `EntryPanel`, with
// each link this person's setting holds an entry for opening that entry over it, as a class's spread does (`SpreadEntry`).
// What a person's setting holds is the database's to say (hard rule 5): a link to an entry it never sent is its label.
import { useState, type ComponentProps } from 'react';
import type { Db } from '../core/supabase.ts';
import type { LinkMark } from '../modules/library/linkMarks.ts';
import { EntryPanel } from '../ui/creation.tsx';
import { BookDetailPopUp, type BookDetail } from './BookDetail.tsx';
import { useLinkDetails } from './LinkedNote.tsx';

export function LinkedEntry({
  db,
  campaignId,
  home = null,
  ...entry
}: {
  db: Db;
  campaignId: string | null;
  /** The pack the words are from: its own entries are found first. */
  home?: string | null;
} & Omit<ComponentProps<typeof EntryPanel>, 'links'>) {
  // Words with no link need nothing read for them.
  const linked = JSON.stringify(entry.lead ?? '').includes('[[');
  const details = useLinkDetails(db, linked ? campaignId : null);
  const [reading, setReading] = useState<BookDetail | null>(null);
  const open = (link: LinkMark) => details?.(link, home) ?? null;
  return (
    <>
      <EntryPanel {...entry} links={{ canOpen: (link) => open(link) !== null, onOpen: (link) => setReading(open(link)) }} />
      {reading && <BookDetailPopUp detail={reading} onClose={() => setReading(null)} />}
    </>
  );
}
