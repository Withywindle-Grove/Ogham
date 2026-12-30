// The feet in one square of a level's map, typed by the GM (tsr-34, #2429): what can be used, and what − and + do.
import { describe, expect, it } from 'vitest';
import { sightRadius } from './gridFog.ts';
import { noFeetWords, stepFeet, typedFeet } from './squareFeet.ts';

describe('the feet in one square', () => {
  // Purpose: only a whole number from 1 to 1000 is a size; an empty box, 0, a part of a foot and words are none.
  it('takes whole numbers from 1 to 1000 alone', () => {
    expect(['1', ' 10 ', '1000'].map(typedFeet)).toEqual([1, 10, 1000]);
    expect(['', ' ', '0', '-5', '2.5', '1001', 'ten', '1e2'].map(typedFeet)).toEqual(Array(8).fill(null));
  });

  // Purpose: an empty box is told apart from a number that is no size.
  it('says why a box can’t be used', () => {
    expect(noFeetWords(' ').title).toBe('Type the feet in one square first.');
    expect(noFeetWords('0').title).toBe('Type a whole number from 1 to 1000.');
  });

  // Purpose: − and + count by one, from an empty box as from 0, and stop at 1 and 1000 with the words why.
  it('steps by one, and says why at a limit', () => {
    expect(stepFeet('', 1)).toEqual({ feet: 1 });
    expect(stepFeet('5', 1)).toEqual({ feet: 6 });
    expect(stepFeet('5', -1)).toEqual({ feet: 4 });
    expect([stepFeet('', -1), stepFeet('1', -1)]).toEqual([{ limit: '1 at least.' }, { limit: '1 at least.' }]);
    expect(stepFeet('1000', 1)).toEqual({ limit: '1000 at most.' });
  });

  // Purpose: the size sets how far light shines: squares of 10 ft halve its reach in squares.
  it('halves the light’s reach in squares from 5 ft to 10 ft', () => {
    expect([5, 10].map((feet) => sightRadius(['30 ft'], feet))).toEqual([6, 3]);
  });
});
