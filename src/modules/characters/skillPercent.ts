// A skill's chance as a percent, the one place that works it out (spec player-tab, PLT5 and "The right"; page 99, 99-P4;
// #1837, #1838): the pinned tile and the Skills sheet read this. It comes from the chance as faces (`Skill.chance`),
// never from the words the pack's notation shows. Pure.
import type { SkillChance } from '../library/skillChance.ts';

/** "33%" for 2 in 6, to the nearest whole percent; the pack's own form where its notation gives no chance. */
export function skillPercent({ chance, shown }: { chance: SkillChance | null; shown: string }): string {
  return chance ? `${Math.round((chance.hits * 100) / chance.sides)}%` : shown;
}
