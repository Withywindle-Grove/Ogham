// The encounter run (the encounter loop, EN3a: docs/specs/encounter-loop.md, "EN3. The run of sheets"; rulings enc-2,
// enc-4, enc-13, enc-20 and enc-22 of docs/design/rulings/encounter-loop-a-2026-12-05.md; page 65, frames 65-3, 65-5,
// 65-10, 65-12 A and C, 65-13 A, approved 2026-12-05). Given a waiting encounter, the sequence reader's steps and the
// other side's name, it shows one sheet at a time, the Wide pop-up (centred on a tablet and the PC, a sheet from the
// foot on a phone), and calls the step commands. It keeps where it is; nothing about the run is stored but the answers.
//   * The head (encounter steps, ET3: docs/specs/encounter-steps.md, ES2; es-3, es-4; page 78, 78-1, 78-5 A, 78-P1,
//     approved 2026-12-09): the counter "Encounter, stage 1 of 4" alone at its left, over the pack's heading and the ✕,
//     which skips the step (nothing logged, the next sheet; on the last, the run ends). "Encounter" is a Link in text
//     to the setting's encounter rules when it has any (`rules`), else plain words. The rules open over the sheet in the
//     Spread pages (78-3, 78-P3), titled "Encounters", with their source line and Got it; Got it, ✕ or Escape bring back
//     the same sheet, focus on the link, nothing answered.
//   * ‹ Back is a plain button at the foot's left from the second sheet on (es-4), Next at its right where the sheet has
//     one; the first sheet has none.
//   * The pack's words in the book format (cef-1 to cef-11), with their source line in cef-6's words ("From your
//     setting's rules: Fen Rules, p. 41."); then the app's question and the answers, a Button row of answers (the
//     vertical list where a name doesn't fit). No answer has the accent.
//   * Surprise ("Who is surprised?" Party · <name> · Both · Neither) and Initiative ("Who won?" Party · <name> · Tie):
//     a tap logs the answer and opens the next sheet; a refusal leaves the sheet open with the reason.
//   * Distance (EN3b; 65-4, 65-12 B): "How far apart?", the Average stepper opening at the roll's average and stepping by
//     its multiplier, the unit after it, the quiet line until touched, and Next, the sheet's one accent, logging the
//     number shown (Enter too); Next on an emptied field is the ✕; the minus at 0 says why under the field.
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
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { runCommand, type CommandResult, type CurrentUser } from '../core/commands.ts';
import { encounterAnswerLine } from '../core/events.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest } from '../core/undo.ts';
import { answerDistance, answerInitiative, answerReaction, answerSurprise, type EncounterAnswer, type InitiativeAnswer, type SurpriseAnswer } from '../modules/expedition/encounterSteps.ts';
import type { DistanceNumbers, EncounterStep, ReactionRow } from '../modules/expedition/encounterSequence.ts';
import { reactionModifierLines, type ReactionCharacter } from '../modules/expedition/encounterModifiers.ts';
import { blocksOfRead } from '../modules/expedition/placeRules.ts';
import type { EncounterRules } from '../modules/library/encounterRules.ts';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { useAverageField, AverageStepper } from '../ui/creation.tsx';
import { GmLine } from '../ui/GmLine.tsx';
import { TextLink } from '../ui/LinkInText.tsx';
import { ButtonRow } from '../ui/parts.tsx';
import { RuleText } from '../ui/RuleText.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { EncounterRulesPopUp } from './EncounterRulesPopUp.tsx';
import { registry } from './services.ts';
import { whyNotUndone } from './undoWords.ts';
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

/** The quiet line under the distance while it is the average (enc-23, 65-4). */
export const DISTANCE_AVERAGE_LINE = 'The average of the roll. Set it to what was rolled.';

/** What the minus at 0 says (06, Stepper: a step at the limit stays tappable and says why). */
export const DISTANCE_AT_ZERO = "The distance can't go under 0.";

/** The run's closing toast (SB-3): an answer's line less the other side's name in brackets ("The reaction was Neutral."). */
export const closingWords = (line: string): string => line.replace(/ \([^()]*\)\.$/, '.');

/** The words of the source line under the pack's words (cef-6): "From your setting’s rules: Fen Rules, p. 41." */
export const sourceWords = (source: string): string => `From your setting’s rules: ${source}${/[.!?]$/.test(source) ? '' : '.'}`;

/** The counter over the heading (es-3; 78-1): "Encounter, stage 1 of 4", the number of steps this run shows. */
export const counterWords = (n: number, of: number): string => `Encounter, stage ${n} of ${of}`;

/** The rules link's name (es-3, user story 14). */
export const RULES_LINK_NAME = 'Encounter: read the encounter rules';

/** One answer logged in this run: the command that logged it and its record's id (what Back and the toast's Undo undo), and its line's words. */
interface Logged {
  command: string;
  id: string;
  line: string;
}

/** Undoes one answer's own line (not the GM's newest of its kind, which may be another card's: review of #647, F4). */
const undoAnswer = (db: Db, user: CurrentUser, campaignId: string, answer: Logged) => undoLatest(registry, db, user, campaignId, answer.command, { table: 'encounter_answers', id: answer.id });

export function EncounterRun({ db, user, campaignId, encounterId, run, steps, otherName, onEnd, onChanged, party = null, rules = null }: EncounterRunProps) {
  const show = useToast();
  const [at, setAt] = useState(0);
  // The setting's encounter rules open over the sheet (es-3); closing them leaves the sheet as it was.
  const [reading, setReading] = useState(false);
  // Which steps of this run logged an answer, by their place in the run (for Back and the closing toast).
  const [logged, setLogged] = useState<ReadonlyMap<number, Logged>>(new Map());
  const busy = useRef(false);
  const step = steps[at];

  useEffect(() => {
    if (steps.length === 0) onEnd();
  }, [steps.length, onEnd]);
  if (!step) return null;

  /** The run ends: the toast for the last answer still standing in it, with Undo; none when nothing was logged (SB-3). */
  function end(now: ReadonlyMap<number, Logged> = logged) {
    const last = [...now.keys()].sort((a, b) => b - a)[0];
    const kept = last === undefined ? undefined : now.get(last);
    if (kept) {
      show({
        text: closingWords(kept.line),
        onUndo: () =>
          void undoAnswer(db, user, campaignId, kept).then((result) => {
            const notUndone = whyNotUndone(result);
            onChanged?.();
            if (notUndone) show({ text: notUndone, error: true });
          }),
      });
    }
    onEnd();
  }

  const next = (now: ReadonlyMap<number, Logged> = logged) => (at + 1 < steps.length ? setAt(at + 1) : end(now));

  /** Runs one step's command; logged, the next sheet; refused, the sheet stays with the reason. */
  async function answer(command: string, call: () => Promise<CommandResult<EncounterAnswer>>) {
    if (busy.current) return;
    busy.current = true;
    const result = await call();
    busy.current = false;
    if (!result.ok) {
      show({ text: result.message, error: true });
      return;
    }
    const a = result.value;
    const line = encounterAnswerLine(command, { answer: a.answer, other_name: a.otherName, distance: a.distance, unit: a.unit }) ?? '';
    const now = new Map(logged).set(at, { command, id: a.id, line });
    setLogged(now);
    onChanged?.();
    next(now);
  }

  const base = { campaignId, encounterId, run, otherName };
  const surprise = (value: SurpriseAnswer) => void answer(answerSurprise.name, () => runCommand(registry, db, user, answerSurprise, { ...base, answer: value }));
  const initiative = (value: InitiativeAnswer) => void answer(answerInitiative.name, () => runCommand(registry, db, user, answerInitiative, { ...base, answer: value }));
  const distance = (value: number, unit: string) => void answer(answerDistance.name, () => runCommand(registry, db, user, answerDistance, { ...base, distance: value, unit }));
  const reaction = (result: string) => void answer(answerReaction.name, () => runCommand(registry, db, user, answerReaction, { ...base, result }));

  async function back() {
    if (busy.current || at === 0) return;
    const to = at - 1;
    const answered = logged.get(to);
    if (!answered) return setAt(to);
    busy.current = true;
    const notUndone = whyNotUndone(await undoAnswer(db, user, campaignId, answered));
    busy.current = false;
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

  const before = at > 0 ? steps[at - 1] : undefined;
  // ‹ Back at the foot's left from the second sheet on (es-4), spoken "Back to <step>"; the same handler as before.
  const backButton = before ? (
    <button type="button" className="button-secondary encounter-run__back" aria-label={`Back to ${before.heading || 'An encounter'}`} onClick={() => void back()}>
      <span aria-hidden="true">‹</span> Back
    </button>
  ) : null;
  const words = counterWords(at + 1, steps.length);
  const counter = rules ? (
    <span className="encounter-run__counter">
      <TextLink label={RULES_LINK_NAME} popup className="encounter-run__rules-link" onOpen={() => setReading(true)}>
        Encounter
      </TextLink>
      {words.slice('Encounter'.length)}
    </span>
  ) : undefined;
  return (
    <SheetScope.Provider value={true}>
      <Dialog
        key={at}
        wide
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
          {step.source && <p className="book-source encounter-run__source">{sourceWords(step.source)}</p>}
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
            <DistanceAnswer key={at} numbers={step.distance} back={backButton} onNext={(value) => (value === null ? next() : distance(value, step.distance.unit))} />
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
 * The foot of a run's sheet (es-4; 78-2): ‹ Back at its left from the second sheet on, Next (or Done) at its right where
 * the sheet has one, over a hair rule. With neither, nothing.
 */
function RunFoot({ back, next }: { back: ReactNode; next?: ReactNode }) {
  if (!back && !next) return null;
  return (
    <div className="encounter-run__step-foot">
      {back}
      {next}
    </div>
  );
}

/**
 * Distance (enc-23; 65-4, 65-12 B): the Average stepper opening at the roll's average (empty with no roll the app
 * reads), stepping by its multiplier, the unit after it, and Next, the sheet's one accent. Enter is Next. `onNext` gets
 * the number to log, or null for an emptied field (Next is then the ✕: nothing logged). A number that isn't whole goes
 * to the command, whose refusal says why.
 */
function DistanceAnswer({ numbers, back, onNext }: { numbers: DistanceNumbers; back: ReactNode; onNext: (value: number | null) => void }) {
  const field = useAverageField({ average: numbers.average ?? 0, step: numbers.step, text: numbers.average === null ? '' : String(numbers.average) });
  const [atZero, setAtZero] = useState(false);
  const step = (by: 1 | -1) => {
    const now = field.value ?? numbers.average ?? 0;
    if (by < 0 && now <= 0) return setAtZero(true);
    setAtZero(false);
    field.onChange(String(Math.max(0, now + by * numbers.step)));
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const text = field.text.trim();
    onNext(text === '' ? null : Number(text));
  };
  const quiet = atZero ? DISTANCE_AT_ZERO : field.touched || numbers.average === null ? '' : DISTANCE_AVERAGE_LINE;
  return (
    <form className="encounter-run__foot" onSubmit={submit}>
      <p className="encounter-run__question">How far apart?</p>
      <div className="encounter-run__distance">
        <AverageStepper
          id="encounter-distance"
          label={`Distance in ${numbers.unit}`}
          text={field.text}
          touched={field.touched}
          caption={atZero ? DISTANCE_AT_ZERO : ''}
          untouchedLine={quiet}
          onChange={(text) => {
            setAtZero(false);
            field.onChange(text);
          }}
          onStep={step}
          wide
        />
        <span className="encounter-run__unit">{numbers.unit}</span>
      </div>
      <RunFoot
        back={back}
        next={
          <button type="submit" className="button-primary encounter-run__next">
            Next
          </button>
        }
      />
    </form>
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
