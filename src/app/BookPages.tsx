// One name of the new Player tab's Skills and Abilities books and its words (#1838; docs/specs/player-tab.md, PLT5; page
// 99, 99-P8 to P11, Q5, Q6). The sheet works out what each page says, as it does for its own pop-ups; the Player tab
// draws the names and their stars round them (playerPage/PinnableBook.tsx).
import { useState, type ReactNode } from 'react';
import type { Db } from '../core/supabase.ts';
import { rollWhen, skillOdds, targetFigure } from '../modules/characters/skillOdds.ts';
import { ABILITY_ROLL_LINE, AbilityRollWords } from '../ui/AbilityRoll.tsx';
import { BookBody, WholeOdds, type EntrySection } from '../ui/creation.tsx';
import { skillLines, type SkillRoll } from '../modules/characters/explain.ts';
import type { ValueEntry } from '../modules/characters/listEntries.ts';
import type { Skill } from '../modules/characters/play.ts';
import type { PinKind } from '../modules/characters/playState.ts';
import { CheckFigure } from '../ui/CheckFigure.tsx';
import type { TableOf } from '../modules/expedition/placeRules.ts';
import { abilityRollChance } from '../modules/library/abilityRoll.ts';
import type { LinkMark } from '../modules/library/linkMarks.ts';
import type { SkillChance } from '../modules/library/skillChance.ts';
import { BookDetailPopUp, type BookDetail } from './BookDetail.tsx';
import { Breakdown } from '../ui/parts.tsx';
import { FROM_TRAITS, NO_SKILL_WORDS, SkillRollLine, traitChances, typedSkill } from './FigureSheets.tsx';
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

/** The check as its roll, "6+ on [die] 1d6" (#2532); a percent as "35% or lower", but "65+ on 1d100" is whole. `when`: the one situation it holds in (#2555). */
function Chance({ chance, shown, when = '' }: { chance: SkillChance | null; shown: string; when?: string }) {
  return (
    <p className="book-page__chance">
      <CheckFigure shown={shown} chance={chance} size={24} />
      {chance?.sides === 100 && !targetFigure(shown, 100) && ' or lower'}
      {when && ` ${when}`}
    </p>
  );
}

const Source = ({ words }: { words: string | null }) => (words ? <p className="book-source">{words}</p> : null);

export function SkillPage({
  skill,
  roll,
  classAt,
  expertise,
  source,
}: {
  skill: Skill;
  /** How it is rolled on one die; null for a percentage, and for a chance that is not fixed. */
  roll: SkillRoll | null;
  /** "Lantern Warden, level 3" (`classAtLevel`), for the setting's figure under one typed in Edit. */
  classAt: string;
  expertise: { label: string; words: string } | null;
  source: string | null;
}) {
  // The figure above is itself the roll of a skill on d100; one with no chance says its odds where it has them.
  // A roll of the target or higher stands above whole; one on the low faces says here which they are.
  const how = roll && 'target' in roll ? null : roll ? <SkillRollLine roll={roll} /> : skill.chance || !skill.odds ? null : <WholeOdds text={skill.odds} />;
  // Its top line stands above as the figure; what follows it says whether the GM rolls.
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
    ...(skill.fromClass ? [{ label: 'From your class', text: `${skill.fromClass.name}, ${skill.fromClass.shown}.` }] : []),
    ...(skill.fromTraits ? [{ label: FROM_TRAITS, text: traitChances(skill.fromTraits) }] : []),
    ...(expertise ? [{ label: expertise.label, text: expertise.words }] : []),
  ];
  return (
    <>
      <Chance chance={skill.chance} shown={skill.shown} />
      {skill.atTimes?.map((t) => (
        <p key={`${t.shown} ${t.when}`} className="book-page__at-times">
          <CheckFigure shown={t.shown} chance={skill.chance} /> when {t.when}
        </p>
      ))}
      {skill.given !== undefined && <Breakdown rows={typedSkill(skill, classAt)} />}
      <BookBody lead={skill.textBlocks ?? skill.text ?? NO_SKILL_WORDS} headings={headings} />
      <Source words={source} />
    </>
  );
}

/** An ability's or a trait's page: its words set out as its pop-up sets them (#750), its check above. `level`: the character's, whose row in a level table is bold (#2530). */
export function EntryPage({ entry, headings, later, db, campaignId, tableOf, onChip, level }: { entry: ValueEntry; headings: readonly EntrySection[]; later: number | null; db: Db; campaignId: string | null; tableOf?: TableOf | undefined; onChip: (id: string) => void; level?: number }) {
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
      {roll && <Chance chance={abilityRollChance(roll)} shown={skillOdds(roll.target, roll.die, roll.rollMode).shown} when={rollWhen(roll)} />}
      <BookBody
        lead={says ? entry.lead : `Your setting says nothing more about ${entry.name}.`}
        description={entry.description}
        headings={[...(roll && roll.rollMode !== 'equal-or-over' ? [{ label: 'Roll', content: <AbilityRollWords roll={roll} />, lineClass: ABILITY_ROLL_LINE }] : []), ...headings]}
        onChip={onChip}
        tableOf={tableOf}
        level={level}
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
