// @vitest-environment jsdom
// The table's timer (scene-build SB15, SB19; #1686; page 97, 97-P24, 97-P29, 97-Q11): the clock and the runes. What it
// checks, in plain words:
//   1. the clock counts down by the second to 0:00 and stops there; paused it stands still, and goes on from the new end;
//   2. a screen reader hears the start, a minute, half a minute and the end, never a second in between;
//   3. the runes go dark from the right, each after its share; at the end all are dark, and none is heard;
//   4. only a rune that goes out while it is watched fades; one dark from the start is only dark.
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Runes, TimerFigure, useSecondsLeft } from './RuneTimer.tsx';
import { clockFigure, spokenClock, type TimerClock } from './timerClock.ts';

const NOW = Date.parse('2026-12-23T18:00:00Z');

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function Clock({ clock }: { clock: TimerClock }) {
  return <TimerFigure seconds={useSecondsLeft(clock)} paused={clock.overAt === null} />;
}
const running = (seconds: number): TimerClock => ({ overAt: Date.now() + seconds * 1000, secondsLeft: seconds, readAt: Date.now() });
/** Time goes by in quarters of a second, each drawn: the next tick is set by the one before. */
function pass(ms: number) {
  for (let left = ms; left > 0; left -= 250) {
    act(() => {
      vi.advanceTimersByTime(Math.min(left, 250));
    });
  }
}
const figure = () => screen.getByRole('timer').textContent;
const spoken = () => screen.getByRole('status').textContent;

describe('the clock (1)', () => {
  // Purpose: the figure is the time left by the second, down to 0:00, and never under it.
  it('counts down each second and stops at 0:00', () => {
    render(<Clock clock={running(161)} />);
    expect(figure()).toBe('2:41');
    pass(1250);
    expect(figure()).toBe('2:40');
    pass(155_000);
    expect(figure()).toBe('0:05');
    pass(60_000);
    expect(figure()).toBe('0:00');
    // Nothing is left running once it is over.
    expect(vi.getTimerCount()).toBe(0);
  });

  // Purpose (97-P30): paused, the figure stands and the word is there; let go on much later, it counts from the new end,
  // not from the moment the pause began.
  it('stands still while paused, and goes on from the new end', () => {
    const { rerender } = render(<Clock clock={running(100)} />);
    rerender(<Clock clock={{ overAt: null, secondsLeft: 90, readAt: Date.now() }} />);
    expect(screen.getByText('Paused')).toBeTruthy();
    pass(300_000);
    expect(figure()).toBe('1:30');
    rerender(<Clock clock={running(90)} />);
    expect(figure()).toBe('1:30');
    expect(screen.queryByText('Paused')).toBeNull();
    pass(10_250);
    expect(figure()).toBe('1:20');
  });

  it('writes minutes and two figures of seconds', () => {
    expect([0, 5, 60, 180, 605].map(clockFigure)).toEqual(['0:00', '0:05', '1:00', '3:00', '10:05']);
  });
});

describe('what a screen reader hears (2)', () => {
  // Purpose (scn-6): four times in three minutes, and not each second.
  it('speaks at the start, at a minute, at half a minute and at the end', () => {
    const heard: string[] = [];
    render(<Clock clock={running(180)} />);
    for (let second = 0; second <= 181; second += 1) {
      const now = spoken()!;
      if (heard.at(-1) !== now) heard.push(now);
      pass(1000);
    }
    expect(heard).toEqual(['3 minutes left', '1 minute left', '30 seconds left', 'Time is up']);
  });

  // Purpose: opened late, it says what is left then, not the moment that has passed.
  it('says the time left where it is opened late', () => {
    expect(spokenClock(161, 161)).toBe('2 minutes 41 seconds left');
    expect(spokenClock(120, 161)).toBe('2 minutes 41 seconds left');
    expect(spokenClock(45, 45)).toBe('45 seconds left');
    expect(spokenClock(12, 12)).toBe('12 seconds left');
    expect(spokenClock(1, 1)).toBe('1 second left');
    expect(spokenClock(0, 0)).toBe('Time is up');
  });

  it('says that it is paused, and with how much left', () => {
    render(<Clock clock={{ overAt: null, secondsLeft: 61, readAt: NOW }} />);
    expect(spoken()).toBe('Paused, 1 minute 1 second left');
  });
});

describe('the runes (3, 4)', () => {
  const all = (container: HTMLElement) => container.querySelectorAll('.rune').length;
  const burning = (container: HTMLElement) => container.querySelectorAll('.rune--lit, .rune--now').length;

  // Purpose (97-P24, 97-Q11): 24 in six fours with dots between, a phone's 12 in three; the last one that burns is the
  // one that glows more; the picture is no part of what is heard.
  it('draws 24 or a phone’s 12, in fours, hidden from a screen reader', () => {
    const { container, rerender } = render(<Runes share={161 / 180} count={24} />);
    expect(all(container)).toBe(24);
    expect(container.querySelectorAll('.rune-dots')).toHaveLength(5);
    expect(burning(container)).toBe(22);
    expect(container.querySelectorAll('.rune')[21]!.classList).toContain('rune--now');
    expect(container.querySelectorAll('.rune--now')).toHaveLength(1);
    expect(container.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
    rerender(<Runes share={161 / 180} count={12} />);
    expect(all(container)).toBe(12);
    expect(container.querySelectorAll('.rune-dots')).toHaveLength(2);
    expect(burning(container)).toBe(11);
  });

  // Purpose: each rune goes dark after its whole share, not before: 180 seconds over 24 runes is 7.5 each.
  it('puts one out after each share of the time, and all at the end', () => {
    const { container, rerender } = render(<Runes share={1} count={24} />);
    const at = (seconds: number) => {
      rerender(<Runes share={seconds / 180} count={24} />);
      return burning(container);
    };
    expect([180, 173, 172, 165, 7, 1, 0].map(at)).toEqual([24, 24, 23, 22, 1, 1, 0]);
    // More time than the whole (the GM gave a longer vote) is a full row, never more.
    expect(at(600)).toBe(24);
  });

  // Purpose ("the current rune fades out"): a tile opened late does not fade the runes that were out before.
  it('fades only the rune that went out while it was watched', () => {
    const { container, rerender } = render(<Runes share={0.5} count={24} />);
    expect(container.querySelectorAll('.rune--going')).toHaveLength(0);
    rerender(<Runes share={11 / 24} count={24} />);
    const going = [...container.querySelectorAll('.rune')].flatMap((rune, i) => (rune.classList.contains('rune--going') ? [i] : []));
    expect(going).toEqual([11]);
  });
});
