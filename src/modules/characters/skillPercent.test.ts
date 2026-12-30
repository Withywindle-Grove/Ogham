// A skill's chance as a percent (#1837; spec player-tab, PLT5; ptb-10). Invented numbers.
import { describe, expect, it } from 'vitest';
import { skillPercent } from './skillPercent.ts';

describe('a skill’s percent (#1837)', () => {
  // Purpose: the percent is worked out from the faces, to the nearest whole one, never read from the words shown.
  it.each([
    [{ hits: 2, sides: 6 }, '33%'],
    [{ hits: 1, sides: 8 }, '13%'],
    [{ hits: 5, sides: 6 }, '83%'],
    [{ hits: 42, sides: 100 }, '42%'],
    [{ hits: 0, sides: 6 }, '0%'],
    [{ hits: 6, sides: 6 }, '100%'],
  ])('%o is %s', (chance, percent) => {
    expect(skillPercent({ chance, shown: 'the pack’s form' })).toBe(percent);
  });

  // Purpose: where the pack's notation gives no chance, its own words stay and no percent is made up.
  it('keeps the pack’s form where there is no chance', () => {
    expect(skillPercent({ chance: null, shown: '1–2' })).toBe('1–2');
  });
});
