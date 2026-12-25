// Pray (specs/magic-tab.md, MGT8; page 104, 104-C2 and Q7, approved 2026-12-23, the phone 2026-12-24): a divine caster's
// spells for the next rest, from the class's list with the patron's swaps. The choice and its saves are `useRestChoice`'s, the drawing
// `SpellLevelsSheet`'s; Memorise shares both. While the patron is displeased a warning Notice stands over the levels
// (84-D2, led by the patron's icon in disfavour, MGT12 #2134: page 104 draws no Pray in disfavour), a reduced level counts its new number,
// and a withheld level's spells are grey. The −X to attack is words only (sitting B, B1).
import { useEffect, useState } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import type { Db } from '../core/supabase.ts';
import type { PatronStanding } from '../modules/characters/patronStanding.ts';
import { patronWordsOf } from '../modules/library/magicTabFields.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { patronOf } from '../modules/characters/patrons.ts';
import type { CharacterPlay } from '../modules/characters/playState.ts';
import { PatronIcon } from '../ui/PatronIcon.tsx';
import type { characterFigures } from './fromSetting.ts';
import { readStandingDated, type StandingRead } from './patronStandingRead.ts';
import { useRestChoice } from './restChoice.tsx';
import { SpellLevelsSheet } from './SpellLevelsSheet.tsx';

type Figures = ReturnType<typeof characterFigures>;

/** The patron as said inside a sentence ("withheld by the Lantern Saint"); "your patron", in its own word, with none. */
export const patronInSentence = (name: string | null, said: string) => (name?.trim() ? name.trim().replace(/^The\s/, 'the ') : `your ${said}`);

/** The patron at a sentence's start ("The Lantern Saint is displeased."). */
const atStart = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

/** "a, b and c". */
const listed = (parts: readonly string[]) => (parts.length < 2 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)!}`);

/**
 * The disfavour Notice's words (84-D2): its lead, "The Lantern Saint is displeased."; then "Your GM set this on 4
 * Thawmonth: “Left the shrine burning.”" (the date and the GM's why each only where known), and what the penalty does
 * until the caster atones: "Level 2 spells are withheld until you atone.", with a reduced level ("level 1 gives 1 a
 * day") and −X to attack in words only (B1); then the GM's other penalty in their words.
 */
export function displeasedWords(patron: string | null, standing: PatronStanding, since: string | null, said: string): { lead: string; body: string } {
  const by = patronInSentence(patron, said);
  const cuts = [...standing.spellsADay].sort((a, b) => a.level - b.level);
  const clauses = [
    ...(standing.rolls !== null && standing.rolls > 0 ? [`you take −${standing.rolls} to attack`] : []),
    ...cuts.map((c) => (c.count === 0 ? `level ${c.level} spells are withheld` : `level ${c.level} gives ${c.count} a day`)),
  ];
  const set = `Your GM set this${since ? ` on ${since}` : ''}${standing.why ? `: “${standing.why}”` : '.'}`;
  const penalty = clauses.length > 0 ? `${atStart(listed(clauses))} until you atone.` : '';
  return { lead: `${atStart(by)} is displeased.`, body: [set, penalty, standing.other ?? ''].filter(Boolean).join(' ') };
}

/** What Pray reads before it opens: the standing (null if unreadable: the sheet opens without it) and its date. */
type Read = StandingRead;

export function PrayScreen(props: {
  db: Db;
  user: CurrentUser;
  character: MyCharacter;
  setting: CampaignSetting;
  figures: Figures;
  play: CharacterPlay;
  onClose: () => void;
  onChanged: () => void;
  /** Magic rules at the topic's section; null with no magic chapter (no icon). */
  onRules: ((topic: 'divine' | 'disfavour') => void) | null;
}) {
  const { db, character, setting } = props;
  const [read, setRead] = useState<Read | null>(null);
  useEffect(() => {
    let live = true;
    void readStandingDated(db, character, setting).then((dated) => {
      if (live) setRead(dated);
    });
    return () => {
      live = false;
    };
  }, [db, character, setting]);
  // Opens once the standing is read, so a withheld level never shows a plus that adds first.
  return read ? <PraySheet {...props} standing={read.standing} since={read.since} /> : null;
}

function PraySheet({ onClose, onRules, standing, since, ...rest }: Parameters<typeof PrayScreen>[0] & Read) {
  const { character, setting } = rest;
  const served = patronOf(character.creation, setting.all.filter((e) => e.kind === 'patron'));
  const patron = served?.name ?? null;
  const words = patronWordsOf(setting, served);
  const { view, sheet } = useRestChoice({ ...rest, standing, withheldBy: patronInSentence(patron, words.said), verb: 'pray for' });
  const displeased = view.standing && standing ? displeasedWords(patron, standing, since, words.said) : null;
  const rules = displeased ? ({ label: `${words.disfavour} rules`, topic: 'disfavour' } as const) : ({ label: 'Divine magic rules', topic: 'divine' } as const);

  return (
    <SpellLevelsSheet
      label="Pray"
      kind="divine"
      rules={onRules && { label: rules.label, onOpen: () => onRules(rules.topic) }}
      notice={
        displeased && (
          <p className="spell-levels__notice" role="note">
            <span className="spell-levels__notice-lead">
              <PatronIcon favoured={false} words={words} size="small" /> {displeased.lead}
            </span>{' '}
            {displeased.body}
          </p>
        )
      }
      onClose={onClose}
      {...sheet}
    />
  );
}
