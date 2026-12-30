// A check's figure as the roll it is (Francis, 29 Dec 2026; #2532): "6+ on", the die's glyph, "1d6". One of the pack's
// own form keeps it, the glyph before it ("2-in-6"), and a d100's is its percent, with no glyph but on an ability's page
// (`percentDice`, #2555). `short` leaves the glyph and "6+" of a target, where the whole roll has no room; `checkSaid` is what is heard for both.
import type { SkillChance } from '../modules/library/skillChance.ts';
import { targetFigure } from '../modules/characters/skillOdds.ts';
import { DieGlyph, isDieSize } from './dice.tsx';
import './CheckFigure.css';

/** What a screen reader hears of a check: "6 or more on d6", "2-in-6", "35%". */
export const checkSaid = (shown: string, chance: SkillChance | null) => targetFigure(shown, chance?.sides)?.said ?? shown;

/** `shown` and `chance` as a skill has them (`skillsOf`); `size` is the glyph's, in px; `percentDice` draws a percent's two dice before it. */
export function CheckFigure({ shown, chance, size = 20, short = false, percentDice = false }: { shown: string; chance: SkillChance | null; size?: number; short?: boolean; percentDice?: boolean }) {
  const target = targetFigure(shown, chance?.sides);
  const sides = chance?.sides;
  const glyph = sides !== undefined && (sides !== 100 || percentDice) && isDieSize(sides) ? <DieGlyph die={sides} size={size} /> : null;
  const said = target ? { role: 'img', 'aria-label': target.said } : {};
  // With no glyph (a d100's target) the short form would name no die.
  if (!target || (short && glyph)) {
    return (
      <span className="check-figure" {...said}>
        {glyph}
        <b>{shown}</b>
      </span>
    );
  }
  return (
    <span className="check-figure" {...said}>
      <b>{shown}</b> on {glyph}
      {target.die}
    </span>
  );
}
