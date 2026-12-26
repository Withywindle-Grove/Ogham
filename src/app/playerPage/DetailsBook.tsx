// The new Player tab's Details (#1839; docs/specs/player-tab.md, PLT7; ptb-3, ptb-14; page 99, 99-P12 to P14, Q7, the
// tablet approved by Francis 2026-12-22): an open book. The categories alone at the left, each led by its Pin star, only
// those this character has; at the right the whole entry. Below a thin line, the player's own words; below another, on
// the GM's own sheet alone, the fields kept hidden. What each page says is `detailPages`'.
import { useState, type ReactNode } from 'react';
import type { Db } from '../../core/supabase.ts';
import type { DetailPage, DetailPages } from '../../modules/characters/detailPages.ts';
import type { CampaignSetting } from '../../modules/library/settingInPlay.ts';
import { OpenBook, type OpenBookGroup } from '../../ui/OpenBook.tsx';
import { BookDetailPopUp, type BookDetail } from '../BookDetail.tsx';
import { useLinkDetails } from '../LinkedNote.tsx';
import { useCreationSplit } from '../useWide.ts';
import { BookEntry } from './BookEntry.tsx';
import './DetailsBook.css';

/** The pages whose level table is the character's own ladder: a patron's counts spell levels. */
const LADDERS: readonly string[] = ['race', 'class'];

export function DetailsBook({
  db,
  campaignId,
  setting,
  pages,
  level,
  at,
  star,
  onClose,
}: {
  db: Db;
  campaignId: string;
  setting: CampaignSetting | null;
  pages: DetailPages<ReactNode>;
  level: number;
  /** The page to open at, by its pin's key; null: the first (a phone: the list). */
  at: string | null;
  /** A detail's Pin star; null while there is none to draw. */
  star: (key: string, name: string) => ReactNode;
  onClose: () => void;
}) {
  const links = useLinkDetails(db, campaignId);
  const [reading, setReading] = useState<BookDetail | null>(null);
  const idOf = (page: DetailPage<ReactNode>) => (page.hidden ? `hidden:${page.key}` : page.key);
  const byId = new Map([...pages.who, ...pages.own, ...pages.hidden].map((page) => [idOf(page), page]));
  const groupOf = (id: keyof DetailPages): OpenBookGroup[] =>
    pages[id].length === 0
      ? []
      : [{ id, name: null, sections: pages[id].map((page) => ({ id: idOf(page), title: page.label, heading: page.heading, ...(page.hidden ? {} : { lead: star(page.key, page.label) }) })) }];
  return (
    <>
      <OpenBook label="Details" groups={[...groupOf('who'), ...groupOf('own'), ...groupOf('hidden')]} at={at} twoPages={useCreationSplit()} backTo="Details" onClose={onClose}>
        {(id) => {
          const page = byId.get(id);
          if (!page) return null;
          if (page.own !== undefined) return <div className="book-paragraph details-book__own">{page.own}</div>;
          return (
            <>
              {page.byname && <p className="book-paragraph details-book__byname">{page.byname}</p>}
              <BookEntry
                blocks={page.blocks}
                source={page.source}
                packId={page.packId}
                setting={setting}
                {...(LADDERS.includes(page.key) ? { level } : {})}
                links={links}
                onOpenLink={setReading}
              />
            </>
          );
        }}
      </OpenBook>
      {reading && <BookDetailPopUp detail={reading} onClose={() => setReading(null)} />}
    </>
  );
}
