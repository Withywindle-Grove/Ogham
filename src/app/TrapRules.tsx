// The book icon of a trap's pop-up (scene-build SB24; #1697): the rule reader at the pack's rule on traps, with the
// party's figures (SB8), the GM's. No icon where the pack has no such rule. The reader's own headings are searched for
// the word: the pack format has no mark that says which rule is on traps (docs/11, G-323).
import { useEffect, useState } from 'react';
import type { Db } from '../core/supabase.ts';
import { adventuringChapter } from '../modules/library/gearRules.ts';
import { RuleBookButton } from '../ui/RuleBookButton.tsx';
import { loadCampaignSetting } from './campaignSetting.ts';
import type { PartyMemberShown } from './PartyFigures.tsx';
import { chapterFor, type ChapterSetting } from './RuleChapter.tsx';
import { CampaignRuleReader, readerKey } from './RuleReader.tsx';

/** The reader's page on traps: a heading that says "Trap" or "Traps" and nothing else, else the first with the word in it. */
export function trapRuleOf(setting: ChapterSetting): string | null {
  const pages = chapterFor(adventuringChapter, setting, true).flatMap((pack) => pack.sections.map((section) => ({ key: readerKey(pack, section), title: section.title.trim() })));
  const found = pages.find(({ title }) => /^traps?$/i.test(title)) ?? pages.find(({ title }) => /\btraps?\b/i.test(title));
  return found?.key ?? null;
}

export function TrapRules({ db, userId, campaignId, party }: { db: Db; userId: string; campaignId: string; party: readonly PartyMemberShown[] }) {
  const [page, setPage] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let live = true;
    void loadCampaignSetting(db, userId, campaignId).then((setting) => live && setPage(setting && trapRuleOf(setting)));
    return () => {
      live = false;
    };
  }, [db, userId, campaignId]);
  if (page === null) return null;
  return (
    <>
      <RuleBookButton label="Trap rules" onOpen={() => setOpen(true)} />
      {open && <CampaignRuleReader db={db} userId={userId} campaignId={campaignId} gm party={party} openAt={page} onClose={() => setOpen(false)} />}
    </>
  );
}
