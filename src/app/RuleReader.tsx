// The rule reader (scene-build SB17, "Adventure"; pts-5; page 97, frames 97-P12 and 97-G69, approved 2026-12-22; #1742):
// the parts the packs mark `rulesFor: "adventuring"` (`adventuringChapter`), the source's words and layout whole. The
// GM's Adventure tile opens it; the players' tile opens the same one (#1691).
//   - Tablet and PC: the headings at the left, a rule line, the open one's page at the right, its own heading on the ✕'s
//     line. No title says "Adventure" again (Francis, 2026-12-22); that is the pop-up's spoken name.
//   - Phone: the sheet from the foot, one step at a time: the headings, then the page with Back.
//   - With several packs the setting's headings come first; the line under a page says whose it is.
//   - A section the pack keeps for the GM never reaches a player; the GM reads it with "Only you" (hard rule 5).
//   - A rule with actions has the party's figures over its words, for the GM alone (97-G69; PartyFigures.tsx, #1744).
//   - For a player it has their own character's chances there, and nobody else's (97-P35; OwnChances.tsx, #1691).
//   - With no part marked it says so; so it does while the rules load, and when they cannot be loaded.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Db } from '../core/supabase.ts';
import { adventuringChapter, type ChapterSection } from '../modules/library/gearRules.ts';
import { BookFacesScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { GmMark } from '../ui/GmLine.tsx';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { loadCampaignSetting, useRulesEpoch } from './campaignSetting.ts';
import type { OwnCharacter } from './ownChances.ts';
import { OwnChances } from './OwnChances.tsx';
import { PartyFigures, usePartyRead, type PartyMemberShown } from './PartyFigures.tsx';
import { chapterFor, RuleEntries, sourceWords, type ChapterSetting } from './RuleChapter.tsx';
import { CREATION_SPLIT, useMedia } from './useWide.ts';
import './RuleReader.css';

/** Where the sheet comes up from the foot (Dialog's SHEET_PHONE): one step at a time. */
const ONE_STEP = `not all and ${CREATION_SPLIT}`;

/**
 * The reader on a campaign's own setting rules, which the page has read already, so it opens at once. `party`: whose
 * figures stand over a rule; read and drawn for the GM alone (pts-4). `own`: a player's character, whose chances stand there.
 */
export function CampaignRuleReader({ db, userId, campaignId, gm, party, own, openAt, onClose }: { db: Db; userId: string; campaignId: string; gm: boolean; party?: readonly PartyMemberShown[]; own?: OwnCharacter | null; openAt?: string; onClose: () => void }) {
  const [setting, setSetting] = useState<CampaignSetting | null>();
  const epoch = useRulesEpoch(campaignId);
  useEffect(() => {
    let current = true;
    void loadCampaignSetting(db, userId, campaignId).then((found) => current && setSetting(found));
    return () => {
      current = false;
    };
  }, [db, userId, campaignId, epoch]);
  const read = usePartyRead(db, campaignId, setting, gm ? party : undefined);
  const figures = ({ actions }: ChapterSection, stacked: boolean) => {
    if (!setting || !actions) return null;
    if (read) return <PartyFigures db={db} campaignId={campaignId} party={read} actions={actions} rulesSets={setting.rulesSets} stacked={stacked} />;
    return !gm && own ? <OwnChances db={db} campaignId={campaignId} own={own} actions={actions} rulesSets={setting.rulesSets} /> : null;
  };
  return <RuleReader setting={setting} gm={gm} figures={figures} {...(openAt === undefined ? {} : { openAt })} onClose={onClose} />;
}

/** A page's key: its pack and its section. */
export const readerKey = (pack: { packId: string }, section: { key: string }) => `${pack.packId}:${section.key}`;

/**
 * `setting` is undefined while it loads, null when it could not be loaded. `figures` stand over a rule's words. `openAt`:
 * the page it opens at (`readerKey`), for a tap that names one rule. `read` and `label`: which chapter, and its spoken
 * name; the Player tab's Reference tile gives the rules on characters (#1837, until #1840's own book).
 */
export function RuleReader({ setting, gm, figures, openAt, read = adventuringChapter, label = 'Adventure', onClose }: { setting: ChapterSetting | null | undefined; gm: boolean; figures?: (section: ChapterSection, stacked: boolean) => ReactNode; openAt?: string; read?: typeof adventuringChapter; label?: string; onClose: () => void }) {
  const all = useMemo(
    () => (setting ? chapterFor(read, setting, gm) : []).flatMap((pack) => pack.sections.map((section) => ({ pack, section, key: readerKey(pack, section) }))),
    [setting, gm, read],
  );
  const oneStep = useMedia(ONE_STEP);
  const [at, setAt] = useState<string | null>(openAt ?? null);
  const picked = all.find((s) => s.key === at);
  // Beside the headings a page is always open, the first until one is picked; on a phone the headings come first.
  const shown = picked ?? (oneStep ? undefined : all[0]);
  const body = useRef<HTMLDivElement>(null);

  // Another page starts at its top. On a phone the button just tapped goes with its step, so focus goes to the sheet.
  const turnTo = (key: string | null) => {
    const card = body.current?.closest<HTMLElement>('[role="dialog"]');
    setAt(key);
    if (!card) return;
    card.scrollTop = 0;
    if (oneStep) card.focus({ preventScroll: true });
  };
  const pageAlone = oneStep && picked !== undefined;
  const back = pageAlone ? () => turnTo(null) : undefined;

  const heading = shown && (
    <h2 className="dialog__title dialog__title--large rule-reader__title">
      {shown.section.title}
      {shown.section.gmOnly && <GmMark />}
    </h2>
  );

  return (
    <BookFacesScope.Provider value>
      <SheetScope.Provider value>
        <Dialog label={label} table firstRow={heading ?? null} onBack={back} onEscape={back} onClose={onClose}>
          <div ref={body} className="rule-reader">
            {all.length === 0 && (
              <p className="rule-reader__none" role="status">
                {setting === undefined ? 'Loading the rules…' : setting === null ? 'Couldn’t load the rules. Close this and try again.' : 'These setting rules have no adventuring rules yet.'}
              </p>
            )}
            {all.length > 0 && !pageAlone && (
              <nav className="rule-reader__contents" aria-label="Contents">
                {all.map(({ key, section }) => (
                  <button key={key} type="button" className="rule-reader__heading" aria-current={key === shown?.key ? 'true' : undefined} onClick={() => turnTo(key)}>
                    <span>{section.title}</span>
                    {section.gmOnly && <GmMark />}
                  </button>
                ))}
              </nav>
            )}
            {setting && shown && (
              <article className="rule-reader__page" aria-label={shown.section.title}>
                {figures?.(shown.section, oneStep)}
                <RuleEntries setting={setting} packId={shown.pack.packId} section={shown.section} />
                <p className="auth__meta rule-reader__source">{sourceWords(shown.section, shown.pack.name, shown.section.chapter)}</p>
              </article>
            )}
          </div>
        </Dialog>
      </SheetScope.Provider>
    </BookFacesScope.Provider>
  );
}
