// The encounter run's Distance sheet (EncounterRun.tsx; the encounter loop, EN3b, enc-23; encounter steps, es-1; scene-build
// SB7, #1678: page 97, frame 97-G15, approved 2026-12-21).
import { useState, type FormEvent } from 'react';
import type { DistanceOpening, EncounterStep } from '../modules/expedition/encounterSequence.ts';
import type { StepWords } from '../modules/expedition/encounterStepWords.ts';
import { useAverageField, AverageStepper } from '../ui/creation.tsx';
import { Icon } from '../ui/icons.tsx';
import { RuleText } from '../ui/RuleText.tsx';
import { RollLine } from './EncounterRollLine.tsx';

/** What the minus at 0 says (06, Stepper: a step at the limit stays tappable and says why). */
export const DISTANCE_AT_ZERO = "The distance can't go under 0.";

/**
 * The roll for the way the party explores now, said from the mode's own dice, so the pack's words for the other ways do
 * not show; the surprised roll in a box at the left; the stepper, opening at the roll's average and stepping by its
 * multiplier; and Set distance, the sheet's one accent (Enter too). With no roll the app reads, the pack's own words, the
 * field empty and the unit after it. `onNext` gets the number to log, or null for an emptied field: the next sheet, nothing
 * logged. A number that isn't whole goes to the command, whose refusal says why. After someone is surprised (`opening`,
 * es-1) the field opens at the surprised roll's average.
 */
export function DistanceAnswer({ step, words, opening, onNext }: { step: Extract<EncounterStep, { kind: 'distance' }>; words: StepWords; opening: DistanceOpening; onNext: (value: number | null) => void }) {
  const field = useAverageField({ average: opening.average ?? 0, step: opening.step, text: opening.average === null ? '' : String(opening.average), touched: false });
  const [atZero, setAtZero] = useState(false);
  const { unit } = opening;
  const { roll, whenSurprised } = step.rolls;
  const set = (text: string) => {
    setAtZero(false);
    field.onChange(text);
  };
  const stepBy = (by: 1 | -1) => {
    const now = field.value ?? opening.average ?? 0;
    if (by < 0 && now <= 0) return setAtZero(true);
    set(String(Math.max(0, now + by * opening.step)));
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const text = field.text.trim();
    onNext(text === '' ? null : Number(text));
  };
  const answer = (
    <form className="encounter-run__foot encounter-run__distance" onSubmit={submit}>
      {roll && <RollLine>{`Roll ${roll} ${unit}`}</RollLine>}
      <div className="encounter-run__stepper">
        <AverageStepper id="encounter-distance" label={`Distance in ${unit}`} text={field.text} touched={field.touched || opening.average === null} untouchedLine={atZero ? DISTANCE_AT_ZERO : ''} caption={atZero ? DISTANCE_AT_ZERO : ''} onChange={set} onStep={stepBy} wide />
        {!roll && <span>{unit}</span>}
      </div>
      <button type="submit" className="button-primary encounter-run__set">
        <Icon name="check-mark" size={20} />
        Set distance
      </button>
    </form>
  );
  return (
    <>
      {!roll && words.roll && <RollLine>{words.roll}</RollLine>}
      {!roll && words.rest.length > 0 && <RuleText blocks={words.rest} />}
      {whenSurprised ? (
        <div className="encounter-run__beside">
          <div className="encounter-run__box encounter-run__box--middle">
            <strong>If surprised</strong>
            <RollLine>{`Roll ${whenSurprised} ${unit} instead.`}</RollLine>
          </div>
          {answer}
        </div>
      ) : (
        answer
      )}
    </>
  );
}
