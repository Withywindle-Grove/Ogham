// What a night's rest in a town heals, in the app (#2273): the table of cases that the database is held to as well
// (supabase/tests/town-2273-rest.test.ts).
import { describe, expect, it } from 'vitest';
import { TOWN_NIGHT_CASES } from '../../testing/townNightCases.ts';
import { readLifestyles } from './lifestyles.ts';
import { townNightHeal } from './townNight.ts';

describe('townNightHeal', () => {
  // Purpose: the most specific of the three that the pack gives counts, an empty list too, and the app adds no number of its own.
  it.each(TOWN_NIGHT_CASES)('$says', ({ sets, choices = {}, lives, heal }) => {
    expect(townNightHeal(sets, choices, lives ? readLifestyles(sets, choices)[0] : null)).toBe(heal);
  });
});
