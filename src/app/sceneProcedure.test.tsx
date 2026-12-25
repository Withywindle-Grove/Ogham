// @vitest-environment jsdom
// The hour track of the Compact strip (invented checks only).
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Pip } from '../modules/expedition/hourTrack.ts';
import { HourTrack } from './SceneProcedure.tsx';

afterEach(() => cleanup());

// The hour track's edge (B8 follow-up, ruled 2026-11-01): on the hour's last turn, what falls due as the hour turns
// over sits on a next-hour pip past the edge, said as the next hour (not as a turn of this one), and the GM's
// Encounter check button can sit on it.
describe('HourTrack, the next hour at the edge', () => {
  const pip = (turn: number, extra: Partial<Pip> = {}): Pip => ({ turn, current: false, done: turn < 3, events: [], ...extra });
  const pips: Pip[] = [pip(1), pip(2), pip(3, { current: true }), pip(1, { next: true, done: false, events: [{ at: 0, symbol: 'encounter', label: 'Wandering check', public: false }] })];

  it('says the edge pip is the next hour and counts only this hour’s turns', () => {
    render(<HourTrack pips={pips} stepWord="Turn" />);
    const labels = within(screen.getByRole('list', { name: 'This hour' })).getAllByRole('listitem').map((li) => li.getAttribute('aria-label'));
    expect(labels).toEqual(['Turn 1 of 3, done', 'Turn 2 of 3, done', 'Turn 3 of 3, now', 'Next hour, turn 1: Wandering check']);
  });

  it("puts the GM's Encounter check button on the edge pip when the check is due there", () => {
    render(<HourTrack pips={pips} stepWord="Turn" onCheckNow={() => {}} />);
    const edge = within(screen.getByRole('list', { name: 'This hour' })).getAllByRole('listitem').at(-1)!;
    expect(within(edge).getByRole('button', { name: 'Encounter check' })).toBeTruthy();
  });
});
