// What the setting fills in for a character, as `settingFills` (fromSetting.ts) gives it.
import type { Bonus } from '../modules/characters/bonusList.ts';
import type { BestFill, Filled } from '../modules/library/fills.ts';
import type { TargetAtTimes } from '../modules/library/skillTargets.ts';

/** What the setting fills in for a character, and what's said beside its figures. */
export interface SettingFilled {
  filled: Filled;
  /** The campaign fields' links to the filled values (field key → fill name). */
  links: Map<string, string>;
  /** Everything said beside a figure, by fill name, the race's then the class's ("+3 to the roll vs poison"). */
  notes: Record<string, string>;
  /** What the race says: a save's bonus by CON or its `saveBonus`, a skill target in a situation (fills.ts raceNotes). */
  raceNotes: Record<string, string>;
  /** What the class says and the race does not: its `saveBonus` (cs-7), a skill target in a situation (#2532). */
  classNotes: Record<string, string>;
  /** The skill targets that count in a situation, by the skill's id: one for each situation, the better (skillTargets.ts). */
  skillTargets: Record<string, TargetAtTimes[]>;
  /** Which class skill stands in for each everyone's skill with `fill.best`, by its id (ga-4; the Skills list's one row, plf-1). */
  bests: Record<string, BestFill>;
  /** The picked trait whose chance is the one a skill of everyone's has, by the skill's id (#2662). */
  skillTraits: Record<string, string>;
  /** Every bonus of the kindred, the class and the picked traits, one entry a situation (#2597; bonusList.ts). */
  bonuses: Bonus[];
}
