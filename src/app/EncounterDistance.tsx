// The encounter run's Distance sheet and the foot every run sheet shares (EncounterRun.tsx; the encounter loop, EN3b,
// enc-23, 65-4, 65-12 B; encounter steps, es-1 and es-4, 78-2, 78-P2, approved 2026-12-09). EncounterRun.tsx draws
// them; they live here to keep that file under the line cap (cs-10).
import { useState, type FormEvent, type ReactNode } from 'react';
import type { DistanceOpening } from '../modules/expedition/encounterSequence.ts';
import { useAverageField, AverageStepper } from '../ui/creation.tsx';

/** The quiet line under the distance while it is the average (enc-23, 65-4). */
export const DISTANCE_AVERAGE_LINE = 'The average of the roll. Set it to what was rolled.';

/** The quiet line while it is the surprised roll's average (es-1; 78-2). */
export const DISTANCE_SURPRISED_LINE = 'The average of the roll when someone is surprised. Set it to what was rolled.';

/** What the minus at 0 says (06, Stepper: a step at the limit stays tappable and says why). */
export const DISTANCE_AT_ZERO = "The distance can't go under 0.";

/**
 * The foot of a run's sheet (es-4; 78-2): ‹ Back at its left from the second sheet on, Next (or Done) at its right where
 * the sheet has one, over a hair rule. With neither, nothing.
 */
export function RunFoot({ back, next }: { back: ReactNode; next?: ReactNode }) {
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
 * to the command, whose refusal says why. `opening` is the run's numbers (es-1: the surprised roll's after someone is
 * surprised, with its own quiet line); `typed`, what the GM set here earlier in the run, opens touched in their place.
 */
export function DistanceAnswer({ opening, typed, onType, back, onNext }: { opening: DistanceOpening; typed: string | null; onType: (text: string) => void; back: ReactNode; onNext: (value: number | null) => void }) {
  const field = useAverageField({ average: opening.average ?? 0, step: opening.step, text: typed ?? (opening.average === null ? '' : String(opening.average)), touched: typed !== null });
  const [atZero, setAtZero] = useState(false);
  const set = (text: string) => {
    field.onChange(text);
    onType(text);
  };
  const step = (by: 1 | -1) => {
    const now = field.value ?? opening.average ?? 0;
    if (by < 0 && now <= 0) return setAtZero(true);
    setAtZero(false);
    set(String(Math.max(0, now + by * opening.step)));
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const text = field.text.trim();
    onNext(text === '' ? null : Number(text));
  };
  const quiet = atZero ? DISTANCE_AT_ZERO : field.touched || opening.average === null ? '' : opening.surprisedRoll ? DISTANCE_SURPRISED_LINE : DISTANCE_AVERAGE_LINE;
  return (
    <form className="encounter-run__foot" onSubmit={submit}>
      <p className="encounter-run__question">How far apart?</p>
      <div className="encounter-run__distance">
        <AverageStepper
          id="encounter-distance"
          label={`Distance in ${opening.unit}`}
          text={field.text}
          touched={field.touched}
          caption={atZero ? DISTANCE_AT_ZERO : ''}
          untouchedLine={quiet}
          onChange={(text) => {
            setAtZero(false);
            set(text);
          }}
          onStep={step}
          wide
        />
        <span className="encounter-run__unit">{opening.unit}</span>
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

