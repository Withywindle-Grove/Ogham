// One name of the new Player tab's Skills and Abilities books and its words (#1838; docs/specs/player-tab.md, PLT5; page
// 99, 99-P8 to P11, Q5, Q6). The sheet works out what each page says, as it does for its own pop-ups; the Player tab
// draws the names and their stars round them (playerPage/PinnableBook.tsx).
import { useState, type ReactNode } from 'react';
import type { Db } from '../core/supabase.ts';
import { ABILITY_ROLL_LINE, AbilityRollWords } from '../ui/AbilityRoll.tsx';
import { BookBody, WholeOdds, type EntrySection } from '../ui/creation.tsx';
import { skillLines, type SkillRoll } from '../modules/characters/explain.ts';
import type { ValueEntry } from '../modules/characters/listEntries.ts';
import type { Skill } from '../modules/characters/play.ts';
import type { PinKind } from '../modules/characters/playState.ts';
import { skillPercent } from '../modules/characters/skillPercent.ts';
import type { TableOf } from '../modules/expedition/placeRules.ts';
import { abilityRollChance } from '../modules/library/abilityRoll.ts';
import type { LinkMark } from '../modules/library/linkMarks.ts';
import type { SkillChance } from '../modules/library/skillChance.ts';
import { BookDetailPopUp, type BookDetail } from './BookDetail.tsx';
import { Breakdown } from '../ui/parts.tsx';
import { NO_SKILL_WORDS, SkillRollLine, typedSkill } from './FigureSheets.tsx';
import { useLinkDetails } from './LinkedNote.tsx';
import './BookPages.css';

/** A name in the book, its pin and its page. */
export interface BookPage {
  /** Unique in its book: a skill's code, an ability's row. */
  id: string;
  name: string;
  kind: Extract<PinKind, 'skill' | 'trait'>;
  /** The keys it may be pinned under: its own first, then those of the class skills folded into it (`Skill.hides`). */
  pinKeys: readonly [string, ...string[]];
  /** Not gained yet: its name is muted. */
  later: boolean;
  page: () => ReactNode;
}

/** "33% or lower", whatever die the book rolls (ptb-3, ptb-4); a chance that is not fixed keeps the pack's form. */
function Chance({ chance, shown }: { chance: SkillChance | null; shown: string }) {
  return (
    <p className="book-page__chance">
      <b>{skillPercent({ chance, shown })}</b>
      {chance && ' or lower'}
    </p>
  );
}

const Source = ({ words }: { words: string | null }) => (words ? <p className="book-source">{words}</p> : null);

export function SkillPage({
  skill,
  roll,
  raceWord,
  classAt,
  expertise,
  source,
}: {
  skill: Skill;
  /** How it is rolled on one die; null for a percentage, and for a chance that is not fixed. */
  roll: SkillRoll | null;
  /** The setting's word for a kindred, over what the kindred says beside the skill. */
  raceWord: string;
  /** "Lantern Warden, level 3" (`classAtLevel`), for the setting's figure under one typed in Edit. */
  classAt: string;
  expertise: { label: string; words: string } | null;
  source: string | null;
}) {
  // The percentage above is itself the roll of a skill on d100; one with no chance says its odds where it has them.
  const how = roll ? <SkillRollLine roll={roll} /> : skill.chance || !skill.odds ? null : <WholeOdds text={skill.odds} />;
  // Its top line stands above as the percentage; what follows it says whether the GM rolls.
  const [, ...who] = skillLines(skill, roll);
  const headings: EntrySection[] = [
    ...(how || who.length > 0
      ? [
          {
            label: 'Roll',
            content: (
              <span>
                {how}
                {how && '. '}
                {who.join(' ')}
              </span>
            ),
          },
        ]
      : []),
    ...(skill.raceNote ? [{ label: raceWord, text: `${skill.raceNote}.` }] : []),
    ...(skill.fromClass ? [{ label: 'From your class', text: `${skill.fromClass.name}, ${skill.fromClass.shown}.` }] : []),
    ...(expertise ? [{ label: expertise.label, text: expertise.words }] : []),
  ];
  return (
    <>
      <Chance chance={skill.chance} shown={skill.shown} />
      {skill.given !== undefined && <Breakdown rows={typedSkill(skill, classAt, skillPercent)} />}
      <BookBody lead={skill.textBlocks ?? skill.text ?? NO_SKILL_WORDS} headings={headings} />
      <Source words={source} />
    </>
  );
}

/** An ability's or a trait's page: its words set out as its pop-up sets them (#750), its chance as a percent above. */
export function EntryPage({ entry, headings, later, db, campaignId, tableOf, onChip }: { entry: ValueEntry; headings: readonly EntrySection[]; later: number | null; db: Db; campaignId: string | null; tableOf?: TableOf | undefined; onChip: (id: string) => void }) {
  // Words with no link need nothing read for them.
  const details = useLinkDetails(db, JSON.stringify(entry.lead).includes('[[') ? campaignId : null);
  const [reading, setReading] = useState<BookDetail | null>(null);
  const open = (link: LinkMark) => details?.(link, entry.packId ?? null) ?? null;
  const { roll } = entry;
  const says = (typeof entry.lead === 'string' ? entry.lead !== '' : entry.lead.blocks.length > 0) || (entry.description?.length ?? 0) > 0;
  return (
    <>
      {later !== null && (
        <p className="book-line">
          <span className="book-label">Gained</span> At level {later}
        </p>
      )}
      {roll && <Chance chance={abilityRollChance(roll)} shown={String(roll.target)} />}
      <BookBody
        lead={says ? entry.lead : `Your setting says nothing more about ${entry.name}.`}
        description={entry.description}
        headings={[...(roll ? [{ label: 'Roll', content: <AbilityRollWords roll={roll} />, lineClass: ABILITY_ROLL_LINE }] : []), ...headings]}
        onChip={onChip}
        tableOf={tableOf}
        links={{ canOpen: (link) => open(link) !== null, onOpen: (link) => setReading(open(link)) }}
      />
      <Source words={entry.meta} />
      {reading && <BookDetailPopUp detail={reading} onClose={() => setReading(null)} />}
    </>
  );
}

/** A figure the setting works out that no other part of the tab shows (the experience bonus): the figure, then how. */
export function FigurePage({ figure, lines, source, children }: { figure: string; lines: readonly string[]; source: string | null; children?: ReactNode }) {
  return (
    <>
      <p className="book-page__chance">
        <b>{figure}</b>
      </p>
      {lines.map((line, i) => (
        <p key={i} className="book-paragraph">
          {line}
        </p>
      ))}
      {children}
      <Source words={source} />
    </>
  );
}
