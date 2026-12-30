// The count now ("turn 14") that the players' Scene says beside a kept read. Invented modes only.
import { describe, expect, it } from 'vitest';
import type { Mode } from './modes.ts';
import { stepNowOf } from './playersWays.ts';

describe('the count now', () => {
  // Purpose: the count reads as the Scene's heading says it; a mode counted in parts of the day, or no mode, has none.
  it("gives the mode's count now as the heading says it, and none for a mode counted in parts of the day", () => {
    const units = { round: 10, turn: 600, hour: 3600, day: 86400, week: 604800 };
    const dungeon = { id: 'dungeon', name: 'Dungeon', step: { value: 1, unit: 'turn' } } as Mode;
    expect(stepNowOf(dungeon, { startedAt: 0 }, 600 * 13, units)).toBe('turn 14');
    expect(stepNowOf({ ...dungeon, step: { value: 1, unit: 'partOfDay' } } as Mode, { startedAt: 0 }, 0, units)).toBeNull();
    expect(stepNowOf(null, { startedAt: 0 }, 0, units)).toBeNull();
  });
});
