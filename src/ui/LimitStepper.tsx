import { useBlockedSheet } from './BlockedSheet.tsx';
import { tappedButton } from './onScreen.ts';
import { Chip, Stepper } from './parts.tsx';

/** What the pop-up says at a limit: the limit, then why or what to do instead (left out when the limit is the whole reason). */
export interface LimitWords {
  title: string;
  why?: string;
}

/**
 * The stepper that says why it stops (#1474; hard rule 10): `Stepper` with a pop-up from the tapped button at each
 * limit (`atLeast` for − at the lowest, `atMost` for + at the highest). For a caller with no other use of a tap at a
 * limit; one that has (a line in the sheet, a refusal of its own) uses `Stepper` and its `onLimit`.
 */
export function LimitStepper({ label, value, min, max, onChange, atLeast, atMost, figure }: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  atLeast: LimitWords;
  atMost: LimitWords;
  /** `Stepper`'s figure: "5 min" in place of the count. */
  figure?: string;
}) {
  const blocked = useBlockedSheet();
  const explain = (side: 'min' | 'max') => {
    // A count already past a limit (the stack shrank on another device) comes back to it; there is a change to make.
    if (value < min || value > max) return onChange(side === 'min' ? min : max);
    const words = side === 'min' ? atLeast : atMost;
    blocked.explain(words.title, words.why ?? '', tappedButton());
  };
  return (
    <>
      <Stepper label={label} value={value} min={min} max={max} onChange={onChange} onLimit={explain} {...(figure === undefined ? {} : { figure })} />
      {blocked.sheet}
    </>
  );
}

/** How many, for Give, Drop, Move and Sell: a stepper starting at the whole stack, plus "All N". `none`: how to take none, at −'s limit. */
export function HowMany({ of, value, onChange, none = 'To keep them all, close this.' }: { of: number; value: number; onChange: (value: number) => void; none?: string }) {
  return (
    <div className="how-many">
      <LimitStepper
        label="how many"
        value={value}
        min={1}
        max={of}
        onChange={onChange}
        atLeast={{ title: '1 at least.', why: none }}
        atMost={{ title: `${of} at most.`, why: "That's the whole stack." }}
      />
      <Chip onClick={() => onChange(of)}>All {of}</Chip>
    </div>
  );
}
