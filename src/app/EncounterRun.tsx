// The encounter run (the encounter loop, EN3a: docs/specs/encounter-loop.md, "EN3. The run of sheets"; rulings enc-2,
// enc-4, enc-13, enc-20 and enc-22 of docs/design/rulings/encounter-loop-a-2026-12-05.md; redrawn for the new Scene,
// docs/specs/scene-build.md, SB7, #1678: page 97, frames 97-G14 to 97-G18, approved 2026-12-21). Given a waiting
// encounter, the sequence reader's steps and the other side's name, it shows one sheet at a time (centred on a tablet and
// the PC, a sheet from the foot on a phone) and calls the step commands. It keeps where it is; nothing about the run is
// stored but the answers.
//   * The head: the pack's heading in the book's red and one plain ✕, which ends the whole run and keeps the answers given,
//     as Escape, a swipe down and a tap outside do. No step count, no Back (an answer's Undo is in the log), no rules icon.
//   * The pack's words as the frames lay them out (`stepWordsOf`): the roll beside its die, the named pieces in boxes; the
//     source line at the sheet's foot, in cef-6's words.
//   * Surprise (Party, Foes, Both, Neither) and Initiative (Party, Foes, Tie): a tap logs the answer and opens the next
//     sheet. The buttons say "Foes" (the drawn frame); the answer kept and its log line name the other side.
//   * At the tap (ST4b, #1238; pst-1): an answer opens the next sheet (or, last, ends the run) before the database
//     answers; answers are sent in order. A refusal brings its sheet back with the error toast; later answers are not sent.
//   * Distance (EncounterDistance.tsx) and Reaction (EncounterReaction.tsx) have files of their own. With no reaction table,
//     the words and one plain Done.
//   * Any other step (a kind the app doesn't know) is its words and one plain Next, which logs nothing.
//   * On a phone the answers are pinned at the sheet's foot and the words scroll above them; more than six reaction rows
//     scroll with the words.
//   * The end of a run: no toast (notices-for-the-gm, "An encounter run"; page 92, 92-3b): each answer's Undo is in the
//     log. A refusal after the run ends keeps its error toast (a late error, page 92 part 2).
import { useEffect, useRef, useState } from 'react';
import { runCommand, type CommandResult, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { answerDistance, answerInitiative, answerReaction, answerSurprise, type EncounterAnswer, type InitiativeAnswer, type SurpriseAnswer } from '../modules/expedition/encounterSteps.ts';
import { distanceAfter, type EncounterStep } from '../modules/expedition/encounterSequence.ts';
import { stepWordsOf, type StepWords } from '../modules/expedition/encounterStepWords.ts';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { ButtonRow } from '../ui/parts.tsx';
import { RuleText } from '../ui/RuleText.tsx';
import { settingSourceLine } from '../ui/SpreadReader.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { DistanceAnswer } from './EncounterDistance.tsx';
import { KindredOrClass, NamedBox, PartyUnread, ReactionAnswer, ReactionModifiers, type ReactionParty } from './EncounterReaction.tsx';
import { RollLine } from './EncounterRollLine.tsx';
import { registry } from './services.ts';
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
  /** The party for the sheets' modifiers (SB-6, #2599); null or left out while not yet read: they wait, the rows do not. 'unread' when it can't be. */
  party?: ReactionParty | null | 'unread';
  /** Reads the party again after it couldn't be. */
  onReadParty?: () => void;
}

/** One answer logged in this run, at the tap (ST4b): the command, and the answer (Surprise's, for the Distance sheet's number; es-1). */
interface Logged {
  command: string;
  answer: string | null;
}

export function EncounterRun({ db, user, campaignId, encounterId, run, steps, otherName, onEnd, onChanged, party: read = null, onReadParty }: EncounterRunProps) {
  const show = useToast();
  const party = read === 'unread' ? null : read;
  const [at, setAt] = useState(0);
  // The run ended while an answer was still saving (ST4b): no sheet shows; it ends once the answers are saved.
  const [ended, setEnded] = useState(false);
  // Which steps of this run logged an answer, by their place in the run.
  const [logged, setLogged] = useState<ReadonlyMap<number, Logged>>(new Map());
  // The answers' saves, in order (ST4b): each is sent once the one before it is answered.
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const saving = useRef(0);
  // Counts the refusals: an answer queued before one is not sent, and a run ended before one does not end.
  const refusals = useRef(0);
  const step = steps[at];

  useEffect(() => {
    if (steps.length === 0) onEnd();
  }, [steps.length, onEnd]);
  if (!step || ended) return null;

  /** The run ends, with no toast (92-3b): the answers' Undo is in the log. Ends once the answers are saved (ST4b). */
  function end() {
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
    show({ text: message, error: true });
  }

  const next = () => (at + 1 < steps.length ? setAt(at + 1) : end());

  /** One step's answer (ST4b): the next sheet at once; sent once the answers before it are saved, never after a refusal. */
  function answer(command: string, said: { answer: string | null }, call: () => Promise<CommandResult<EncounterAnswer>>) {
    const from = at;
    const seen = refusals.current;
    saving.current += 1;
    chain.current = chain.current.then(async () => {
      try {
        if (refusals.current !== seen) return;
        const result = await call();
        if (!result.ok) return refused(from, result.message);
        onChanged?.();
      } finally {
        saving.current -= 1;
      }
    });
    setLogged(new Map(logged).set(from, { command, answer: said.answer }));
    next();
  }

  const base = { campaignId, encounterId, run, otherName };
  const surprise = (value: SurpriseAnswer) => answer(answerSurprise.name, { answer: value }, () => runCommand(registry, db, user, answerSurprise, { ...base, answer: value }));
  const initiative = (value: InitiativeAnswer) => answer(answerInitiative.name, { answer: value }, () => runCommand(registry, db, user, answerInitiative, { ...base, answer: value }));
  const distance = (value: number, unit: string) => answer(answerDistance.name, { answer: null }, () => runCommand(registry, db, user, answerDistance, { ...base, distance: value, unit }));
  const reaction = (result: string) => answer(answerReaction.name, { answer: result }, () => runCommand(registry, db, user, answerReaction, { ...base, result }));

  /** This run's standing Surprise answer from a step before this one (es-1); none when still to come. */
  const surprisedAnswer = (): string | null => {
    const earlier = [...logged].filter(([i, l]) => i < at && l.command === answerSurprise.name).sort(([a], [b]) => b - a)[0];
    return earlier?.[1].answer ?? null;
  };

  const words = stepWordsOf(step.text);
  const plain = (label: string) => (
    <button type="button" className="button-secondary encounter-run__plain" onClick={() => next()}>
      {label}
    </button>
  );
  const answers = () => {
    switch (step.kind) {
      case 'surprise':
        return (
          <ButtonRow<SurpriseAnswer>
            answers
            label="Who is surprised?"
            options={[
              { value: 'party', label: 'Party' },
              { value: 'others', label: FOES },
              { value: 'both', label: 'Both' },
              { value: 'neither', label: 'Neither' },
            ]}
            value={null}
            onChange={surprise}
          />
        );
      case 'initiative':
        return (
          <ButtonRow<InitiativeAnswer>
            answers
            label="Who won?"
            options={[
              { value: 'party', label: 'Party' },
              { value: 'others', label: FOES },
              { value: 'tie', label: 'Tie' },
            ]}
            value={null}
            onChange={initiative}
          />
        );
      case 'actions':
        return step.reaction ? <ReactionAnswer rows={step.reaction.rows} onPick={reaction} /> : plain('Done');
      default:
        return plain('Next');
    }
  };
  // With the modifiers shown, the step's words past the roll stand in their pop-up (97-G17, 97-G18).
  const modifiers = step.kind === 'actions' && step.reaction && step.modifierColumn && party ? { party, column: step.modifierColumn } : null;
  const bonusSheet = step.kind === 'actions' ? 'reaction' : step.kind === 'surprise' || step.kind === 'initiative' ? step.kind : null;
  const loose = step.kind === 'actions' && (step.reaction?.rows.length ?? 0) > PINNED_ROWS;
  return (
    <SheetScope.Provider value={true}>
      <Dialog key={at} wide label={step.heading || 'An encounter'} onClose={end} onLeave={end}>
        <div className="encounter-run book-faces">
          {step.kind === 'distance' ? (
            <DistanceAnswer step={step} words={words} opening={distanceAfter(step.distance, surprisedAnswer())} onNext={(value) => (value === null ? next() : distance(value, step.distance.unit))} />
          ) : (
            <>
              <StepWordsPart words={modifiers ? { roll: words.roll, rest: [], named: null } : words} boxed={step.kind === 'surprise'} />
              {modifiers && <ReactionModifiers {...modifiers} words={words.rest} source={step.source} />}
              {read === 'unread' && bonusSheet && <PartyUnread onRetry={() => onReadParty?.()} />}
              {party && bonusSheet && <KindredOrClass party={party} sheet={bonusSheet} />}
              <div className={`encounter-run__foot${loose ? ' encounter-run__foot--loose' : ''}`}>{answers()}</div>
            </>
          )}
          {step.source && <p className="book-source encounter-run__source">{settingSourceLine(step.source)}</p>}
        </div>
      </Dialog>
    </SheetScope.Provider>
  );
}

/** The other side on the answers, whoever they are (97-G14, 97-G16). */
const FOES = 'Foes';

/** Up to this many reaction rows are pinned at a phone's sheet foot; more scroll with the words (enc-14, 65-12). */
const PINNED_ROWS = 6;

/** The pack's words over the answers: `boxed`, the roll in a box over the rest (Surprise; #2358); else plain over it, the named pieces in boxes (97-G16). */
function StepWordsPart({ words, boxed }: { words: StepWords; boxed: boolean }) {
  const { roll, rest, named } = words;
  const rollLine = roll !== null && <RollLine>{roll}</RollLine>;
  if (boxed && rollLine && rest.length > 0) {
    return (
      <>
        <div className="encounter-run__box">{rollLine}</div>
        <RuleText blocks={rest} />
      </>
    );
  }
  return (
    <>
      {rollLine}
      {named ? (
        <div className="encounter-run__boxes">
          {named.map((piece) => (
            <NamedBox key={piece.name} {...piece} />
          ))}
        </div>
      ) : (
        rest.length > 0 && <RuleText blocks={rest} />
      )}
    </>
  );
}
