// The one reader of a whole entry in an open book (#1839; docs/specs/player-tab.md, PLT7; page 99, 99-P12 to P14, Q7):
// its headings, labels, lists and tables as the book sets them out, then its book and page. Details reads each thing
// with it, and Reference its sections (#1840). A link opens its entry over the book, where this person's setting holds
// one (`useLinkDetails`, hard rule 5); any other is its label.
import { useMemo } from 'react';
import type { LinkMark } from '../../modules/library/linkMarks.ts';
import type { RuleBlock } from '../../modules/library/ruleText.ts';
import type { CampaignSetting } from '../../modules/library/settingInPlay.ts';
import { tablesOf } from '../../modules/expedition/placeRules.ts';
import { BookBlocks } from '../../ui/BookBlocks.tsx';
import { ownLevelRow } from '../../ui/SpreadReader.tsx';
import type { BookDetail } from '../BookDetail.tsx';
import type { LinkDetails } from '../placeLinesAtHand.ts';

export function BookEntry({
  blocks,
  source,
  packId,
  setting,
  level,
  links,
  onOpenLink,
}: {
  blocks: readonly RuleBlock[];
  /** Its book and page; '' for none. */
  source: string;
  /** The pack the words are from: its own tables and entries are found first. */
  packId: string | null;
  setting: Pick<CampaignSetting, 'all'> | null;
  /** The character's level: its row is bold in a table whose first column is the level. */
  level?: number;
  links: LinkDetails | null;
  /** Opens a link's entry. The caller draws it beside the book, never in it: a pop-up in a sheet takes the sheet's form. */
  onOpenLink: (entry: BookDetail) => void;
}) {
  const tableOf = useMemo(() => tablesOf(setting?.all ?? [], packId), [setting, packId]);
  const entryOf = (link: LinkMark) => links?.(link, packId) ?? null;
  return (
    <>
      <BookBlocks
        text={{ blocks: [...blocks] }}
        tableOf={tableOf}
        ownRow={(table) => ownLevelRow(table, level)}
        links={{
          canOpen: (link) => entryOf(link) !== null,
          onOpen: (link) => {
            const entry = entryOf(link);
            if (entry) onOpenLink(entry);
          },
        }}
      />
      {source && <p className="book-source">{source}</p>}
    </>
  );
}
