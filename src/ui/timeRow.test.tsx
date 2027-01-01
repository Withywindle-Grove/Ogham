// @vitest-environment jsdom
// The time row (scene-build SB25 and SB10; page 97, 97-G3 and 97-G77): a number and one joined group of units, the one
// control for a status's time and for Advance time. Invented uses only.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TIME_ROW_MAX, TimeRow, type TimeChosen, type TimeUnit } from './TimeRow.tsx';

type Unit = 'turn' | 'hour' | 'removed';
const UNITS: readonly TimeUnit<Unit>[] = [
  { value: 'turn', label: 'Turns', counted: true },
  { value: 'hour', label: 'Hours', counted: true },
  { value: 'removed', label: 'Until removed', counted: false },
];

afterEach(cleanup);

/** The row as a screen holds it: each change comes back in. */
function show(start: TimeChosen<Unit> | { unit: null; amount: 0 }, units = UNITS, min?: number) {
  const seen = vi.fn();
  const onLimit = vi.fn();
  function Held() {
    const [value, setValue] = useState(start);
    return (
      <TimeRow
        units={units}
        value={value}
        onChange={(next) => {
          seen(next);
          setValue(next);
        }}
        onLimit={onLimit}
        min={min}
      />
    );
  }
  render(<Held />);
  return { seen, onLimit, user: userEvent.setup() };
}

const unit = (name: string) => within(screen.getByRole('group', { name: 'How long' })).getByRole('button', { name });
const pressed = () => within(screen.getByRole('group', { name: 'How long' })).getAllByRole('button').filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent);

describe('the time row', () => {
  // Purpose (SB25): with "Until removed" the number is a dash; + starts the first counted unit at 1, and no tap is dead.
  it('starts at a dash; + starts the first counted unit at 1; − there says why', async () => {
    const { seen, onLimit, user } = show({ unit: 'removed', amount: null });
    expect(document.querySelector('.stepper')?.textContent).toContain('–');
    await user.click(screen.getByRole('button', { name: 'Less time' }));
    expect(onLimit.mock.calls).toEqual([['min']]);
    expect(seen).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'More time' }));
    expect(seen).toHaveBeenLastCalledWith({ unit: 'turn', amount: 1 });
    expect(pressed()).toEqual(['Turns']);
  });

  // Purpose: a tap on a counted unit starts at 1, keeps the number when the unit changes, and a uncounted one clears it.
  it('a unit starts at 1 and keeps the number of the last one; Until removed clears it', async () => {
    const { seen, user } = show({ unit: 'removed', amount: null });
    await user.click(unit('Hours'));
    await user.click(screen.getByRole('button', { name: 'More hours' }));
    await user.click(screen.getByRole('button', { name: 'More hours' }));
    await user.click(unit('Turns'));
    await user.click(unit('Until removed'));
    expect(seen.mock.calls.map(([v]) => v)).toEqual([
      { unit: 'hour', amount: 1 },
      { unit: 'hour', amount: 2 },
      { unit: 'hour', amount: 3 },
      { unit: 'turn', amount: 3 },
      { unit: 'removed', amount: null },
    ]);
    expect(pressed()).toEqual(['Until removed']);
  });

  // Purpose (hard rule 10): the number stops at 1 and at 999, and each stop tells the caller which side it was.
  it('stops at 1 and at 999', async () => {
    const low = show({ unit: 'turn', amount: 1 });
    await low.user.click(screen.getByRole('button', { name: 'Less turns' }));
    expect(low.onLimit.mock.calls).toEqual([['min']]);
    cleanup();
    const high = show({ unit: 'turn', amount: TIME_ROW_MAX });
    await high.user.click(screen.getByRole('button', { name: 'More turns' }));
    expect(high.onLimit.mock.calls).toEqual([['max']]);
    expect(low.seen).not.toHaveBeenCalled();
    expect(high.seen).not.toHaveBeenCalled();
  });

  // Purpose (97-G4; #1682): with a lower least the number runs through 0 and shows a real minus; a unit keeps it.
  it('goes below zero where the caller lets it', async () => {
    const { seen, onLimit, user } = show({ unit: 'turn', amount: 1 }, UNITS, -2);
    for (let i = 0; i < 4; i += 1) await user.click(screen.getByRole('button', { name: 'Less turns' }));
    expect(seen.mock.calls.map(([v]) => (v as TimeChosen<Unit>).amount)).toEqual([0, -1, -2]);
    expect(onLimit.mock.calls).toEqual([['min']]);
    expect(document.querySelector('.stepper__value')?.textContent).toBe('−2');
    await user.click(unit('Hours'));
    expect(seen).toHaveBeenLastCalledWith({ unit: 'hour', amount: -2 });
  });

  // Purpose (#2276, M75): with no unit picked the row reads 0; + and − take the first unit, and a unit starts at 1.
  it.each([
    [() => screen.getByRole('button', { name: 'More time' }), { unit: 'turn', amount: 1 }],
    [() => screen.getByRole('button', { name: 'Less time' }), { unit: 'turn', amount: -1 }],
    [() => unit('Hours'), { unit: 'hour', amount: 1 }],
  ])('with no unit it reads 0, and a tap starts it (%#)', async (tapped, next) => {
    const { seen, user } = show({ unit: null, amount: 0 }, UNITS, -9);
    expect(document.querySelector('.stepper__value')?.textContent).toBe('0');
    expect(pressed()).toEqual([]);
    await user.click(tapped());
    expect(seen.mock.calls).toEqual([[next]]);
  });

  // Purpose: a clock with no turns, hours or days leaves nothing to count, so + says so instead of doing nothing.
  it('with no counted unit, + reaches the limit', async () => {
    const { seen, onLimit, user } = show({ unit: 'removed', amount: null }, UNITS.slice(2));
    await user.click(screen.getByRole('button', { name: 'More time' }));
    expect(onLimit.mock.calls).toEqual([['max']]);
    expect(seen).not.toHaveBeenCalled();
  });
});
