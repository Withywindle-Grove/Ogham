// @vitest-environment jsdom
// The travel card's road (Francis, 2026-12-29, drawing B; #2452): what it draws for a day's points. Where each part
// stands on the screen is the layout check's (tests/layout/1133cGroupE.spec.ts).
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { DayRoad } from './TravelCard.tsx';

afterEach(cleanup);

const stops = () => [document.querySelectorAll('.travel__stop').length, document.querySelectorAll('.travel__stop--walked').length];
const party = () => screen.getByRole('img').style.getPropertyValue('--road-share');

describe("The day's road", () => {
  // Purpose: with 7 of 12 left, 5 are walked: the start and five stops are colored, seven open; it says what is left.
  it('colors the walked part and leaves a stop open for each point left', () => {
    render(<DayRoad total={12} left={7} name="Strides" />);
    expect(screen.getByRole('img', { name: '7 of 12 strides left' })).toBeTruthy();
    expect(stops()).toEqual([13, 6]);
    expect(Number(party())).toBeCloseTo(5 / 12);
  });

  // Purpose: a day not begun has only its start colored, and a spent day all of it.
  it('stands at the start with all left, and at the end with none', () => {
    render(<DayRoad total={3} left={3} name="Strides" />);
    expect([stops(), party()]).toEqual([[4, 1], '0']);
    cleanup();
    render(<DayRoad total={3} left={0} name="Strides" />);
    expect([stops(), party()]).toEqual([[4, 4], '1']);
  });

  // Purpose: above 12 points the road has no stops; more left than the total, or less than none, stays on the road; a
  // day of no points has no road.
  it('has no stops above 12, stays on the road, and is not there without points', () => {
    render(<DayRoad total={13} left={4} name="Strides" />);
    expect(stops()).toEqual([0, 0]);
    cleanup();
    render(<DayRoad total={4} left={6} name="Strides" />);
    expect(party()).toBe('0');
    cleanup();
    render(<DayRoad total={4} left={-2} name="Strides" />);
    expect(party()).toBe('1');
    cleanup();
    render(<DayRoad total={0} left={0} name="Strides" />);
    expect(screen.queryByRole('img')).toBeNull();
  });
});
