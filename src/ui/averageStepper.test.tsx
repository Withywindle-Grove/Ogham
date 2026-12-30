// @vitest-environment jsdom
// The average stepper (plan m5b-creation-final-drafts A5; mockup creation/final/01).
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { diceAverage, diceTimes } from '../modules/characters/creationRules.ts';
import { AverageStepper, useAverageField } from './creation.tsx';

function Field({ dice, caption }: { dice: string; caption: string }) {
  const field = useAverageField({ average: diceAverage(dice)!, step: diceTimes(dice) });
  return <AverageStepper id="f" label="Might" text={field.text} touched={field.touched} caption={caption} onChange={field.onChange} onStep={field.onStep} />;
}

/** What only a screen reader hears of an untouched number (std-25). */
const SAID = 'Starts at the average.';
const box = () => screen.getByRole('textbox', { name: 'Might' }) as HTMLInputElement;

afterEach(cleanup);

describe('the average stepper (A5)', () => {
  // Purpose: the average is one the dice can make (rounded down, whole) and the step is the dice's multiplier.
  it('prefills a value the dice can make and steps by the multiplier', () => {
    for (const [dice, avg, low, high] of [
      ['3d6', 10, 3, 18],
      ['1d8', 4, 1, 8],
      ['1d6 + 18', 21, 19, 24],
      ['3d6 x 10 gp', 100, 30, 180],
    ] as const) {
      const a = diceAverage(dice)!;
      expect(a).toBe(avg);
      expect(a).toBeGreaterThanOrEqual(low);
      expect(a).toBeLessThanOrEqual(high);
      expect(a % diceTimes(dice)).toBe(0);
    }
    expect(diceTimes('3d6 x 10 gp')).toBe(10);
    expect(diceTimes('3d6')).toBe(1);
  });

  // Purpose (std-25, #2457): untouched, the field shows the average with a typed number's look and no word under it; the
  // box's description, for a screen reader alone, says where it starts.
  it('shows the average as a typed number, said to a screen reader alone', () => {
    const { container } = render(<Field dice="3d6" caption="+1 to hit and damage up close" />);
    expect(box().value).toBe('10');
    expect(box().className).toBe('stepper__value typed-stepper__input');
    expect(container.querySelector('.average-stepper__line')).toBeNull();
    expect(screen.getByText(SAID).className).toBe('visually-hidden');
    expect(box().getAttribute('aria-describedby')).toBe('f-average');
  });

  // Purpose: stepping and stepping back to the average keeps the spoken words gone (touched is a flag, never a comparison of values).
  it('stays touched after stepping back to the average', async () => {
    const user = userEvent.setup();
    render(<Field dice="3d6 x 10 gp" caption="Rolled" />);
    expect(box().value).toBe('100');
    await user.click(screen.getByRole('button', { name: 'Raise Might' }));
    expect(box().value).toBe('110');
    await user.click(screen.getByRole('button', { name: 'Lower Might' }));
    expect(box().value).toBe('100');
    expect(screen.queryByText(SAID)).toBeNull();
    expect(screen.getByText('Rolled')).toBeTruthy();
  });

  // Purpose: typing touches it too, even typing the average itself.
  it('is touched by typing', async () => {
    const user = userEvent.setup();
    render(<Field dice="3d6" caption="" />);
    await user.clear(box());
    await user.type(box(), '10');
    expect(box().value).toBe('10');
    expect(screen.queryByText(SAID)).toBeNull();
  });
});
