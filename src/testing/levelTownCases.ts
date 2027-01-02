// One table of cases for when a level that waits for downtime can be taken (#2683; twn-83, #1462): the app's gate reader
// (levelGateOf, by loadLevelFacts) and the database's private.level_needs_met are held to it, at each moment of one story,
// played by src/testing/scenarios/levelMoments.ts. Every name is invented.
import type { LevelPhase } from '../modules/characters/levelGate.ts';

/** A moment of the story, in its order. The dawn is at six; `wren` travels, `ash` stays in the town from the third trip on. */
export const LEVEL_MOMENTS = [
  { at: 'in a town on an expedition, before a dawn there', wren: 'adventure' },
  { at: 'in the town on the expedition, after a dawn there', wren: 'downtime' },
  { at: 'on the road, by day', wren: 'adventure' },
  { at: 'back in the town the same day', wren: 'adventure' },
  { at: 'the expedition ended there, before the next dawn', wren: 'adventure' },
  { at: 'a dawn later', wren: 'downtime' },
  { at: 'the clock set back to before that dawn', wren: 'adventure' },
  { at: 'on again past that dawn, and the party gone without Ash', wren: 'adventure', ash: 'downtime' },
  { at: 'the expedition ended at a place that is no town', wren: 'downtime', ash: 'downtime' },
  { at: 'the GM started downtime there', wren: 'downtime', ash: 'downtime' },
] as const satisfies readonly { at: string; wren: LevelPhase; ash?: LevelPhase }[];

/** What a campaign says of levels: its own switch, and whether its setting has the time gate. */
export interface LevelRule {
  says: string;
  levelUpWhen: 'downtime' | 'anyTime' | null;
  timeGate: boolean;
  /** Whether a character with the XP can take the level, by what the time is for it. */
  ready: Record<LevelPhase, boolean>;
}
export const LEVEL_RULES: readonly LevelRule[] = [
  { says: 'the campaign allows levels in downtime alone', levelUpWhen: 'downtime', timeGate: false, ready: { adventure: false, downtime: true } },
  { says: 'the setting has the time gate', levelUpWhen: null, timeGate: true, ready: { adventure: false, downtime: true } },
  { says: 'the campaign allows levels at any time, over the time gate', levelUpWhen: 'anyTime', timeGate: true, ready: { adventure: true, downtime: true } },
  { says: 'nothing is said of it', levelUpWhen: null, timeGate: false, ready: { adventure: true, downtime: true } },
];
