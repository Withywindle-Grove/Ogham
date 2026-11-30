// The rule line in a heading's row (sv-3, ps-7, pf-20; plan dec-13 row C5; frames P1 and P2 of december/14, approved
// ps-9 2026-11-14): a section's heading at the left and, in the same row at the right, the rule for the roll its tiles
// are read with, the die's glyph and one line ("Roll d20: your save's number or higher succeeds."). Where the row is
// too narrow the line wraps under the heading, above the tiles. A setting with no such roll shows the heading alone.
// The line is built from the rules set's `rolls` (library/rolls.ts) and from nothing else: this part only draws it.
// One part, hosted by whichever section owns the heading (the Player screen's Saves and Scores, the full sheet's); the
// line itself is the Roll row's heading variant, so every roll the app asks for stays in a Roll row.
// The line may end with an ⓘ (l5b-6; frames 42-29 and 42-28's third picture of december/42, approved 2026-11-25): the
// Saves line's, opening the general rule. The line and its ⓘ wrap as one: beside the heading where the row has room,
// on their own row under it where it hasn't (1024 px), the ⓘ kept at the line's end when the line itself wraps (375 px).
import type { ReactNode } from 'react';
import type { RollLine } from '../modules/library/rolls.ts';
import { RollRow } from './dice.tsx';
import { InfoButton } from './parts.tsx';
import './RuleHeading.css';

/**
 * A heading's row with its rule line. `heading` is the section's own heading element (its level, id and class stay
 * the host's, so a screen reader's outline doesn't change); `line` the rule, or null for the heading alone; `info` an
 * ⓘ at the line's end ("About <label>"), drawn only with a line.
 */
export function RuleHeading({ heading, line, info = null }: { heading: ReactNode; line: RollLine | null; info?: { label: string; onOpen: () => void } | null }) {
  if (!line) return <>{heading}</>;
  const rollRow = (
    <RollRow die={line.sides} heading>
      {line.words}
    </RollRow>
  );
  return (
    <div className="rule-heading">
      {heading}
      {info ? (
        <span className="rule-heading__line">
          {rollRow}
          <InfoButton label={info.label} onOpen={info.onOpen} />
        </span>
      ) : (
        rollRow
      )}
    </div>
  );
}
