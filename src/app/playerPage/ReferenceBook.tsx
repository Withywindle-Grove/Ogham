// The new Player tab's Reference (#1840; docs/specs/player-tab.md, PLT7; ptb-13, ptb-14; page 99, 99-P15 to P17, U2, Q8,
// Q9, the tablet approved by Francis 2026-12-22): an open book of the rules on characters. Its chapters at the left, one
// open at a time, a supplement's sections below a thin line under its name; one whole section at the right with its book
// and page. What stands where is `characterReference`'s; a class or a race reads as it does in Details.
import { useState, type ReactNode } from 'react';
import type { Db } from '../../core/supabase.ts';
import type { WholeEntry } from '../../modules/characters/detailPages.ts';
import type { ListedEntry } from '../../modules/characters/listEntries.ts';
import { pinKeyFits, referencePinKey } from '../../modules/characters/playState.ts';
import { characterReference, type ReferenceChapter, type ReferenceSection } from '../../modules/library/characterReference.ts';
import { ownEntriesOf, type CampaignSetting } from '../../modules/library/settingInPlay.ts';
import { packAndPage } from '../../modules/library/sourceTitles.ts';
import { OpenBook, type OpenBookGroup } from '../../ui/OpenBook.tsx';
import { BookDetailPopUp, type BookDetail } from '../BookDetail.tsx';
import { useLinkDetails } from '../LinkedNote.tsx';
import { sourcesOf } from '../RuleChapter.tsx';
import { sectionWords } from '../sectionWords.ts';
import { useCreationSplit } from '../useWide.ts';
import { BookEntry } from './BookEntry.tsx';

/** The chapters of a campaign's Reference; none where its packs mark no rule. */
export const referenceOf = (setting: CampaignSetting): ReferenceChapter[] => characterReference(sourcesOf(setting), (packId) => ownEntriesOf(setting, packId));

/** What a section is known by, in the book and as a pin. */
export const sectionPin = (section: ReferenceSection) => referencePinKey(section.packId, section.key);

export function ReferenceBook({
  db,
  campaignId,
  setting,
  chapters,
  whole,
  level,
  at,
  star,
  onClose,
}: {
  db: Db;
  campaignId: string;
  setting: CampaignSetting;
  /** At least one (`referenceOf`). */
  chapters: readonly ReferenceChapter[];
  /** A class's or a race's whole entry (`SheetParts`). */
  whole: (kind: 'class' | 'race', entry: ListedEntry) => WholeEntry;
  level: number;
  /** The section to open at, by its pin's key; null: the first (a phone: the list). */
  at: string | null;
  star: (key: string, name: string) => ReactNode;
  onClose: () => void;
}) {
  const links = useLinkDetails(db, campaignId);
  const [reading, setReading] = useState<BookDetail | null>(null);
  const sections = new Map(chapters.flatMap((c) => c.packs.flatMap((p) => p.sections)).map((s) => [sectionPin(s), s]));
  const groups = chapters.flatMap(({ name, packs }, n): OpenBookGroup[] =>
    packs.map((pack) => ({
      id: `${n}:${pack.packId}`,
      chapter: { id: `${n}:${name}`, name },
      name: pack.name,
      sections: pack.sections.map((s) => {
        const key = sectionPin(s);
        return { id: key, title: s.title, quiet: s.off, ...(pinKeyFits(key) ? { lead: star(key, s.title) } : {}) };
      }),
    })),
  );
  const pageOf = ({ packId, of }: ReferenceSection): WholeEntry => {
    if ('kind' in of) return whole(of.kind, of.entry);
    const pack = setting.packs.find((p) => p.packId === packId);
    const { blocks, source } = sectionWords(of.rule);
    return { blocks, source: packAndPage(pack?.shortName ?? pack?.name ?? '', source, pack?.sourceTitles), packId, ownClass: false };
  };
  return (
    <>
      <OpenBook label="Reference" groups={groups} at={at} twoPages={useCreationSplit()} backTo="Reference" onClose={onClose}>
        {(id) => {
          const section = sections.get(id);
          if (!section) return null;
          const { blocks, source, packId, ownClass } = pageOf(section);
          return (
            <>
              {section.off && <p className="book-source">Off in this campaign</p>}
              <BookEntry blocks={blocks} source={source} packId={packId} setting={setting} {...(ownClass ? { level } : {})} links={links} onOpenLink={setReading} />
            </>
          );
        }}
      </OpenBook>
      {reading && <BookDetailPopUp detail={reading} onClose={() => setReading(null)} />}
    </>
  );
}
