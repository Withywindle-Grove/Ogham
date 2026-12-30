// − and + on a typed hour, minute or day (clockSteps.ts; Set the date #2381, Rules for this campaign #2509). Purposes, in
// plain words:
//   * the hour after 23 is 0, and the hour before 0 is 23;
//   * minutes go five at a time to a multiple of five, and round from 55 to 0 and back;
//   * a clock of another size (a calendar of its own) goes round at its own end;
//   * a box with words or nothing in it counts from 0.
import { describe, expect, it } from 'vitest';
import { numberIn, roundTheClock, twoDigits } from './clockSteps.ts';

describe('round the clock', () => {
  it('an hour goes from 23 to 0 and back', () => {
    expect(roundTheClock('23', 1, 1, 24)).toBe(0);
    expect(roundTheClock('0', -1, 1, 24)).toBe(23);
    expect(roundTheClock('6', 1, 1, 24)).toBe(7);
  });

  it('minutes go by fives, to a multiple of five, and round the end', () => {
    expect(roundTheClock('59', 1, 5, 60)).toBe(0);
    expect(roundTheClock('55', 1, 5, 60)).toBe(0);
    expect(roundTheClock('00', -1, 5, 60)).toBe(55);
    expect(roundTheClock('12', 1, 5, 60)).toBe(15);
    expect(roundTheClock('12', -1, 5, 60)).toBe(10);
  });

  it("a day of ten hours goes round at ten, and minutes that aren't a multiple of five stop inside the hour", () => {
    expect(roundTheClock('9', 1, 1, 10)).toBe(0);
    expect(roundTheClock('0', -1, 1, 10)).toBe(9);
    expect(roundTheClock('0', -1, 5, 52)).toBe(50);
  });

  it('words, nothing or a number too long count as 0; an hour is said with two figures', () => {
    expect(numberIn('dusk')).toBe(0);
    expect(numberIn('')).toBe(0);
    expect(numberIn('1234')).toBe(0);
    expect(numberIn(' 07 ')).toBe(7);
    expect(twoDigits(6)).toBe('06');
  });
});
