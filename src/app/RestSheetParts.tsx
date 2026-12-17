// The parts Memorise (MP-3 #991) and Pray (MP-4) share (loop 9b; page 84, frames 84-C1, 84-C2, 84-D1, 84-P2; 06, "Memorise
// sheet, and the rest sheet parts"): the rule Notice, a level's head, a spell's stepper row with its two ways, and the
// foot. Each at the larger reading size (mt-35).
import type { ReactNode } from 'react';
import './RestSheetParts.css';
import { ButtonRow, ListRow, Stepper, WarningLine } from '../ui/parts.tsx';

/**
 * The rule Notice (mt-38 finding 1; 84-C1, 84-C2): the Notice look, a full box with no side bar, at the larger reading
 * size (mt-35). `warning`: its edge in the warning colour, its first line the warning sign and words (84-C2).
 */
export function RestRuleNotice({ warning, children }: { warning?: string; children: ReactNode }) {
  return (
    <div className={warning ? 'rest-notice rest-notice--warning' : 'rest-notice'} role="note">
      {warning && (
        <p className="rest-notice__warning">
          <WarningLine>{warning}</WarningLine>
        </p>
      )}
      <p className="rest-notice__words">{children}</p>
    </div>
  );
}

/** A level's head (84-C1): its title in small capitals over a hair rule, then its line ("3 a day. 3 chosen"). */
export function RestLevelHead({ title, line }: { title: string; line: string }) {
  return (
    <>
      <h3 className="rest-level__title">{title}</h3>
      <p className="rest-level__line">{line}</p>
    </>
  );
}

/**
 * One spell's row (84-C1, 84-P2): its name and facts (a tap opens the spell), the Stepper at the right (− count +; both
 * ends stay tappable and say why, hard rule 10), and, for a spell whose way is chosen here, the two-way choice under its
 * facts (the two-sided switch, its name and its reversed name). A long name wraps beside the stepper (story 60).
 */
export function RestStepRow({
  name,
  line,
  count,
  max,
  onMore,
  onFewer,
  onOpen,
  way,
}: {
  name: string;
  line: string;
  count: number;
  /** The most the stepper offers: + at it says why (`onMore` explains). */
  max: number;
  onMore: () => void;
  onFewer: () => void;
  onOpen: () => void;
  /** The two ways (84-C1): the names, the way chosen (null when the copies differ), and the change. Null: no choice. */
  way: { normal: string; reversed: string; value: 'normal' | 'reversed' | null; onChange: (way: 'normal' | 'reversed') => void } | null;
}) {
  const row = (
    <ListRow
      title={count > 0 ? <b className="prepare__chosen">{name}</b> : name}
      {...(line ? { sub: line } : {})}
      openLabel={[name, line].filter(Boolean).join(', ')}
      onOpen={onOpen}
      control={
        <Stepper
          label={name}
          value={count}
          min={0}
          max={max}
          onChange={(n) => (n > count ? onMore() : onFewer())}
          onLimit={(side) => (side === 'max' ? onMore() : onFewer())}
        />
      }
    />
  );
  if (!way) return row;
  return (
    <div className="rest-step rest-step--way">
      {row}
      <div className="rest-step__way">
        <ButtonRow
          label={`${name}: which way`}
          sides
          options={[
            { value: 'normal', label: way.normal },
            { value: 'reversed', label: way.reversed },
          ]}
          value={way.value}
          onChange={way.onChange}
        />
      </div>
    </div>
  );
}

/**
 * The foot (84-C1, 84-C2): the rule link at the left ("Rules: Memorising spells ›"), the buttons at the right, one
 * height (mt-18). On a phone the link takes its own line above them.
 */
export function RestSheetFoot({ rules, children }: { rules: { label: string; onOpen: () => void } | null; children: ReactNode }) {
  return (
    <div className="dialog__actions rest-foot">
      {rules && (
        <button type="button" className="button-quiet rest-foot__rules" aria-haspopup="dialog" onClick={rules.onOpen}>
          {rules.label} ›
        </button>
      )}
      {children}
    </div>
  );
}
