// A character's figure for a rule's action (G-315; scene-build SB8, SB17; pts-4, pts-5; #1744), worked out from the sheet
// and the pack, read only: nothing is rolled and nothing is kept. The one place it is worked out: the GM's table of the
// party's figures (app/PartyFigures.tsx) reads it, and a player's own chances beside a rule (app/OwnChances.tsx, #1691).
//   - An action that names a skill has the figure of the character's Skills list (skillsOf), never a second one.
//   - One with a chance of its own is read as a rules set's skill is (`skillFigure`), then with its score's column: a
//     modifier column is added; a value column or a chance in words ("2-in-6") counts where it is the better.
//   - With the score's row not known there is no figure, rather than a guess.
import { isUnreadChance, skillFigure, type BestFill, type Filled, type SkillFrom } from '../library/fills.ts';
import { abilityColumnOf, actionScale, type RuleAction } from '../library/ruleActions.ts';
import { isOtherFaces, lowFaces, onScale, successChance, type SkillChance } from '../library/skillChance.ts';
import { signed } from './explain.ts';
import { columnKinds } from './modifierColumns.ts';
import { everySkill, skillOdds, skillsOf } from './play.ts';
import { withTyped, type TypedFigures } from './typedFigures.ts';

/** What the figures are read from: a character as `characterFigures` (app/fromSetting.ts) works them out. */
export interface ActionCharacter {
  level: number;
  classRef: string | null;
  /** The race whose chances count: null when the class replaces its traits (`chanceRaceRef`, cs-4). */
  raceRef: string | null;
  klass: Record<string, unknown> | null;
  race: Record<string, unknown> | null;
  filled: Filled;
  /** What is typed over them in Edit (#1846). */
  typed?: TypedFigures;
  bests: Readonly<Record<string, BestFill>>;
  /** The picked trait whose chance a skill has, by the skill's id (`skillTraits`, #2662). */
  skillTraits?: Readonly<Record<string, string>>;
}

export interface ActionFigure {
  /** The faces that succeed ("1–2", or the pack's own run, "5-6"), a target ("5+"), a percentage ("35%"), or the pack's own words. */
  shown: string;
  /** What a screen reader hears: "1 to 2", "5 or more". */
  said: string;
  /** The die it is read on, as its sides; null for a chance in words. */
  sides: number | null;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** A chance as the table writes it; `packed` is the same figure in the pack's style (skillOdds). Null for no chance at all. */
function figureOf(chance: SkillChance | null, packed: string): ActionFigure | null {
  if (!chance) return packed === '—' ? null : { shown: packed, said: packed, sides: null };
  const { hits, sides } = chance;
  if (hits === 0) return null;
  if (sides === 100) return { shown: packed, said: packed, sides };
  const target = /^(\d+)\+$/.exec(packed);
  if (target) return { shown: packed, said: `${target[1]} or more`, sides };
  // A run of faces is the pack's own, high or low, as the skill's pop-up says it; only "N in M" is the low faces (#1891).
  const run = /^(\d+)\s*[-–]\s*(\d+)$/.exec(packed);
  if (run) return { shown: packed, said: hits === 1 ? run[1]! : `${run[1]} to ${run[2]}`, sides };
  return { shown: lowFaces(hits), said: hits === 1 ? '1' : `1 to ${hits}`, sides };
}

/** What a figure comes from, beyond the chance everyone has: the score it reads and what that adds (null: it is the figure). */
interface Origin {
  from: SkillFrom | null;
  /** The class's own skill that counted, by its name. */
  classSkill: string | null;
  score: { key: string; adds: number | null } | null;
}

const EVERYONES: Origin = { from: null, classSkill: null, score: null };

/** An action's own chance for a character, on its own scale; `unread` where it can't be told: the score's row not known, or a chance the pack writes that this scale can't read. */
function ownValue(own: Record<string, unknown>, character: ActionCharacter, rulesSets: readonly Record<string, unknown>[]): { value: number | null; unread: boolean; origin: Origin } {
  const { value, best, from, unread } = skillFigure(own, character, withTyped(character.filled, character.typed));
  const classSkill = best?.classSkills.find((s) => s.code === best.classCounted)?.name ?? null;
  const origin: Origin = { from: classSkill ? null : from, classSkill, score: null };
  const ability = abilityColumnOf(own);
  if (!ability) return { value, unread, origin };
  const row = character.filled[`abilityModifiers.${ability.from}`];
  if (!isRecord(row)) return { value: null, unread: true, origin };
  const cell = row[ability.column];
  // The score has a figure of its own that this scale can't name: none is shown, rather than the base in its place.
  if (isOtherFaces(cell, actionScale(own))) return { value: null, unread: true, origin };
  const lowerIsBetter = own.rollMode === 'equal-or-over';
  if (typeof cell === 'number' && columnKinds(rulesSets)[ability.column] !== 'value') {
    return { value: value === null ? null : lowerIsBetter ? value - cell : value + cell, unread, origin: { ...origin, score: cell === 0 ? null : { key: ability.from, adds: cell } } };
  }
  const chance = typeof cell === 'string' ? successChance(cell, actionScale(own)) : null;
  const byScore = typeof cell === 'number' ? cell : chance && onScale(chance, actionScale(own));
  if (byScore === null && value === null) return { value, unread: unread || isUnreadChance(cell), origin };
  if (byScore === null || (value !== null && (lowerIsBetter ? value <= byScore : value >= byScore))) return { value, unread: false, origin };
  return { value: byScore, unread: false, origin: { ...EVERYONES, score: { key: ability.from, adds: null } } };
}

/** The figure, why there is none, and what it comes from. */
interface FigureRead {
  figure: ActionFigure | null;
  /** No chance at all: `skill` for the want of the skill it names. Null with a figure, or where nobody can say. */
  cannot: 'skill' | 'nought' | null;
  origin: Origin;
}

function readFigure(action: RuleAction, character: ActionCharacter, rulesSets: readonly Record<string, unknown>[]): FigureRead {
  if (action.own) {
    const scale = actionScale(action.own);
    const { value, unread, origin } = ownValue(action.own, character, rulesSets);
    const chance = value === null ? null : successChance(Math.max(0, value), scale);
    // Written again from the chance, so a bonus never takes a figure past its die.
    const kept = chance && onScale(chance, scale);
    const figure = kept === null ? null : figureOf(chance, skillOdds(kept, scale.die, scale.rollMode).shown);
    return { figure, cannot: !unread && (value === null || chance?.hits === 0) ? 'nought' : null, origin };
  }
  const skills = skillsOf(character.filled, character.klass, {}, rulesSets, { race: character.race, raceRef: character.raceRef, bests: character.bests, ...(character.skillTraits ? { traits: character.skillTraits } : {}), ...(character.typed ? { typed: character.typed } : {}) });
  const skill = everySkill(skills).find((s) => s.code === action.skill);
  if (!skill) return { figure: null, cannot: 'skill', origin: EVERYONES };
  const figure = figureOf(skill.chance, skill.shown);
  const listed = Object.assign({}, ...rulesSets) as { skills?: unknown };
  const def = skill.group === 'everyone' && Array.isArray(listed.skills) ? listed.skills.find((s: unknown): s is Record<string, unknown> => isRecord(s) && s.id === skill.code) : undefined;
  // A figure typed in Edit comes from nobody's rules.
  if (skill.given !== undefined) return { figure, cannot: !figure && skill.chance?.hits === 0 ? 'nought' : null, origin: EVERYONES };
  const classSkill = skill.fromClass?.name ?? null;
  // The picked trait first: the figures read below already have its number, so it would be said to be the class's.
  const trait = skill.fromTraits?.find((t) => t.when === undefined)?.name;
  const from = classSkill ? null : trait !== undefined ? { trait } : def ? skillFigure(def, character, character.filled).from : 'class';
  return { figure, cannot: !figure && skill.chance?.hits === 0 ? 'nought' : null, origin: { from, classSkill, score: null } };
}

/** A character's figure for an action; null for none (they can't, or the pack doesn't say). */
export const actionFigure = (action: RuleAction, character: ActionCharacter, rulesSets: readonly Record<string, unknown>[]): ActionFigure | null => readFigure(action, character, rulesSets).figure;

/** One action as its own player reads it (97-P35): the figure, or that they cannot, and what makes it theirs. */
export interface OwnChance {
  action: RuleAction;
  figure: ActionFigure | null;
  /** They have no chance at all; without it and without a figure, nobody can say (a score not known). */
  cannot: boolean;
  /** What changes it, in the pack's words: a class's skill, the class, the kindred, "Might +1"; empty for everyone's chance. */
  why: string[];
}

const nameOf = (data: Record<string, unknown> | null) => (data && typeof data.name === 'string' ? data.name.trim() : '');

/**
 * A character's own chances at a rule's actions, in the pack's order, by the same reading as the party's figures. Empty
 * when nothing can be said of any: the rule then shows its words alone. `abilityName`: a score's name on the sheet.
 */
export function ownChances(actions: readonly RuleAction[], character: ActionCharacter, rulesSets: readonly Record<string, unknown>[], abilityName: (key: string) => string): OwnChance[] {
  const rows = actions.map((action): OwnChance => {
    const { figure, cannot, origin } = readFigure(action, character, rulesSets);
    if (cannot === 'skill') return { action, figure, cannot: true, why: ['Needs the skill'] };
    const { from, classSkill, score } = origin;
    const giver = from === 'race' ? nameOf(character.race) : from === 'class' ? nameOf(character.klass) : (from?.trait ?? '');
    const why = [classSkill ?? giver, score ? `${abilityName(score.key)}${score.adds === null ? '' : ` ${signed(score.adds)}`}` : ''];
    return { action, figure, cannot: cannot !== null, why: figure || cannot ? why.filter(Boolean) : [] };
  });
  return rows.some((r) => r.figure || r.cannot) ? rows : [];
}

/** One action's row: its figures in the characters' order. */
export interface FigureRow {
  action: RuleAction;
  figures: (ActionFigure | null)[];
}

/** The rows rolled on one die, in the pack's order. */
export interface FigureGroup {
  sides: number | null;
  rows: FigureRow[];
}

/**
 * The party's figures for a rule's actions, the rows of one die together, the first action's die first. Empty when no
 * character has a figure for any of them: the rule then shows its words alone. Nothing says whose figure is the best.
 */
export function figureTable(actions: readonly RuleAction[], characters: readonly ActionCharacter[], rulesSets: readonly Record<string, unknown>[]): FigureGroup[] {
  const groups: FigureGroup[] = [];
  let any = false;
  for (const action of actions) {
    const figures = characters.map((c) => actionFigure(action, c, rulesSets));
    any ||= figures.some((f) => f !== null);
    const own = action.own ? successChance(1, { die: action.own.die })?.sides : undefined;
    const sides = own ?? figures.find((f) => f !== null && f.sides !== null)?.sides ?? null;
    const group = groups.find((g) => g.sides === sides);
    if (group) group.rows.push({ action, figures });
    else groups.push({ sides, rows: [{ action, figures }] });
  }
  return any ? groups : [];
}
