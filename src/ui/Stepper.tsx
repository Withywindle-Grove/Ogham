// − and + (std-9, prt-3; page 105, 105-4 and 105-4P; #2323): one pill, the number between the two. `Stepper` counts,
// `TypedStepper` takes typing too; a control with names or a use of its own (the hit points box, a spell's count) puts
// `PillStep`s in a `.stepper` itself, so every − and + has the one look of Stepper.css.
import { useRef, type ReactNode, type Ref } from 'react';
import { Icon } from './icons.tsx';
import './Stepper.css';

/** One end of the pill: − or +, 56 px wide, never narrower beside a long number. Never greyed: at a limit the tap says why. */
export function PillStep({ sign, label, onClick, size = 20, ref }: {
  sign: 'minus' | 'plus';
  /** The spoken name ("More torches"). */
  label: string;
  onClick: () => void;
  size?: 20 | 24;
  ref?: Ref<HTMLButtonElement>;
}) {
  return (
    <button ref={ref} type="button" className="stepper__step" aria-label={label} onClick={onClick}>
      <Icon name={sign} size={size} />
    </button>
  );
}

/**
 * − N +, whole numbers between min and max; the number is tabular so it doesn't jitter. A step past a limit stays
 * tappable (never greyed): at a limit it never calls `onChange` (#1474), and `onLimit` (bq3-4; required) says why (`LimitStepper` does it for a caller with no form of its own).
 * Variant **figure stepper** (G-208, ex-3): `figure` shows what the count makes in the
 * middle (a skill's figure in its pack's style, "2-in-6", "5+") in place of the count itself; the count still steps.
 * Variant **changed** (#1844; page 99, 99-P28, P29): `was`, the figure before, struck through, and the new one in the accent.
 */
export function Stepper({ label, value, min, max, onChange, onLimit, figure, was, fromPlus = false }: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  /** A step tapped at the limit ('min' or 'max'): the caller says why (hard rule 10). */
  onLimit: (side: 'min' | 'max') => void;
  /** The figure variant: the words shown between − and + in place of the count. */
  figure?: string;
  /** The changed variant: the figure before this one. */
  was?: string;
  /** Variant "From a plus" (100-P21): at 0 it is a round + alone, "Add <label>"; the count and − come with the first tap. */
  fromPlus?: boolean;
}) {
  const plus = useRef<HTMLButtonElement>(null);
  const alone = fromPlus && value === 0;
  const step = (by: number) => {
    if (by < 0 && value <= min) return onLimit('min');
    if (by > 0 && value >= max) return onLimit('max');
    const next = Math.min(max, Math.max(min, value + by));
    // The − goes with the last one: the focus stays on the row, on its +.
    if (fromPlus && next === 0) plus.current?.focus({ preventScroll: true });
    onChange(next);
  };
  let shown: ReactNode = figure ?? value;
  if (was !== undefined)
    shown = (
      <>
        <s className="stepper__was">
          <span className="visually-hidden">was </span>
          {was}
        </s>{' '}
        <span className="stepper__now">{figure ?? value}</span>
      </>
    );
  return (
    <div className={`stepper${figure === undefined ? '' : ' stepper--figure'}${alone ? ' stepper--alone' : ''}`} role="group" aria-label={label}>
      {!alone && (
        <>
          <PillStep sign="minus" label={`Less ${label}`} onClick={() => step(-1)} />
          <output className="stepper__value" aria-live="polite">
            {shown}
          </output>
        </>
      )}
      <PillStep ref={plus} sign="plus" label={`${alone ? 'Add' : 'More'} ${label}`} onClick={() => step(1)} />
    </div>
  );
}

/**
 * The typed stepper (cw-11): − [number] + where the number is a field that can be typed into as
 * well as stepped (a score, starting coin, an age). The words stay the caller's: `value` is the text in the box,
 * `onChange` gets what was typed, `onStep` a tap on − or + (the caller decides the limits and says why at one, never
 * greyed). `label` names the field and the buttons for a screen reader ("Lower Muscle", "Raise Muscle").
 */
export function TypedStepper({
  id,
  label,
  value,
  onChange,
  onStep,
  placeholder,
  wide = false,
  describedBy,
  average = false,
  stepLabel = label,
}: {
  id?: string;
  label: string;
  /** The id of the hint or caption that goes with the box, read out with it (follow-up E). */
  describedBy?: string;
  value: string;
  onChange: (text: string) => void;
  onStep: (by: 1 | -1) => void;
  placeholder?: string;
  /** A wider box for a number of four digits or more (starting coin). */
  wide?: boolean;
  /** The average stepper's untouched look (final drafts A5): the number in the lighter weight, muted. */
  average?: boolean;
  /** What − and + say they lower and raise, where the box's own name is long ("the roll"). */
  stepLabel?: string;
}) {
  return (
    // No group name of its own: the box already carries `label`, and a second element named the same would make
    // "the field labelled Muscle" ambiguous (the caller's tile or row names the group).
    <span className="stepper typed-stepper">
      <PillStep sign="minus" label={`Lower ${stepLabel}`} onClick={() => onStep(-1)} />
      <input
        id={id}
        className={`stepper__value typed-stepper__input${wide ? ' typed-stepper__input--wide' : ''}${average ? ' typed-stepper__input--average' : ''}`}
        inputMode="numeric"
        autoComplete="off"
        aria-label={label}
        aria-describedby={describedBy}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <PillStep sign="plus" label={`Raise ${stepLabel}`} onClick={() => onStep(1)} />
    </span>
  );
}
