// The `skillTargets` that hold only in a situation (#2101, #2532; docs/07): which number counts, who gives it, and its words. Pure.
import { skillOdds } from '../characters/skillOdds.ts';
import { classSkillScale, type SkillScale } from './skillChance.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const whole = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);

/** A skill's target that holds only in a situation: { value: 5, when: "foraging" }. */
export interface TargetAtTimes {
  value: number;
  when: string;
}

export type Targets = Readonly<Record<string, readonly TargetAtTimes[]>>;

/** The die and roll mode a skill's numbers are read on, by the skill's id. */
export type SituationScale = (id: string) => SkillScale;

/** The die and roll mode of a skill everyone has: its own, else the class's. */
export function everyonesScale(skill: Record<string, unknown>, klass: Record<string, unknown> | null): SkillScale {
  const skills = isRecord(klass?.skills) ? klass.skills : {};
  return { die: skill.die ?? skills.die, rollMode: skill.rollMode ?? skills.rollMode };
}

/** The scale each skill is read on, as the Skills list reads it (play.ts skillsOf): the rules set's skill, else the class's. */
export function situationScale(rules: readonly Record<string, unknown>[], klass: Record<string, unknown> | null): SituationScale {
  const listed = (Object.assign({}, ...rules) as Record<string, unknown>).skills;
  return (id) => {
    const def = (Array.isArray(listed) ? listed : []).filter(isRecord).find((s) => s.id === id);
    return def ? everyonesScale(def, klass) : classSkillScale(klass?.skills, id);
  };
}

/**
 * The skill targets that hold only in a situation, by the skill's id, from each `skillTargets` in order: a kindred's,
 * and a class's (#2532; 07). A plain number is no such target. For one skill in one situation (the same `when`, capitals
 * aside) only the number with the better chance counts (Francis, 29 Dec 2026): both are on the skill's one die, so the
 * lower number where it is rolled `equal-or-over`, else the higher. On a tie, the first.
 */
export function skillTargetsAtTimes(scaleOf: SituationScale, ...from: readonly (Record<string, unknown> | null)[]): Record<string, TargetAtTimes[]> {
  const out: Record<string, TargetAtTimes[]> = {};
  for (const entry of from) {
    for (const [id, target] of Object.entries(isRecord(entry?.skillTargets) ? entry.skillTargets : {})) {
      if (!isRecord(target)) continue;
      const value = whole(target.value);
      const when = typeof target.when === 'string' ? target.when.trim() : '';
      if (value === null || !when) continue;
      const list = Object.hasOwn(out, id) ? out[id]! : (out[id] = []);
      const at = list.findIndex((t) => t.when.toLowerCase() === when.toLowerCase());
      if (at < 0) list.push({ value, when });
      else if (scaleOf(id).rollMode === 'equal-or-over' ? value < list[at]!.value : value > list[at]!.value) list[at] = { value, when };
    }
  }
  return out;
}

/**
 * The counted targets (`skillTargetsAtTimes`), and the same split by who says each: the kindred's (a tie is its), and
 * the class's where the class's number is the one that counts. A number the figure already has (`filled`) is not
 * said beside it in the words, as the Skills list has it (play.ts skillsOf).
 */
export function skillTargetsBySource(scaleOf: SituationScale, race: Record<string, unknown> | null, klass: Record<string, unknown> | null, filled: Readonly<Record<string, unknown>> = {}) {
  const all = skillTargetsAtTimes(scaleOf, race, klass);
  const own = skillTargetsAtTimes(scaleOf, race);
  const ofKindred = (id: string, t: TargetAtTimes) => Object.hasOwn(own, id) && own[id]!.some((o) => o.value === t.value && o.when.toLowerCase() === t.when.toLowerCase());
  const pick = (kindred: boolean) => Object.fromEntries(Object.entries(all).map(([id, list]) => [id, list.filter((t) => ofKindred(id, t) === kindred && t.value !== filled[`skills.${id}`])]));
  return { all, ofRace: pick(true), ofClass: pick(false) };
}

/** Those targets as the words beside a figure, by its fill name, each in the skill's own style: "5+ when foraging". */
export const targetNotes = (targets: Targets, scaleOf: SituationScale): Record<string, string> =>
  Object.fromEntries(
    Object.entries(targets)
      .map(([id, list]) => [`skills.${id}`, list.map((t) => `${skillOdds(t.value, scaleOf(id).die, scaleOf(id).rollMode).shown} when ${t.when}`).join('; ')] as const)
      .filter(([, words]) => words !== ''),
  );
