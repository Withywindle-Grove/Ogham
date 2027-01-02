// @vitest-environment jsdom
// The field of the weather's roll and its title (#2452; Francis, 29 Dec 2026), on the parts themselves. Invented dice
// only. What it checks, in plain words:
//   * − and + move the roll by one, inside what the dice can show; at an end the button stays tappable and says why;
//   * the field is named as the average only until it is touched, and sends what was typed;
//   * with no dice named, or two dice read apart, it is an empty box;
//   * the title says the dice in words beside their picture, "1d6" for a pack's "d6".
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RollForm, WeatherRollTitle } from './WeatherCard.tsx';

afterEach(cleanup);

const field = () => screen.getByRole('textbox') as HTMLInputElement;

describe('the weather’s roll field', () => {
  // Purpose: + goes up by one from the average to the highest the dice show, and there says why once in a pop-up (#2457).
  it('goes up to the highest roll, and there says why', async () => {
    const user = userEvent.setup();
    render(<RollForm die="d4" onEnter={async () => true} />);
    expect(field().value).toBe('2');
    const more = screen.getByRole('button', { name: 'Raise the roll' });
    await user.click(more);
    await user.click(more);
    expect(field().value).toBe('4');
    expect(screen.queryByText('4 is the highest roll.')).toBeNull();
    await user.click(more);
    expect(field().value).toBe('4');
    expect(screen.getByText('4 is the highest roll.')).toBeTruthy();
    expect(screen.queryByText(/shows no more/)).toBeNull();
    expect(more.hasAttribute('disabled')).toBe(false);
  });

  // Purpose: the lowest of two dice is 2, not 1: − stops there and says why, once (#2457).
  it('goes down to the lowest roll of two dice, and there says why', async () => {
    const user = userEvent.setup();
    render(<RollForm die="2d4" typed="3" onEnter={async () => true} />);
    const less = screen.getByRole('button', { name: 'Lower the roll' });
    await user.click(less);
    expect(field().value).toBe('2');
    await user.click(less);
    expect(field().value).toBe('2');
    expect(screen.getByText('2 is the lowest roll.')).toBeTruthy();
    expect(screen.queryByText(/shows no less/)).toBeNull();
  });

  // Purpose: a number typed past the dice comes back inside them on the next tap.
  it('brings a number typed past the dice back inside them', async () => {
    const user = userEvent.setup();
    render(<RollForm die="d6" typed="40" onEnter={async () => true} />);
    await user.click(screen.getByRole('button', { name: 'Lower the roll' }));
    expect(field().value).toBe('6');
  });

  // Purpose: the spoken name says "starts at the average" only while nobody has touched the field, and Enter roll sends
  // the average as it stands.
  it('is named the average until touched, and sends what it shows', async () => {
    const user = userEvent.setup();
    const onEnter = vi.fn(async () => true);
    render(<RollForm die="2d6" onEnter={onEnter} />);
    expect(screen.getByLabelText('Roll 2d6 for the weather, starts at the average')).toBe(field());
    await user.click(screen.getByRole('button', { name: 'Enter roll' }));
    expect(onEnter).toHaveBeenLastCalledWith('7');
    await user.click(screen.getByRole('button', { name: 'Raise the roll' }));
    expect(screen.getByLabelText('Roll 2d6 for the weather')).toBe(field());
    await user.click(screen.getByRole('button', { name: 'Enter roll' }));
    expect(onEnter).toHaveBeenLastCalledWith('8');
  });

  // Purpose: with no dice named, and with two dice read apart, no average can be said: an empty box, no − or +, and an
  // empty box sent says what to type.
  it.each([null, 'd4/d10'])('is an empty box for the dice %j', async (die) => {
    const onEnter = vi.fn(async () => true);
    render(<RollForm die={die} onEnter={onEnter} />);
    expect(field().value).toBe('');
    expect(screen.queryByRole('button', { name: 'Raise the roll' })).toBeNull();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Enter roll' }));
    expect(onEnter).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe('Type what the dice showed, like 4.');
  });
});

describe('the title of the weather’s roll', () => {
  // Purpose: the dice stand in words beside their picture; with no dice named, only the words of the ask.
  it.each([
    ['d6', '1d6Roll for weather'],
    ['2d6', '2d6Roll for weather'],
    [null, 'Roll for weather'],
  ])('for the dice %j says %j, with a picture', (die, words) => {
    const { container } = render(<WeatherRollTitle die={die} />);
    expect(container.textContent).toBe(words);
    expect(container.querySelector('svg')).not.toBeNull();
  });
});
