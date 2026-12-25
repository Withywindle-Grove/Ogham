// Pray (loop 9b, MP-4 #992; spec magic-tab-memorise-and-pray, Solution: Pray and Disfavour in Pray; page 84, frames
// 84-D1 and 84-D2, approved 2026-12-10, the tablet frames redrawn and approved 2026-12-17, `redraw-17-dec`; the phone
// as 84-P2's Memorise). A divine caster's sheet for the next rest, opened from Next rest's Pray and from turning its
// Same as today switch off (84-R2). It keeps and saves the choice as Memorise does (`useRestChoice`) and draws with
// the same parts (`RestSheet`). While the patron is displeased it opens with the standing (84-D2): a warning Notice in
// place of the rule's ⓘ (led by the patron's icon in disfavour, MGT12 #2134, where 84-D2 draws the warning sign), a reduced level
// counting its new number, a withheld level's spells greyed, and Pray alone at the foot. The −X to rolls is words
// only (sitting B, B1).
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
import { memoriseRule } from './MemoriseScreen.tsx';
import { readStandingDated, type StandingRead } from './patronStandingRead.ts';
import { EMPTY_BOOK } from './PrepareScreen.tsx';
import { useRestChoice } from './restChoice.tsx';
import { RestSheet, type RestButton } from './RestSheet.tsx';

type Figures = ReturnType<typeof characterFigures>;

/** The rule's second sentence where Pray offers the class's whole list (84-D1). */
export const WHOLE_LIST_LINE = 'Any spell of your list, up to your level’s count.';

/**
 * Pray's rule, behind the head's ⓘ (84-D1 as redrawn): when the spells are ready, from the class's recovery (as
 * Memorise says it; no time until the pack gives one), then, from the whole list, "Any spell of your list, up to your
 * level’s count."; while the first spells are open (fsr-1) the one line that what is chosen is ready at once.
 */
export function prayRule(rule: { recover: Parameters<typeof memoriseRule>[0]['recover'] }, wholeList: boolean, open = false): string {
  const ready = memoriseRule({ recover: rule.recover, bookOnly: false }, open);
  return wholeList && !open ? `${ready} ${WHOLE_LIST_LINE}` : ready;
}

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
 * day") and −X to rolls in words only (B1); then the GM's other penalty in their words.
 */
export function displeasedWords(patron: string | null, standing: PatronStanding, since: string | null, said: string): { lead: string; body: string } {
  const by = patronInSentence(patron, said);
  const cuts = [...standing.spellsADay].sort((a, b) => a.level - b.level);
  const clauses = [
    ...(standing.rolls !== null && standing.rolls > 0 ? [`you take −${standing.rolls} to rolls`] : []),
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
  /** "Rules: … ›": Magic rules at the topic's section; null with no magic chapter (no link). */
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
  // Opens once the standing is read, so a withheld level never shows its steppers first.
  return read ? <PraySheet {...props} standing={read.standing} since={read.since} /> : null;
}

function PraySheet({
  db,
  user,
  character,
  setting,
  figures,
  play,
  onClose,
  onChanged,
  onRules,
  standing,
  since,
}: Parameters<typeof PrayScreen>[0] & Read) {
  const rest = useRestChoice({ db, user, character, setting, figures, play, onClose, onChanged, standing, verb: 'pray for' });
  const { view } = rest;
  const served = patronOf(character.creation, setting.all.filter((e) => e.kind === 'patron'));
  const patron = served?.name ?? null;
  const words = patronWordsOf(setting, served);
  const displeased = view.standing && standing ? displeasedWords(patron, standing, since, words.said) : null;
  const rules = (label: string, topic: 'divine' | 'disfavour') => (onRules ? { label, onOpen: () => onRules(topic) } : null);
  const pray: RestButton = { label: 'Pray', icon: 'sunrise', onClick: rest.choose, primary: true };
  // In disfavour the foot is Pray alone (84-D2 as drawn); else Same as today and Pray, one group (84-D1).
  const buttons: RestButton[] = displeased ? [pray] : [{ label: 'Same as today', icon: 'refresh', onClick: rest.sameAsToday }, pray];

  return (
    <RestSheet
      title="Pray"
      info={displeased ? null : prayRule(view.rule, rest.source.wholeList, rest.atOnce)}
      notice={
        displeased ? (
          <p className="rest-sheet__notice" role="note">
            <span className="rest-sheet__notice-lead">
              <PatronIcon favoured={false} words={words} size="small" /> {displeased.lead}
            </span>{' '}
            {displeased.body}
          </p>
        ) : undefined
      }
      note={rest.source.emptyBook ? EMPTY_BOOK : null}
      withheldBy={patronInSentence(patron, words.said)}
      {...rest.rows}
      rules={displeased ? rules(words.disfavour, 'disfavour') : rules('Divine magic', 'divine')}
      buttons={buttons}
      onClose={onClose}
    >
      {rest.popUps}
    </RestSheet>
  );
}
