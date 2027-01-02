// The book icon of a pop-up about one thing (pts-32; SB8 and SB21 of scene-build; #1793): the rule reader at the packs'
// rule on it, with the party's figures for the GM. No icon where no pack has such a rule. The reader's own headings are
// searched for the word: the pack format has no mark that says which rule is on doors.
import { useEffect, useState } from 'react';
import type { Db } from '../core/supabase.ts';
import { adventuringChapter } from '../modules/library/gearRules.ts';
import { RuleBookButton } from '../ui/RuleBookButton.tsx';
import { loadCampaignSetting } from './campaignSetting.ts';
import type { PartyMemberShown } from './PartyFigures.tsx';
import { chapterFor, type ChapterSetting } from './RuleChapter.tsx';
import { CampaignRuleReader, readerKey } from './RuleReader.tsx';

/** The reader's page on `subject` ("door"): a heading that says it, or its plural, and nothing else; else the first with the
 *  word in it. */
export function ruleOn(subject: string, setting: ChapterSetting, gm = true): string | null {
  const pages = chapterFor(adventuringChapter, setting, gm).flatMap((pack) => pack.sections.map((section) => ({ key: readerKey(pack, section), title: section.title.trim() })));
  const found = pages.find(({ title }) => new RegExp(`^${subject}s?$`, 'i').test(title)) ?? pages.find(({ title }) => new RegExp(`\\b${subject}s?\\b`, 'i').test(title));
  return found?.key ?? null;
}

export function SubjectRules({ db, userId, campaignId, subject, label, party = [], gm = true }: { db: Db; userId: string; campaignId: string; subject: string; /** Its spoken name ("Doors rule"). */ label: string; party?: readonly PartyMemberShown[]; /** False: a player's, with no rule that a pack keeps for the GM. */ gm?: boolean }) {
  const [page, setPage] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let live = true;
    void loadCampaignSetting(db, userId, campaignId).then((setting) => live && setPage(setting && ruleOn(subject, setting, gm)));
    return () => {
      live = false;
    };
  }, [db, userId, campaignId, subject, gm]);
  if (page === null) return null;
  return (
    <>
      <RuleBookButton label={label} onOpen={() => setOpen(true)} />
      {open && <CampaignRuleReader db={db} userId={userId} campaignId={campaignId} gm={gm} party={party} openAt={page} onClose={() => setOpen(false)} />}
    </>
  );
}
