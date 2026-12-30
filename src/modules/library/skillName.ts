// The name of an everyone's skill (a rules set's `skills: [{ id, name }]`), by its id: what a kindred's or a class's
// `skillTargets` read in the rules browser (#2101). A skill is a row of the rules set, not an entry, so an entry's name never answers. Pure.
const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);

/** The skill's name, the highest rules set that names it winning; undefined where none does. `rulesSets` are lowest first. */
export function skillName(id: string, rulesSets: readonly Record<string, unknown>[]): string | undefined {
  for (const rules of [...rulesSets].reverse()) {
    const skills: unknown[] = Array.isArray(rules.skills) ? rules.skills : [];
    const skill = skills.find((s): s is Record<string, unknown> => isRecord(s) && s.id === id);
    if (typeof skill?.name === 'string' && skill.name.trim() !== '') return skill.name.trim();
  }
  return undefined;
}
