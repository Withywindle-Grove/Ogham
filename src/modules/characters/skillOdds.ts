// A skill's value in the pack's own style, and its odds both ways (CS-5a; sr-2). Its own file so the Player screen's
// skills (play.ts) and a skill's breakdown (explain.ts) write a number the same way without importing each other.
import { percent } from '../library/percent.ts';
import { facesOf, type AbilityRoll } from '../library/abilityRoll.ts';
import type { Filled } from '../library/fills.ts';
import { rollDie, type RollSides } from '../library/rolls.ts';
import { plainSides } from '../library/skillChance.ts';

type Value = Filled[string];

const orList = (faces: number[]) => (faces.length === 1 ? String(faces[0]) : `${faces.slice(0, -1).join(', ')} or ${faces[faces.length - 1]}`);

/**
 * A skill value in the pack's style, and its odds both ways (CS-5a; sr-2): a skill rolled `equal-or-over` as its
 * target ("5+", 07), any other skill on a plain die as "1-in-N" ("2-in-6", "1-in-8"; #526), a percentage die ("%",
 * "d%", "d% (…)", "d100") as "87%", a value the pack writes in words ("1-2") as it is. Only a d6 skill has its odds in words.
 */
export function skillOdds(value: Value, die: unknown, rollMode?: unknown): { shown: string; odds: string | null } {
  const dieText = typeof die === 'string' ? die.trim() : '';
  const sides = plainSides(die);
  if (rollMode === 'equal-or-over' && typeof value === 'number') {
    const chance = sides === 6 && value >= 1 && value <= 6 ? `, ${7 - value} in 6` : '';
    return { shown: `${value}+`, odds: `Succeeds on ${value} or more${chance}` };
  }
  const inSix = typeof value === 'string' ? /^(\d+)\s*-?in-?\s*6$/i.exec(value) : null;
  const d6 = sides === 6 && typeof value === 'number' ? value : inSix ? Number(inSix[1]) : null;
  if (d6 !== null && d6 >= 1 && d6 <= 6) {
    const faces = Array.from({ length: d6 }, (_, i) => 7 - d6 + i);
    return { shown: `${d6}-in-6`, odds: `Succeeds on ${orList(faces)}, ${d6} in 6` };
  }
  // Any other plain die, read as the d6 is (ruled 2026-12-03, #526): "1-in-8", "2-in-10"; a d100 stays a percentage.
  if (sides !== null && sides !== 100 && typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= sides) return { shown: `${value}-in-${sides}`, odds: null };
  const chance = (/^d?%/i.test(dieText) || sides === 100) && typeof value === 'number' ? value : typeof value === 'string' && /^\d+%$/.test(value) ? Number(value.slice(0, -1)) : null;
  if (chance !== null) return { shown: percent(chance), odds: `Succeeds on ${chance} or less on d100, ${chance} in 100` };
  const plus = typeof value === 'string' ? /^(\d+)\+$/.exec(value) : null;
  if (plus) return { shown: value as string, odds: `Succeeds on ${plus[1]} or more` };
  return { shown: value === null || value === undefined ? '—' : String(value), odds: null };
}

/** A skill's figure when it is rolled the target or higher on one die (tfs-3): its words and the die for the glyph. */
export interface TargetFigure {
  /** What is heard and measured: "5+ on d6". */
  words: string;
  /** What comes before the glyph: "5+ on". */
  target: string;
  /** What comes after it: "d6". */
  die: string;
  /** The die's sides, for the glyph. */
  sides: RollSides;
  /** Where the glyph sits in `words`: just after "5+ on " (the List row's `valueMarkAt`). */
  markAt: number;
  /**
   * What a screen reader hears: "5 or more on d6" (plf-8; finding 6's walk), for a skill's row and an ability's roll
   * alike (sitting C, F2): the one place a target is put in words.
   */
  said: string;
}

/**
 * The figure of a skill rolled the target or higher on one die (tfs-3, 2026-11-19; plan test-feedback-2026-11-19 row
 * C14): "5+ on", the die's glyph, "d6". `shown` is the skill's value in the pack's style (skillOdds: "5+" for a target)
 * and `sides` the die its chance is read on (Skill.chance). Null for a skill rolled another way ("2-in-6", "35%", a
 * value in words), or on a die the glyph can't draw: that skill keeps the pack's style.
 */
export function targetFigure(shown: string, sides: number | undefined): TargetFigure | null {
  const target = /^(\d+)\+$/.exec(shown.trim());
  const die = sides === undefined ? null : rollDie(`d${sides}`);
  if (!target || die === null) return null;
  const before = `${target[1]}+ on `;
  return { words: `${before}d${die}`, target: before.trimEnd(), die: `d${die}`, sides: die, markAt: before.length, said: `${target[1]} or more on d${die}` };
}

/** A chance as a row's figure: its words, the die's sides for the glyph, where the glyph sits (0: before), what is heard. */
export interface ChanceFigure {
  words: string;
  sides: RollSides;
  /** The List row's `valueMarkAt`: 0 puts the glyph before the words, as "2-in-6" and "35%" have it. */
  markAt: number;
  /** What a screen reader hears: the words, but "5 or more on d6" for "5+ on d6" (plf-8; finding 6's walk). */
  said: string;
}

/**
 * An ability's `roll` as the skill row's figure (plf-8, 2026-11-29; page 53, frame 53-1): the chance in a skill's style
 * (skillOdds: "2-in-6", "35%"; a target, targetFigure: "5+ on d6"), composed from the same two functions the Skills
 * list's rows are drawn from, so every chance on the sheet reads one way.
 */
export function abilityRollFigure(roll: AbilityRoll): ChanceFigure {
  const sides: RollSides = facesOf(roll.die);
  const { shown } = skillOdds(roll.target, roll.die, roll.rollMode);
  const target = targetFigure(shown, sides);
  if (target) return { words: target.words, sides, markAt: target.markAt, said: target.said };
  return { words: shown, sides, markAt: 0, said: shown };
}

/**
 * What a row for an ability says to a screen reader (plf-8; pfb-3): its name, then its roll's chance when it has one
 * ("5 or more on d6"), then the rest of what the row says; the one order for every such row. Where the roll takes the
 * figure's place, the figure is still heard among the rest.
 */
export function saidWithRoll(name: string, roll: AbilityRoll | undefined, rest: readonly string[] = []): string {
  return [name, roll ? abilityRollFigure(roll).said : '', ...rest].filter(Boolean).join(', ');
}
