// An ability's roll on its row and in its pop-up (ruled 2026-11-29, plf-8, plf-9; page 53, frames 53-1 and 53-2,
// approved 2026-11-29 with findings 1, 4 and 6; sitting B's pfb-2, pfb-3). The pack's `roll` on an ability (07, plf-5)
// reads as the skill row's own figure, composed from the List row's value (`RowValue`) and the Skills list's own words
// (`abilityRollFigure`, `abilityRollLine`); nothing here rolls a die.
import type { ReactNode } from 'react';
import './AbilityRoll.css';
import './bookFaces.css';
import { abilityRollFigure } from '../modules/characters/skillOdds.ts';
import type { AbilityRoll } from '../modules/library/abilityRoll.ts';
import { abilityRollLine } from '../modules/library/rolls.ts';
import { DieGlyph, RollRow } from './dice.tsx';
import { RowValue } from './parts.tsx';

/**
 * A List row's value props for an ability's roll (`ListRow`'s `value`, `valueLead`, `valueMarkAt`): the chance in the
 * skill's style with the die's 16 px glyph before it ("2-in-6", "35%") or inside it ("5+ on d6"), as a Skills row has it.
 */
export function rollRowValue(roll: AbilityRoll): { value: string; valueLead: ReactNode; valueMarkAt: number } {
  const figure = abilityRollFigure(roll);
  return { value: figure.words, valueLead: <DieGlyph die={figure.sides} size={16} />, valueMarkAt: figure.markAt };
}

/** What a row's spoken name carries after the ability's name: "2-in-6", "35%", "5 or more on d6" (plf-8). */
export const rollSaid = (roll: AbilityRoll): string => abilityRollFigure(roll).said;

/**
 * The figure alone, where a row's own place doesn't hold it: at the end of a Pinned block's second line, and of the
 * plain row with Use (finding 4, pfb-2), and in the Roll line. Heard as `rollSaid` ("5 or more on d6").
 */
export function RollFigure({ roll }: { roll: AbilityRoll }) {
  const { value, valueLead, valueMarkAt } = rollRowValue(roll);
  return <RowValue figure value={value} lead={valueLead} markAt={valueMarkAt} said={rollSaid(roll)} />;
}

/**
 * A row's second line with the figure at its end (finding 4, frame 53-1; pfb-2): the Pinned block's, and the plain row
 * with Use's, "N of M left, back each <refill>" at the left, wrapping, and the figure at the right, whole, in ink.
 */
export function RollSubLine({ roll, children }: { roll: AbilityRoll; children: ReactNode }) {
  return (
    <span className="roll-sub">
      <span className="roll-sub__words">{children}</span>
      <RollFigure roll={roll} />
    </span>
  );
}

/**
 * The Roll line's words (frame 53-2): the figure, then how to read the die in the Skills list's words ("Roll d6: 2 or
 * lower succeeds."), in a Roll row of the heading variant with no second glyph, so the words sit where the Roll row
 * guard allows them. Inside an entry it is the value of its "Roll" heading (`EntryPanel`'s `content`).
 */
export function AbilityRollWords({ roll }: { roll: AbilityRoll }) {
  return (
    <div className="ability-roll">
      <RollFigure roll={roll} />
      <RollRow die={null} heading>
        {abilityRollLine(roll).words}
      </RollRow>
    </div>
  );
}

/** The Roll line's own class, on the line itself: the one book line whose "Roll" label the Roll row guard lets pass. */
export const ABILITY_ROLL_LINE = 'ability-roll-line';

/**
 * The Roll line on its own, a labelled book line (the `book-line--part` variant: the label, then a part as its value),
 * as the Expertise line of a skill's pop-up is: "Roll", then its words. For a pop-up that isn't an entry (the Pinned
 * block's own, with its dots), after the ability's words; an entry in the book format draws the same line itself.
 */
export function AbilityRollLine({ roll }: { roll: AbilityRoll }) {
  return (
    <div className={`book-line book-line--part ${ABILITY_ROLL_LINE}`}>
      <span className="book-label">Roll</span>
      <AbilityRollWords roll={roll} />
    </div>
  );
}
