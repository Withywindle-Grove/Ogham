// The encounter run (the encounter loop, EN3a: docs/specs/encounter-loop.md, "EN3. The run of sheets"; rulings enc-2,
// enc-4, enc-13, enc-20 and enc-22 of docs/design/rulings/encounter-loop-a-2026-12-05.md; page 65, frames 65-3, 65-5,
// 65-10, 65-12 A and C, 65-13 A, approved 2026-12-05). Given a waiting encounter, the sequence reader's steps and the
// other side's name, it shows one sheet at a time, the Wide pop-up (centred on a tablet and the PC, a sheet from the
// foot on a phone), and calls the step commands. It keeps where it is; nothing about the run is stored but the answers.
//   * The head: the counter over the pack's heading; the ✕ skips the step (nothing logged, the
//     next sheet; on the last, the run ends); from the second sheet, Close's step back variant "‹ Back". The counter
//     reads "An encounter, 1 of 4": words rule 11 keeps out the frame's middle dot (a ⚑).
//   * The pack's words in the book's layout, with their source line; then the app's question and the answers, a Button
//     row of answers (the vertical list where a name doesn't fit). No answer has the accent.
//   * Surprise ("Who is surprised?" Party · <name> · Both · Neither) and Initiative ("Who won?" Party · <name> · Tie):
//     a tap logs the answer and opens the next sheet; a refusal leaves the sheet open with the reason.
//   * Any other step (a kind the app doesn't know; Distance and Actions until EN3b builds their sheets) is its words and
//     one plain Next, which logs nothing.
//   * Back undoes the line of the step it returns to with the built Undo (no new command); to a skipped step it undoes
//     nothing. Escape, a swipe down or a tap outside end the run, the answers so far kept.
import { useEffect, useRef, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest } from '../core/undo.ts';
import { answerInitiative, answerSurprise, type InitiativeAnswer, type SurpriseAnswer } from '../modules/expedition/encounterSteps.ts';
import type { EncounterStep } from '../modules/expedition/encounterSequence.ts';
import { blocksOfRead } from '../modules/expedition/placeRules.ts';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { ButtonRow, SourceLine } from '../ui/parts.tsx';
import { RuleText } from '../ui/RuleText.tsx';
import { useToast } from '../ui/ToastHost.tsx';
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
}

/** The words of the source line under the pack's words (06, the book format): "From your setting: Fen Rules, p. 41". */
export const sourceWords = (source: string): string => `From your setting: ${source}`;

/**
 * The counter over the heading: "An encounter, 1 of 4". Page 65 draws "An encounter · 1 of 4"; words rule 11 (no middle
 * dot, 06) keeps the dot out, so a comma stands in its place until Francis rules (⚑ in EN3a's pr-text).
 */
export const counterWords = (n: number, of: number): string => `An encounter, ${n} of ${of}`;

/** The command a step's answer runs, by kind; none for a step of words. */
const COMMAND_OF = { surprise: answerSurprise.name, initiative: answerInitiative.name } as const;

export function EncounterRun({ db, user, campaignId, encounterId, run, steps, otherName, onEnd, onChanged }: EncounterRunProps) {
  const show = useToast();
  const [at, setAt] = useState(0);
  // Which steps of this run logged an answer, by their place in the run, with the command that logged it (for Back).
  const [logged, setLogged] = useState<ReadonlyMap<number, string>>(new Map());
  const busy = useRef(false);
  const step = steps[at];

  useEffect(() => {
    if (steps.length === 0) onEnd();
  }, [steps.length, onEnd]);
  if (!step) return null;

  const next = () => (at + 1 < steps.length ? setAt(at + 1) : onEnd());

  async function answer(kind: 'surprise' | 'initiative', value: string) {
    if (busy.current) return;
    busy.current = true;
    const base = { campaignId, encounterId, run, otherName };
    const result =
      kind === 'surprise'
        ? await runCommand(registry, db, user, answerSurprise, { ...base, answer: value as SurpriseAnswer })
        : await runCommand(registry, db, user, answerInitiative, { ...base, answer: value as InitiativeAnswer });
    busy.current = false;
    if (!result.ok) {
      show({ text: result.message, error: true });
      return;
    }
    setLogged((was) => new Map(was).set(at, COMMAND_OF[kind]));
    onChanged?.();
    next();
  }

  async function back() {
    if (busy.current || at === 0) return;
    const to = at - 1;
    const command = logged.get(to);
    if (!command) return setAt(to);
    busy.current = true;
    const notUndone = whyNotUndone(await undoLatest(registry, db, user, campaignId, command));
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
  return (
    <SheetScope.Provider value={true}>
      <Dialog
        key={at}
        wide
        label={step.heading || 'An encounter'}
        over={counterWords(at + 1, steps.length)}
        onClose={next}
        onLeave={onEnd}
        {...(before ? { onBack: () => void back(), backTo: before.heading || 'An encounter' } : {})}
      >
        <div className="encounter-run">
          {step.text !== null && <RuleText blocks={blocksOfRead(step.text)} />}
          {step.source && <SourceLine>{sourceWords(step.source)}</SourceLine>}
          {step.kind === 'surprise' ? (
            <>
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
                onChange={(v) => void answer('surprise', v)}
              />
            </>
          ) : step.kind === 'initiative' ? (
            <>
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
                onChange={(v) => void answer('initiative', v)}
              />
            </>
          ) : (
            <div className="dialog__actions">
              <button type="button" className="button-secondary" onClick={next}>
                Next
              </button>
            </div>
          )}
        </div>
      </Dialog>
    </SheetScope.Provider>
  );
}
