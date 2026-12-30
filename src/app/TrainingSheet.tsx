// Training for a level (the level-up loop, LU10, #832; docs/specs/level-up-loop.md, "The screens", LU10; page 75,
// frames 75-D1, D2, D3, P3 and P4, approved 2026-12-08; rulings lu-16, lu-17; critique finding 4):
//   TrainingSheet: the pop-up in stages (a bottom sheet on a phone). The pack's words; "Who trains <name>" as Alone or
//     With a mentor, nothing chosen first (75-D1); With a mentor opens the mentors (75-D2); back on the sheet the mentor
//     chosen (a tap changes it), the weeks as dice entry A (the Roll row, then the average stepper opening on the
//     average), the cost worked out against the purse, and the accent Ask the GM (75-D3). When the cost is above the
//     purse, "Wren has 210 herons: 390 short.", and Ask the GM stays tappable (critique finding 4).
//   MentorsPopUp: the mentors the GM has shown who can train the character's class to that level, each with where to
//     find them and Pick; a mentor of another class named, not listed. It opens over the sheet in its own form.
// Pure of the database: the caller loads the mentors and the purse and runs training.ask (TrainingSheetHost below).
import { useState } from 'react';
import { possessive } from '../core/nameWords.ts';
import type { Denomination } from '../modules/inventory/coinWords.ts';
import { amountWords } from '../modules/inventory/coinWords.ts';
import type { RequirementGate } from '../modules/library/levelUpRules.ts';
import { costWords, trainingOf, weeksOpening, type TrainingMentor } from '../modules/characters/training.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { tappedButton } from '../ui/onScreen.ts';
import { AverageStepper, useAverageField } from '../ui/creation.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { dieOf, RollRow } from '../ui/dice.tsx';
import { Icon } from '../ui/icons.tsx';
import { InfoWords, RULE_SOURCE_TITLE } from '../ui/InfoWords.tsx';
import { RuleBookButton } from '../ui/RuleBookButton.tsx';
import { WithInfo } from '../ui/WithInfo.tsx';
import { ButtonRow } from '../ui/parts.tsx';
import './Portrait.css';
import './TrainingSheet.css';

const figure = (n: number) => n.toLocaleString('en');

/** What the sheet needs about the character, the pack's rule and what the GM has shown. */

/** Who trains's how-to, behind ⓘ (page 75's redraw, D6; #1330). */
export const WHO_TRAINS_HOW = 'Alone: the weeks come next. With a mentor: pick one the GM has shown you.';
export interface TrainingPlan {
  rule: RequirementGate;
  /** The level trained for. */
  level: number;
  name: string;
  classId: string | null;
  /** "Lantern Warden"; the class's name in the pack. */
  className: string;
  /** Class names by id, for a mentor's line. */
  classNames: ReadonlyMap<string, string>;
  /** The mentors the GM has shown (players read no other, hard rule 5). */
  mentors: readonly TrainingMentor[];
  /** The coin the cost is counted in; null: the setting names none (the cost is then said as a number). */
  coin: Denomination | null;
  /** How much of that coin the purse holds. */
  purse: number;
  /** The rule's pack and page ("Fen Almanac, p. 44"); null: no line. */
  source: string | null;
}

/** What Ask the GM sends (training.ask). */
export interface TrainingAskOut {
  mentorId: string | null;
  weeks: number;
  /** The cost by coin ({} when free). */
  cost: Record<string, number>;
  /** The request's words in Waiting for you and behind Notices. */
  text: string;
}

/** A mentor's classes in words: "Lantern Warden", "any class". */
function classesWords(m: TrainingMentor, names: ReadonlyMap<string, string>): string {
  if (m.classes === 'any') return 'Any class';
  return m.classes.map((id) => names.get(id) ?? id).join(', ');
}

/** "Lantern Warden, level 7. Trains to level 6. The Fenwatch keep" (75-D2). */
export function mentorLine(m: TrainingMentor, names: ReadonlyMap<string, string>, trainsTo = true): string {
  return [`${classesWords(m, names)}, level ${m.level}`, ...(trainsTo && m.trainsTo !== null ? [`Trains to level ${m.trainsTo}`] : []), ...(m.place ? [m.place] : [])].join('. ');
}

const article = (name: string) => (/^[aeiou]/i.test(name) ? `an ${name}` : `a ${name}`);

/** The mentor circle's letter. */
const initial = (name: string) => (name.trim().charAt(0) || '?').toUpperCase();

/** The training sheet (75-D1, D3; 75-P3 on a phone). `preview`: drawn in place, for the gallery. */
export function TrainingSheet({
  plan,
  onClose,
  onAsk,
  preview = false,
  start,
}: {
  plan: TrainingPlan;
  onClose: () => void;
  /** Runs training.ask; its refusal's words, or null when it went. */
  onAsk: (ask: TrainingAskOut) => Promise<string | null>;
  preview?: boolean;
  /** Where the sheet opens (the gallery's frames): who trains, the mentor, the weeks typed. */
  start?: { alone?: boolean; mentorId?: string; weeks?: string; mentorsOpen?: boolean };
}) {
  const { rule, level, name } = plan;
  const opening = weeksOpening(rule);
  const [who, setWho] = useState<'alone' | 'mentor' | null>(start?.alone ? 'alone' : start?.mentorId || start?.mentorsOpen ? 'mentor' : null);
  const [mentorId, setMentorId] = useState<string | null>(start?.mentorId ?? null);
  const [picking, setPicking] = useState(start?.mentorsOpen === true);
  const [rules, setRules] = useState(false);
  const [missing, setMissing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const weeks = useAverageField({ average: opening.weeks, text: start?.weeks ?? String(opening.weeks), touched: start?.weeks !== undefined });
  const blocked = useBlockedSheet();
  const roll = weeks.value ?? opening.weeks;
  const alone = who === 'alone';
  const read = trainingOf(rule, { level, alone, roll: Math.max(0, roll), classId: plan.classId, mentors: plan.mentors });
  const mentor = mentorId ? (plan.mentors.find((m) => m.id === mentorId) ?? null) : null;
  const coinWords = (n: number) => (plan.coin ? (amountWords(plan.coin, n) ?? figure(n)) : figure(n));
  const ready = who === 'alone' || (who === 'mentor' && mentor !== null);
  const short = read.cost - plan.purse;

  function choose(value: 'alone' | 'mentor') {
    setMissing(null);
    if (value === 'alone' && !read.aloneAllowed) {
      // Said from the tapped Alone (92-8; #1406).
      return blocked.explain('Training alone', `Your setting asks for a mentor to train ${article(plan.className)}. Pick one the GM has shown you.`, tappedButton());
    }
    setWho(value);
    if (value === 'mentor') setPicking(true);
  }

  async function ask() {
    if (busy) return;
    if (!ready) return setMissing(who === 'mentor' ? 'Pick a mentor first.' : 'Say who trains first: alone or with a mentor.');
    if (weeks.value === null || weeks.value < 1 || read.weeks > 520) return setMissing('Say the weeks you rolled: a whole number, 1 or more.');
    const cost = read.cost > 0 && plan.coin ? { [plan.coin.key]: read.cost } : {};
    const text = `${name} asks to train for level ${level}`;
    setBusy(true);
    const refused = await onAsk({ mentorId: alone ? null : (mentor?.id ?? null), weeks: read.weeks, cost, text });
    setBusy(false);
    if (refused) setMissing(refused);
  }

  const dice = opening.dice;
  // Training alone takes more weeks than the roll says: told from the start; the number is no roll until it is changed.
  const longer = alone && rule.alone && rule.alone.weeksTimes !== 1 ? `× ${figure(rule.alone.weeksTimes)} alone: ${read.weeks} weeks.` : '';
  // After the rule's last word; after the title where the rule has no words (std-21, #2456).
  const sourceInfo = plan.source && <InfoWords title={RULE_SOURCE_TITLE} words={`From your setting: ${plan.source}`} />;
  return (
    <Dialog label={`Training for level ${level}`} titleInfo={rule.note ? null : sourceInfo} headAction={rule.note ? <RuleBookButton label="Rules for training" onOpen={() => setRules(true)} /> : null} onClose={onClose} preview={preview}>
      <div className="training">
        {rule.note && (
          <p className="reading training__quote">
            <WithInfo info={sourceInfo}>{rule.note}</WithInfo>
          </p>
        )}
        <div className="training__who">
          <p className="training__label">
            <WithInfo info={<InfoWords title={`Who trains ${name}`} words={WHO_TRAINS_HOW} />}>{`Who trains ${name}`}</WithInfo>
          </p>
          <ButtonRow
            label={`Who trains ${name}`}
            options={[
              { value: 'alone', label: 'Alone', icon: 'walk' },
              { value: 'mentor', label: 'With a mentor', icon: 'three-friends' },
            ]}
            value={who}
            onChange={(v) => choose(v)}
          />
        </div>
        {who === 'mentor' && (
          <button type="button" className="training__mentor tile-surface" aria-label={mentor ? `Mentor: ${mentor.name}. Change` : 'Pick a mentor'} onClick={() => setPicking(true)}>
            {mentor ? (
              <>
                <span className="portrait portrait--small training__face" aria-hidden="true">
                  {initial(mentor.name)}
                </span>
                <span className="training__mentor-words">
                  <span className="training__mentor-name">{mentor.name}</span>
                  <span className="training__sub">{mentorLine(mentor, plan.classNames, false)}</span>
                </span>
              </>
            ) : (
              <span className="training__mentor-words">Pick a mentor</span>
            )}
            <Icon name="chevron" size={20} />
          </button>
        )}
        {ready && (
          <>
            <div className="training__weeks">
              <p className="training__label">How many weeks</p>
              {dice ? (
                <>
                  <RollRow die={dieOf(dice)}>{`Roll ${dice}, then enter it.`}</RollRow>
                  <AverageStepper
                    id="training-weeks"
                    label="Weeks"
                    text={weeks.text}
                    touched={weeks.touched}
                    untouchedLine={longer}
                    caption={longer ? `Your roll, ${longer}` : 'Your roll.'}
                    onChange={(t) => {
                      setMissing(null);
                      weeks.onChange(t);
                    }}
                    onStep={(by) => {
                      setMissing(null);
                      // Said from the tapped − (92-8; #1406), as the level-up preview's hit point stepper does.
                      if (by < 0 && roll <= 1) return blocked.explain('How many weeks', 'Training takes a week or more.', tappedButton());
                      weeks.onStep(by);
                    }}
                  />
                </>
              ) : (
                <p className="reading">{`${read.weeks} ${read.weeks === 1 ? 'week' : 'weeks'}, as your setting sets them.`}</p>
              )}
            </div>
            {rule.cost && (
              <p className="training__cost">
                <span>{costWords(rule, read, level, alone, coinWords)}</span>
                <b>{coinWords(read.cost)}</b>
              </p>
            )}
            <p className="training__purse">
              {rule.cost && short > 0
                ? `${name} has ${coinWords(plan.purse)}: ${figure(short)} short.`
                : rule.cost
                  ? `From ${possessive(name)} purse (${coinWords(plan.purse)}), when the GM allows it.`
                  : 'No cost in your setting.'}
            </p>
          </>
        )}
        {missing && (
          <p className="reading training__missing" role="alert">
            {missing}
          </p>
        )}
      </div>
      {ready && (
        <div className="dialog__actions">
          <button type="button" className="button-primary" aria-busy={busy} onClick={() => void ask()}>
            Ask the GM
          </button>
        </div>
      )}
      {/* Pop-ups opened from inside keep their own form (CLAUDE.md; #864, #877). */}
      <SheetScope.Provider value={false}>
        {blocked.sheet}
        {picking && (
          <MentorsPopUp
            plan={plan}
            mentors={read.mentors}
            otherClass={read.otherClass}
            chosen={mentorId}
            onPick={(id) => {
              setMentorId(id);
              setPicking(false);
              setMissing(null);
            }}
            onClose={() => setPicking(false)}
          />
        )}
        {rules && rule.note && (
          <Dialog label={rule.name || 'Training'} onClose={() => setRules(false)} reading>
            <p className="reading training__quote">
              <WithInfo info={sourceInfo}>{rule.note}</WithInfo>
            </p>
          </Dialog>
        )}
      </SheetScope.Provider>
    </Dialog>
  );
}

/** The mentors (75-D2, P4): those who qualify, each with Pick; those of another class named under them. */
export function MentorsPopUp({
  plan,
  mentors,
  otherClass,
  chosen,
  onPick,
  onClose,
  preview = false,
}: {
  plan: TrainingPlan;
  mentors: readonly TrainingMentor[];
  otherClass: readonly TrainingMentor[];
  chosen: string | null;
  onPick: (id: string) => void;
  onClose: () => void;
  preview?: boolean;
}) {
  const who = article(plan.className);
  return (
    <Dialog label="Mentors" onClose={onClose} preview={preview} reading={mentors.length === 0}>
      <div className="training">
        <p className="reading">
          {mentors.length > 0
            ? `The mentors your GM has shown you who can train ${who} to level ${plan.level}.`
            : `No mentor your GM has shown you can train ${who} to level ${plan.level} yet. Ask your GM at the table${plan.rule.alone ? ', or train alone' : ''}.`}
        </p>
        {mentors.length > 0 && (
          <ul className="training__mentors training__mentors--tile tile-surface" aria-label="Mentors">
            {mentors.map((m) => (
              <li key={m.id} className="training__row">
                <span className="portrait portrait--small training__face" aria-hidden="true">
                  {initial(m.name)}
                </span>
                <span className="training__mentor-words">
                  <span className="training__mentor-name">{m.name}</span>
                  <span className="training__sub">{mentorLine(m, plan.classNames)}</span>
                </span>
                <button type="button" className="button-secondary" aria-pressed={chosen === m.id} aria-label={`Pick ${m.name}`} onClick={() => onPick(m.id)}>
                  Pick
                </button>
              </li>
            ))}
          </ul>
        )}
        {otherClass.map((m) => (
          <p key={m.id} className="training__hint">
            {`${m.name} is shown too, but trains ${classesWords(m, plan.classNames)} only.`}
          </p>
        ))}
      </div>
    </Dialog>
  );
}
