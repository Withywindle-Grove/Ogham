// @vitest-environment jsdom
// The time diagram (spec scene-build, SB2; #1654; page 97, 97-G1, 97-H1). Purposes, each a plain sentence:
//   1. It is one picture with a spoken name: the part of the day and the hour.
//   2. With a way to advance time it is one button whose name says so, and the picture inside is silent.
//   3. The sun rises at the right and sets at the left, and so does the moon: a later hour stands further left.
//   4. The sun gives way to the moon at half a day after the morning's start, and the words say night with the moon.
//   5. A clock without hours shows its part of the day, with no hour said.
//   6. A day that is not 24 hours long still runs from one edge to the other.
//   7. Twelve places: eleven dots and the sun or moon.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { timeUnits } from '../modules/expedition/clock.ts';
import { TimeDiagram } from './TimeDiagram.tsx';

afterEach(cleanup);

const UNITS = timeUnits({ roundSeconds: 10, turnMinutes: 10, dayHours: 24 });
const at = (hour: number, minute = 0, units = UNITS) => hour * units.hour! + minute * 60;

/** What a drawn diagram shows: its spoken name, the sun or the moon, and how far across it stands, in %. */
function shown(seconds: number, { units = UNITS, hours = true } = {}) {
  const { container, unmount } = render(<TimeDiagram seconds={seconds} units={units} hours={hours} />);
  const body = container.querySelector('.time-diagram__sun, .time-diagram__moon')!;
  const answer = {
    name: screen.getByRole('img').getAttribute('aria-label'),
    body: body.classList.contains('time-diagram__sun') ? 'sun' : 'moon',
    across: parseFloat(body.getAttribute('x')!),
    dots: container.querySelectorAll('.time-diagram__dot').length,
  };
  unmount();
  return answer;
}

describe('the time diagram', () => {
  it('is one picture that says the part of the day and the hour', () => {
    expect(shown(at(15, 20)).name).toBe('Afternoon, 15:20');
    expect(shown(at(6, 5) + 3 * UNITS.day!).name).toBe('Morning, 06:05');
  });

  it('is one button where time can be advanced, its picture silent', () => {
    const advance = vi.fn();
    render(<TimeDiagram seconds={at(15, 20)} units={UNITS} onAdvance={advance} />);
    expect(screen.queryByRole('img')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Afternoon, 15:20. Advance time' }));
    expect(advance).toHaveBeenCalledOnce();
  });

  it('rises at the right and sets at the left, by day and by night', () => {
    for (const hours of [[6, 9, 12, 17], [18, 21, 24, 29]]) {
      const across = hours.map((h) => shown(at(h)).across);
      expect(across).toEqual([...across].sort((a, b) => b - a));
      expect(across[0]).toBeGreaterThan(85);
      expect(across[3]).toBeLessThan(15);
    }
  });

  it('changes sun for moon at 18:00 and back at 06:00, and the words with them', () => {
    expect([shown(at(17, 59)), shown(at(18)), shown(at(5, 59)), shown(at(6))].map((s) => [s.body, s.name])).toEqual([
      ['sun', 'Afternoon, 17:59'],
      ['moon', 'Night, 18:00'],
      ['moon', 'Night, 05:59'],
      ['sun', 'Morning, 06:00'],
    ]);
  });

  it('shows the part of the day alone where the clock has no hours', () => {
    const [morning, afternoon, night] = [8, 16, 23].map((h) => shown(at(h), { hours: false }));
    expect([morning!, afternoon!, night!].map((s) => [s.body, s.name])).toEqual([
      ['sun', 'Morning'],
      ['sun', 'Afternoon'],
      ['moon', 'Night'],
    ]);
    expect(morning!.across).toBeGreaterThan(50);
    expect(afternoon!.across).toBeLessThan(50);
  });

  it('runs edge to edge on a day of 20 hours too', () => {
    const units = timeUnits({ roundSeconds: 10, turnMinutes: 10, dayHours: 20 });
    expect(shown(at(5, 0, units), { units })).toMatchObject({ body: 'sun', across: shown(at(6)).across });
    expect(shown(at(14, 59, units), { units })).toMatchObject({ body: 'sun', across: shown(at(17, 59)).across });
    expect(shown(at(15, 0, units), { units }).body).toBe('moon');
  });

  it('has twelve places, one of them the sun or moon', () => {
    expect(shown(at(12)).dots).toBe(11);
  });
});
