// @vitest-environment jsdom
// The check at the top of a skill's page in the open book (#2532; Francis, 29 Dec 2026: "show the die roll for most
// checks, show XY% only for d100 checks"). Invented skills and numbers. The page in a real browser is
// tests/layout/playerSkillsAbilities.spec.ts's.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Skill } from '../modules/characters/play.ts';
import { SkillPage } from './BookPages.tsx';

afterEach(cleanup);

const chanceOf = (skill: Pick<Skill, 'shown' | 'chance'>) => {
  const whole: Skill = { code: 'hark', name: 'Hark', odds: null, gmRolls: false, group: 'everyone', ...skill };
  const { container } = render(<SkillPage skill={whole} roll={null} classAt="" expertise={null} source={null} />);
  return container.querySelector('.book-page__chance')?.textContent;
};

describe('the check at the top of a skill’s page (#2532)', () => {
  // Purpose: only a percent is rolled low, so a d100 rolled the target or higher never says "or lower".
  it('says "or lower" beside a percent alone', () => {
    expect(chanceOf({ shown: '35%', chance: { hits: 35, sides: 100 } })).toBe('35% or lower');
    cleanup();
    expect(chanceOf({ shown: '65+', chance: { hits: 36, sides: 100 } })).toBe('65+ on 1d100');
    cleanup();
    expect(chanceOf({ shown: '2-in-6', chance: { hits: 2, sides: 6 } })).toBe('2-in-6');
  });

  // Purpose: a percent has its two dice before it, as every other check has its die (#2555).
  it('draws the two dice of a percent', () => {
    chanceOf({ shown: '35%', chance: { hits: 35, sides: 100 } });
    expect(document.querySelector('.book-page__chance .die-glyph--d100')).not.toBeNull();
  });

  // Purpose: a screen reader hears a target as the whole roll in words, as in the lists.
  it('says a target in words to a screen reader', () => {
    chanceOf({ shown: '6+', chance: { hits: 1, sides: 6 } });
    expect(screen.getByRole('img', { name: '6 or more on d6' }).textContent).toBe('6+ on 1d6');
  });
});
