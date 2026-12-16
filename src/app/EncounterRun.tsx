// The encounter run (the encounter loop, EN3a: docs/specs/encounter-loop.md, "EN3. The run of sheets"; rulings enc-2,
// enc-4, enc-13, enc-20 and enc-22 of docs/design/rulings/encounter-loop-a-2026-12-05.md; page 65, frames 65-3, 65-5,
// 65-10, 65-12 A and C, 65-13 A, approved 2026-12-05). Given a waiting encounter, the sequence reader's steps and the
// other side's name, it shows one sheet at a time, the Wide pop-up (centred on a tablet and the PC, a sheet from the
// foot on a phone), and calls the step commands. It keeps where it is; nothing about the run is stored but the answers.
//   * The head (encounter steps, ET3: docs/specs/encounter-steps.md, ES2; es-3, es-4; page 78, 78-1, 78-5 A, 78-P1,
//     approved 2026-12-09): the counter "Encounter, stage 1 of 4" alone at its left, over the pack's heading and the ✕,
//     which skips the step (nothing logged, the next sheet; on the last, the run ends). The heading is the book's red
//     name (cef-2; 78-1, 78-2: `Dialog`'s `bookHeading`, as the rules pop-up's). "Encounter" is a Link in text
//     to the setting's encounter rules when it has any (`rules`), else plain words. The rules open over the sheet in the
//     Spread pages (78-3, 78-P3), titled "Encounters", with their source line and Got it; Got it, ✕ or Escape bring back
//     the same sheet, focus on the link, nothing answered.
//   * ‹ Back is a plain button at the foot's left from the second sheet on (es-4), Next at its right where the sheet has
//     one; the first sheet has none.
//   * The pack's words in the book format (cef-1 to cef-11), with their source line in cef-6's words ("From your
//     setting's rules: Fen Rules, p. 41."); then the app's question and the answers, a Button row of answers (the
//     vertical list where a name doesn't fit). No answer has the accent.
//   * Surprise ("Who is surprised?" Party · <name> · Both · Neither) and Initiative ("Who won?" Party · <name> · Tie):
//     a tap logs the answer and opens the next sheet.
//   * At the tap (ST4b, #1238; pst-1): an answer opens the next sheet (or, last, the closing toast) before the database
//     answers; answers are sent in order. A refusal brings its sheet back with the error toast; later answers are not sent.
//   * Distance (EN3b; 65-4, 65-12 B): "How far apart?", the Average stepper opening at the roll's average and stepping by
//     its multiplier, the unit after it, the quiet line until touched, and Next, the sheet's one accent, logging the
//     number shown (Enter too); Next on an emptied field is the ✕; the minus at 0 says why under the field.
//     After someone is surprised in this run (ET4; es-1; 78-2, 78-P2), it opens at the surprised roll's average and steps
//     by its multiplier, its quiet line saying so (`distanceAfter`, the answer logged earlier in this run). A number the
//     GM typed or stepped is kept for the run (Back and forth, a changed surprise answer); untouched, the field opens
//     each time at the average the run's answers give.
//   * Actions (EN3b; 65-6, 65-12 D): "The reaction", the two Modifier lines (shown only, SB-6: neither is a button and
//     nothing applies them), then the reaction rows, one a row of the pack's table; a row logs the reaction. With no
//     table, the words and one plain Done.
//   * Any other step (a kind the app doesn't know) is its words and one plain Next, which logs nothing.
//   * On a phone the question and the answers are pinned at the sheet's foot and the words scroll above them; up to six
//     reaction rows are pinned, more scroll with the words; on a phone too short for Actions the Modifier lines scroll.
//   * The end of a run: one toast for the last answer logged, in its line's words less the brackets, with Undo; none when
//     nothing was logged (SB-3).
//   * Back undoes the line of the step it returns to with the built Undo (no new command), that answer's own event; to a
//     skipped step it undoes nothing. Escape, a swipe down or a tap outside end the run, the answers so far kept.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { runCommand, type CommandResult, type CurrentUser } from '../core/commands.ts';
import { encounterAnswerLine } from '../core/events.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest, type ChangeTarget } from '../core/undo.ts';
import { answerDistance, answerInitiative, answerReaction, answerSurprise, type EncounterAnswer, type InitiativeAnswer, type SurpriseAnswer } from '../modules/expedition/encounterSteps.ts';
import { distanceAfter, type EncounterStep, type ReactionRow } from '../modules/expedition/encounterSequence.ts';
import { reactionModifierLines, type ReactionCharacter } from '../modules/expedition/encounterModifiers.ts';
import { blocksOfRead } from '../modules/expedition/placeRules.ts';
import type { EncounterRules } from '../modules/library/encounterRules.ts';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { GmLine } from '../ui/GmLine.tsx';
import { TextLink } from '../ui/LinkInText.tsx';
import { ButtonRow } from '../ui/parts.tsx';
import { RuleText } from '../ui/RuleText.tsx';
import { settingSourceLine } from '../ui/SpreadPages.tsx';
import { useToast, useToastSwap } from '../ui/ToastHost.tsx';
import { DistanceAnswer, RunFoot } from './EncounterDistance.tsx';
import { EncounterRulesPopUp } from './EncounterRulesPopUp.tsx';
import { registry } from './services.ts';
import { undoAnswered, whyNotUndone } from './undoWords.ts';
import './EncounterRun.css';

export interface EncounterRunProps {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  /** The waiting encounter the answers are for. */
  encounterId: string;
  /** Which run of the sequence (1, then Again's 2, …; SB-1): the caller keeps it. */
  run: number;
  /** The steps to show, in order, as the sequence reader returns them (EN1). */
  steps: readonly EncounterStep[];
  /** The other side's name (enc-16): on the answers that name a side, and on each answer's line. */
  otherName: string;
  /** The run ended: the last sheet passed, or Escape, a swipe down or a tap outside. The answers logged stay. */
  onEnd: () => void;
  /** An answer was logged or undone, for the caller to read the card again. */
  onChanged?: () => void;
  /**
   * The party for the Actions sheet's Modifier lines (SB-6): its characters with their filled values and the caller
   * (the campaign's `caller` setting; in a split party, the encounter's group). Null or left out while not yet read:
   * the lines wait, the rows do not.
   */
  party?: { characters: readonly ReactionCharacter[]; caller: string | null } | null;
  /**
   * The setting's encounter rules (`encounterRules`, ES1), which "Encounter" in the counter opens; null or left out
   * when the setting has none: "Encounter" is then plain words (78-5 A).
   */
  rules?: EncounterRules | null;
}

/** Up to this many reaction rows are pinned at a phone's sheet foot; more scroll with the words (enc-14, 65-12). */
export const PINNED_ROWS = 6;

/** The run's closing toast (SB-3): an answer's line less the other side's name in brackets ("The reaction was Neutral."). */
export const closingWords = (line: string): string => line.replace(/ \([^()]*\)\.$/, '.');

/**
 * The counter over the heading (es-3; 78-1), in its two parts: "Encounter" (the rules link, when there are rules) and
 * the stage, ", stage 1 of 4", the number of steps this run shows.
 */
export const counterParts = (n: number, of: number) => ({ word: 'Encounter', stage: `, stage ${n} of ${of}` });

/** The counter's words as one: "Encounter, stage 1 of 4" (the line the pop-up is named by). */
export const counterWords = (n: number, of: number): string => {
  const { word, stage } = counterParts(n, of);
  return `${word}${stage}`;
};

/** The rules link's name (es-3, user story 14). */
const RULES_LINK_NAME = 'Encounter: read the encounter rules';

/** What a saved answer wrote: the row it answered (what Back and the toast's Undo undo); null when it was refused or not sent. */
type Saved = { on: ChangeTarget | null } | null;

/** One answer logged in this run, at the tap (ST4b): the command, its save (the row it answered, once the database answers), and its line's words. */
interface Logged {
  command: string;
  saved: Promise<Saved>;
  line: string;
  /** The answer as logged (Surprise's, for the Distance sheet's numbers; es-1). */
  answer: string | null;
}

/** Undoes one answer's own line (not another card's: review of #647, F4) once saved; null when refused or not sent. */
async function undoAnswer(db: Db, user: CurrentUser, campaignId: string, answer: Logged) {
  const saved = await answer.saved;
  if (!saved) return null;
  return undoAnswered((on) => undoLatest(registry, db, user, campaignId, answer.command, on), saved.on);
}

export function EncounterRun({ db, user, campaignId, encounterId, run, steps, otherName, onEnd, onChanged, party = null, rules = null }: EncounterRunProps) {
  const show = useToast();
  const swap = useToastSwap();
  const [at, setAt] = useState(0);
  // The run ended while an answer was still saving (ST4b): no sheet shows; it ends once the answers are saved.
  const [ended, setEnded] = useState(false);
  // The setting's encounter rules open over the sheet (es-3); closing them leaves the sheet as it was.
  const [reading, setReading] = useState(false);
  // Which steps of this run logged an answer, by their place in the run (for Back and the closing toast).
  const [logged, setLogged] = useState<ReadonlyMap<number, Logged>>(new Map());
  // What the GM typed or stepped in a Distance field, by its place in the run: kept across Back (es-1, critique finding 2).
  const [typed, setTyped] = useState<ReadonlyMap<number, string>>(new Map());
  const busy = useRef(false);
  // The answers' saves, in order (ST4b): each is sent once the one before it is answered.
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const saving = useRef(0);
  // Counts the refusals: an answer queued before one is not sent, and a run ended before one does not end.
  const refusals = useRef(0);
  // The closing toast's id, for a refusal to turn it into the error toast (pst-1).
  const closing = useRef<number | null>(null);
  const step = steps[at];

  useEffect(() => {
    if (steps.length === 0) onEnd();
  }, [steps.length, onEnd]);
  if (!step || ended) return null;

  /** The run ends: the last answer's toast, with Undo; none when nothing was logged (SB-3). Ends once the answers are saved (ST4b). */
  function end(now: ReadonlyMap<number, Logged> = logged) {
    const last = [...now.keys()].sort((a, b) => b - a)[0];
    const kept = last === undefined ? undefined : now.get(last);
    if (kept) {
      closing.current = swap.show({
        text: closingWords(kept.line),
        onUndo: () =>
          void undoAnswer(db, user, campaignId, kept).then((result) => {
            if (result === null) return;
            const notUndone = whyNotUndone(result);
            onChanged?.();
            if (notUndone) show({ text: notUndone, error: true });
          }),
      });
    }
    if (saving.current === 0) return onEnd();
    const seen = refusals.current;
    setEnded(true);
    void chain.current.then(() => {
      if (refusals.current === seen) onEnd();
    });
  }

  /** A refused answer (pst-1): its sheet back, the answers from it on forgotten, and the error toast in the refusal's words. */
  function refused(from: number, message: string) {
    refusals.current += 1;
    setLogged((was) => new Map([...was].filter(([i]) => i < from)));
    setAt(from);
    setEnded(false);
    if (closing.current !== null) swap.turn(closing.current, { text: message, error: true });
    else show({ text: message, error: true });
    closing.current = null;
  }

  const next = (now: ReadonlyMap<number, Logged> = logged) => (at + 1 < steps.length ? setAt(at + 1) : end(now));

  /** One step's answer (ST4b): the next sheet at once; sent once the answers before it are saved, never after a refusal. */
  function answer(command: string, said: { answer: string | null; distance?: number; unit?: string }, call: () => Promise<CommandResult<EncounterAnswer>>) {
    if (busy.current) return;
    const from = at;
    const seen = refusals.current;
    const line = encounterAnswerLine(command, { answer: said.answer, other_name: otherName, distance: said.distance, unit: said.unit }) ?? '';
    saving.current += 1;
    const saved: Promise<Saved> = chain.current.then(async () => {
      try {
        if (refusals.current !== seen) return null;
        const result = await call();
        if (!result.ok) {
          refused(from, result.message);
          return null;
        }
        onChanged?.();
        // The row the step answers it wrote (FX3-15): its own answer, which Back and the closing toast undo.
        return { on: result.target ?? null };
      } finally {
        saving.current -= 1;
      }
    });
    chain.current = saved;
    const now = new Map(logged).set(from, { command, saved, line, answer: said.answer });
    setLogged(now);
    next(now);
  }

  const base = { campaignId, encounterId, run, otherName };
  const surprise = (value: SurpriseAnswer) => answer(answerSurprise.name, { answer: value }, () => runCommand(registry, db, user, answerSurprise, { ...base, answer: value }));
  const initiative = (value: InitiativeAnswer) => answer(answerInitiative.name, { answer: value }, () => runCommand(registry, db, user, answerInitiative, { ...base, answer: value }));
  const distance = (value: number, unit: string) => answer(answerDistance.name, { answer: null, distance: value, unit }, () => runCommand(registry, db, user, answerDistance, { ...base, distance: value, unit }));
  const reaction = (result: string) => answer(answerReaction.name, { answer: result }, () => runCommand(registry, db, user, answerReaction, { ...base, result }));

  async function back() {
    if (busy.current || at === 0) return;
    const to = at - 1;
    const answered = logged.get(to);
    if (!answered) return setAt(to);
    busy.current = true;
    const undone = await undoAnswer(db, user, campaignId, answered);
    busy.current = false;
    // Refused or not sent: the refusal has already brought its sheet back (ST4b).
    if (undone === null) return;
    const notUndone = whyNotUndone(undone);
    if (notUndone) {
      show({ text: notUndone, error: true });
      return;
    }
    setLogged((was) => {
      const now = new Map(was);
      now.delete(to);
      return now;
    });
    onChanged?.();
    setAt(to);
  }

  /** This run's standing Surprise answer from a step before this one (es-1); none when skipped or still to come. */
  const surprisedAnswer = (): string | null => {
    const earlier = [...logged].filter(([i, l]) => i < at && l.command === answerSurprise.name).sort(([a], [b]) => b - a)[0];
    return earlier?.[1].answer ?? null;
  };

  const before = at > 0 ? steps[at - 1] : undefined;
  // ‹ Back at the foot's left from the second sheet on (es-4), spoken "Back to <step>"; the same handler as before.
  const backButton = before ? (
    <button type="button" className="button-secondary encounter-run__back" aria-label={`Back to ${before.heading || 'An encounter'}`} onClick={() => void back()}>
      <span aria-hidden="true">‹</span> Back
    </button>
  ) : null;
  const words = counterWords(at + 1, steps.length);
  const parts = counterParts(at + 1, steps.length);
  const counter = rules ? (
    <span className="encounter-run__counter">
      <TextLink label={RULES_LINK_NAME} popup className="encounter-run__rules-link" onOpen={() => setReading(true)}>
        {parts.word}
      </TextLink>
      {parts.stage}
    </span>
  ) : undefined;
  return (
    <SheetScope.Provider value={true}>
      <Dialog
        key={at}
        wide
        bookHeading
        label={step.heading || 'An encounter'}
        over={words}
        {...(counter ? { overNode: counter } : {})}
        onClose={() => next()}
        onLeave={() => end()}
      >
        <div className="encounter-run">
          {step.text !== null && (
            <div className="encounter-run__words book-faces">
              <RuleText blocks={blocksOfRead(step.text)} />
            </div>
          )}
          {step.source && <p className="book-source encounter-run__source">{settingSourceLine(step.source)}</p>}
          {step.kind === 'surprise' ? (
            <div className="encounter-run__foot">
              <p className="encounter-run__question">Who is surprised?</p>
              <ButtonRow<SurpriseAnswer>
                answers
                label="Who is surprised?"
                options={[
                  { value: 'party', label: 'Party' },
                  { value: 'others', label: otherName },
                  { value: 'both', label: 'Both' },
                  { value: 'neither', label: 'Neither' },
                ]}
                value={null}
                onChange={surprise}
              />
              <RunFoot back={backButton} />
            </div>
          ) : step.kind === 'initiative' ? (
            <div className="encounter-run__foot">
              <p className="encounter-run__question">Who won?</p>
              <ButtonRow<InitiativeAnswer>
                answers
                label="Who won?"
                options={[
                  { value: 'party', label: 'Party' },
                  { value: 'others', label: otherName },
                  { value: 'tie', label: 'Tie' },
                ]}
                value={null}
                onChange={initiative}
              />
              <RunFoot back={backButton} />
            </div>
          ) : step.kind === 'distance' ? (
            <DistanceAnswer
              key={at}
              opening={distanceAfter(step.distance, surprisedAnswer())}
              typed={typed.get(at) ?? null}
              onType={(text) =>
                setTyped((was) => {
                  // An emptied field is forgotten: the field opens at the run's numbers again (es-1).
                  const now = new Map(was);
                  if (text.trim() === '') now.delete(at);
                  else now.set(at, text);
                  return now;
                })
              }
              back={backButton}
              onNext={(value) => (value === null ? next() : distance(value, step.distance.unit))}
            />
          ) : step.kind === 'actions' && step.reaction ? (
            <ReactionAnswer rows={step.reaction.rows} column={step.modifierColumn} party={party} back={backButton} onPick={reaction} />
          ) : (
            <div className="encounter-run__foot">
              <RunFoot
                back={backButton}
                next={
                  <button type="button" className="button-secondary" onClick={() => next()}>
                    {step.kind === 'actions' ? 'Done' : 'Next'}
                  </button>
                }
              />
            </div>
          )}
        </div>
      </Dialog>
      {reading && rules && <EncounterRulesPopUp db={db} campaignId={campaignId} rules={rules} onClose={() => setReading(false)} />}
    </SheetScope.Provider>
  );
}

/**
 * Actions (enc-7, enc-14; SB-6; 65-6, 65-12 D): "The reaction", the Modifier lines (shown only: words, never a button;
 * the GM applies one by hand, or none), the reaction rows (a row logs its result), and the GM's line that only they see
 * the reaction. With no column named, no Modifier lines; with the party not yet read, they wait.
 */
function ReactionAnswer({ rows, column, party, back, onPick }: { rows: readonly ReactionRow[]; column: string | null; party: EncounterRunProps['party']; back: ReactNode; onPick: (result: string) => void }) {
  const lines = column && party ? reactionModifierLines(party.characters, party.caller, column) : [];
  return (
    <div className={`encounter-run__foot encounter-run__foot--actions${rows.length > PINNED_ROWS ? ' encounter-run__foot--loose' : ''}`}>
      <p className="encounter-run__question">The reaction</p>
      {lines.length > 0 && (
        <ul className="encounter-run__modifiers" aria-label="Reaction modifiers">
          {lines.map((l) => (
            <li key={l.who}>
              <strong>{l.value}</strong>, {l.who}
            </li>
          ))}
        </ul>
      )}
      <ButtonRow
        answers
        reaction
        label="The reaction"
        options={rows.map((r, i) => ({ value: String(i), label: r.result, range: r.range, meaning: r.meaning }))}
        value={null}
        onChange={(i) => onPick(rows[Number(i)]!.result)}
      />
      <GmLine>Only you see the reaction.</GmLine>
      <RunFoot back={back} />
    </div>
  );
}
