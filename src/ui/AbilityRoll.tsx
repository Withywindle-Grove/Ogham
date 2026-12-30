// An ability's roll on its row and in its pop-up (ruled 2026-11-29, plf-8, plf-9; page 53, frames 53-1 and 53-2,
// approved 2026-11-29 with findings 1, 4 and 6; sitting B's pfb-2, pfb-3). The pack's `roll` on an ability (07, plf-5)
// reads as the skill row's own figure, composed from the List row's value (`RowValue`) and the Skills list's own words
// (`abilityRollFigure`, `abilityRollLine`); nothing here rolls a die.
import type { ReactNode } from 'react';
import './AbilityRoll.css';
import './bookFaces.css';
import { abilityRollFigure, rollWhen } from '../modules/characters/skillOdds.ts';
import type { AbilityRoll } from '../modules/library/abilityRoll.ts';
import { abilityRollLine } from '../modules/library/rolls.ts';
import { DieGlyph, RollRow } from './dice.tsx';
import { RowValue } from './parts.tsx';

/**
 * A List row's value props for an ability's roll (`ListRow`'s `value`, `valueLead`, `valueMarkAt`): the chance in the
 * skill's style with the die's 16 px glyph before it ("2-in-6", "35%") or inside it ("5+ on 1d6"), as a Skills row has it.
 */
export function rollRowValue(roll: AbilityRoll): { value: string; valueLead: ReactNode; valueMarkAt: number } {
  const figure = abilityRollFigure(roll);
  return { value: figure.words, valueLead: <DieGlyph die={figure.sides} size={16} />, valueMarkAt: figure.markAt };
}

/**
 * The figure alone, where a row's own place doesn't hold it: on the name's line of a trait with uses, after its embers
 * (Francis, 2026-12-17, option B; once the end of a second line, pfb-2), and in the Roll line. Heard as the figure's `said` ("5 or more on d6").
 * A roll that holds in one situation says it after the figure, "when wading" (#2555).
 */
export function RollFigure({ roll }: { roll: AbilityRoll }) {
  const { value, valueLead, valueMarkAt } = rollRowValue(roll);
  const figure = <RowValue figure value={value} lead={valueLead} markAt={valueMarkAt} said={abilityRollFigure(roll).said} />;
  return roll.when ? (
    <span>
      {figure} {rollWhen(roll)}
    </span>
  ) : (
    figure
  );
}

/**
 * The Roll line's words (frame 53-2): the figure, then how to read the die in the Skills list's words ("Roll d6: 2 or
 * lower succeeds."), in a Roll row of the heading variant with no second glyph, so the words sit where the Roll row
 * guard allows them. Inside an entry it is the value of its "Roll" heading (`EntryPanel`'s `content`).
 */
export function AbilityRollWords({ roll }: { roll: AbilityRoll }) {
  return (
    <div className={roll.when ? 'ability-roll ability-roll--when' : 'ability-roll'}>
      <RollFigure roll={roll} />
      <RollRow die={null} heading>
        {abilityRollLine(roll).words}
      </RollRow>
    </div>
  );
}

/** The Roll line's own class, on the line itself: the one book line whose "Roll" label the Roll row guard lets pass. */
export const ABILITY_ROLL_LINE = 'ability-roll-line';
