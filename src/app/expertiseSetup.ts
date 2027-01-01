// What the Expertise step reads of a class: its points rule, its skills and the scale each one's figure is written on
// (G-208), and the line that says where the skills start and their best (#543). The step itself: ExpertiseStep.tsx.
import { classSkillCodes, pointsRule, pointsToBest, skillDirection, skillFigure, type Direction, type PointsRule } from '../modules/characters/expertise.ts';
import { plainTrimmed as text } from '../modules/library/linkMarks.ts';
import { readWordsOrBlocks } from '../modules/library/ruleText.ts';
import { classSkillScale } from '../modules/library/skillChance.ts';
import { skillOdds } from '../modules/characters/skillOdds.ts';
import { rollDie } from '../modules/library/rolls.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** One class skill as the step shows it. */
export interface ExpertiseSkill {
  code: string;
  name: string;
  /** What the skill does, in the pack's words (the rules set skill's `notes`, else the class's `skills.notes` entry). */
  text: string;
  direction: Direction;
  /** The die and the roll the figure is written for (the skill's own, else the class's). */
  die: unknown;
  rollMode: unknown;
}

/** The class's points rule and its skills, as the step reads them; null when the class has no points in force. */
export interface ExpertiseSetup {
  rule: PointsRule;
  skills: ExpertiseSkill[];
  /** The die drawn beside "Every skill starts at …" (the class's skills' die), when the app draws it and a skill is on it. */
  die: ReturnType<typeof rollDie>;
  /** How that line's figures are written: the class's own die and roll; the first skill's when no skill is on the class's. */
  line: Scale;
}
export type Scale = Pick<ExpertiseSkill, 'direction' | 'die' | 'rollMode'>;

/**
 * The step's setup from the class as the setting reads it (its `byOption` and patches merged in): the rule and each
 * class skill, its name, words and the way its figure is written, in the class's order. Null without points in force.
 */
export function expertiseSetup(klass: Record<string, unknown> | null | undefined, rulesSets: readonly Record<string, unknown>[] = []): ExpertiseSetup | null {
  const rule = pointsRule(klass);
  if (!rule || !klass) return null;
  const codes = classSkillCodes(klass);
  if (codes.length === 0) return null;
  const skills = isRecord(klass.skills) ? klass.skills : {};
  const names = isRecord(skills.names) ? skills.names : {};
  const words = isRecord(skills.notes) ? skills.notes : {};
  const defOf = (code: string) => {
    for (const rules of [...rulesSets].reverse()) {
      const found = (Array.isArray(rules.skills) ? rules.skills : []).find((s) => isRecord(s) && s.id === code);
      if (isRecord(found)) return found;
    }
    return null;
  };
  const read = codes.map((code): ExpertiseSkill => {
    const def = defOf(code);
    return {
      code,
      name: text(def?.name) || text(names[code]) || code,
      text: readWordsOrBlocks(def?.notes).words || readWordsOrBlocks(words[code]).words,
      direction: skillDirection(klass, code, rulesSets),
      // As the Player screen reads it (play.ts skillsOf): a class's own skill on its die in `skills.dice`, if any (F11).
      die: def ? (def.die ?? skills.die) : classSkillScale(skills, code).die,
      rollMode: def?.rollMode ?? skills.rollMode,
    };
  });
  // The class's whole scale (#543): its die with its own roll, never with the first skill's.
  const own: Scale | null = skills.die ? { direction: skills.rollMode === 'equal-or-over' ? 'down' : 'up', die: skills.die, rollMode: skills.rollMode } : null;
  const onOwn = own !== null && read.some((skill) => sameScale(rule, skill, own));
  // `codes` is not empty (checked above), so there is a first skill.
  return { rule, skills: read, die: onOwn ? rollDie(own.die) : null, line: onOwn ? own : read[0]! };
}

/** A skill's figure in the pack's style ("2-in-6", "5+") with this many points on it. */
export function figureWords(rule: PointsRule, skill: Scale, points: number): string {
  return skillOdds(skillFigure(rule, skill.direction, points), skill.die, skill.rollMode).shown;
}

/** Where one skill starts and its best, in the pack's style: { base: "1-in-6", best: "4-in-6" }. */
export const skillBaseAndBest = (rule: PointsRule, skill: Scale) => ({ base: figureWords(rule, skill, 0), best: figureWords(rule, skill, pointsToBest(rule, skill.direction)) });

/** Whether two scales start and end at the same figures. */
const sameScale = (rule: PointsRule, a: Scale, b: Scale) => {
  const [x, y] = [skillBaseAndBest(rule, a), skillBaseAndBest(rule, b)];
  return x.base === y.base && x.best === y.best;
};

/** Where the class's skills start and their best, written the class's way. */
export function baseAndBest(setup: ExpertiseSetup): { base: string; best: string } {
  return skillBaseAndBest(setup.rule, setup.line);
}

/** The skills that start or end at other figures than `baseAndBest` says (a skill on a die of its own). */
const apart = (setup: ExpertiseSetup) => setup.skills.filter((skill) => !sameScale(setup.rule, skill, setup.line));

/**
 * The line over the skills, true of every card (#543): "Every skill starts at 1-in-6; at best 4-in-6."; with a skill on
 * a scale of its own, "Skills start at 1-in-6; at best 4-in-6. Fenlore starts at 1-in-8; at best 4-in-8."
 */
export function startsWords(setup: ExpertiseSetup): string {
  const others = apart(setup);
  const { base, best } = baseAndBest(setup);
  if (others.length === 0) return `Every skill starts at ${base}; at best ${best}.`;
  const groups = new Map<string, string[]>();
  for (const skill of others) {
    const own = skillBaseAndBest(setup.rule, skill);
    const said = `${own.base}; at best ${own.best}.`;
    groups.set(said, [...(groups.get(said) ?? []), skill.name]);
  }
  const named = [...groups].map(([said, names]) => `${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)!} start` : `${names[0]!} starts`} at ${said}`);
  return [`Skills start at ${base}; at best ${best}.`, ...named].join(' ');
}
