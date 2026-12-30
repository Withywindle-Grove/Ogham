// A rule's actions (G-315; scene-build SB8, SB17; #1744; 07 "A rule's actions"): what a pack says beside a rule's words
// so that the app can show a character's figure for it. One optional field, `actions`, on a GM reference panel or on one
// of its entries. An action either names a skill the sheet already has (`skill`), or carries its own chance in the shape
// of a rules set's skill (`die`, `rollMode`, `default`, `fill`), with one more source: `fill.ability`, a column of the
// ability modifier table. The figure itself is worked out in characters/actionFigures.ts. The app and the pack checker
// (scripts/pack-rule-actions.mjs) read the field here. What can't be read is left out and named, never guessed. Pure.
import { plainSides, type SkillScale } from './skillChance.ts';

export interface RuleAction {
  name: string;
  /** A symbol's name as the pack gives it; the screen shows none it doesn't know. */
  icon: string | null;
  /** The skill whose figure it is: a rules set skill's id or a class skill's code; null with a chance of its own. */
  skill: string | null;
  /** Its own chance, as written: `die`, `rollMode`, `default`, `fill`; null with a skill. */
  own: Record<string, unknown> | null;
}

export interface RuleActionsRead {
  actions: RuleAction[];
  /** What was left out or can't be read, one line each. */
  notes: string[];
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const words = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const isDie = (die: unknown) => plainSides(die) !== null || words(die) === '%';

/** The score and the column `fill.ability` names, or null. */
export function abilityColumnOf(own: Record<string, unknown>): { from: string; column: string } | null {
  const ability = isRecord(own.fill) ? own.fill.ability : undefined;
  if (!isRecord(ability)) return null;
  const [from, column] = [words(ability.from), words(ability.column)];
  return from && column ? { from, column } : null;
}

/** The scale an action's own chance is on. */
export const actionScale = (own: Record<string, unknown>): SkillScale => ({ die: own.die, rollMode: own.rollMode });

/** The `actions` of a panel or an entry, in the pack's order. */
export function readRuleActions(raw: unknown): RuleActionsRead {
  if (raw === undefined) return { actions: [], notes: [] };
  if (!Array.isArray(raw)) return { actions: [], notes: ['actions should be a list; none is read.'] };
  const notes: string[] = [];
  const actions = raw.flatMap((item: unknown, i): RuleAction[] => {
    const name = isRecord(item) ? words(item.name) : '';
    if (!isRecord(item) || !name) {
      notes.push(`action #${i + 1} has no name; left out.`);
      return [];
    }
    const say = (what: string) => notes.push(`action "${name}" ${what}`);
    const icon = words(item.icon) || null;
    const skill = words(item.skill);
    if (skill) {
      if (item.die !== undefined || item.default !== undefined || item.fill !== undefined) say('names a skill, so its own die, default and fill are not read.');
      return [{ name, icon, skill, own: null }];
    }
    if (!isDie(item.die)) {
      say('needs a skill, or a die ("d6" or "%"); left out.');
      return [];
    }
    if (item.rollMode !== undefined && item.rollMode !== 'x-in-6' && item.rollMode !== 'equal-or-over') say(`has the rollMode ${JSON.stringify(item.rollMode)}, which the app doesn't know; it is read as a chance from 1 up.`);
    if (isRecord(item.fill) && item.fill.ability !== undefined && !abilityColumnOf(item)) say('has a fill.ability without its from (a score) and column; it counts for nothing.');
    if (item.default === undefined && !(isRecord(item.fill) && Object.keys(item.fill).length > 0)) say('has a die and no default or fill, so nobody has a figure for it.');
    const { die, rollMode, default: base, fill } = item;
    return [{ name, icon, skill: null, own: { die, ...(rollMode !== undefined ? { rollMode } : {}), ...(base !== undefined ? { default: base } : {}), ...(fill !== undefined ? { fill } : {}) } }];
  });
  return { actions, notes };
}
