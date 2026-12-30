// @vitest-environment jsdom
// The stepper at its limits (#1474; the Magic 9b retro, finding 5; hard rule 10).
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HowMany, LimitStepper } from './LimitStepper.tsx';
import { Stepper, TypedStepper } from './parts.tsx';

const less = () => screen.getByRole('button', { name: 'Less lanterns' });
const more = () => screen.getByRole('button', { name: 'More lanterns' });

const noop = () => undefined;
/** The pop-up from the button: its words, or null while none is open. */
const tip = () => document.querySelector('.button-tip__words')?.textContent ?? null;

afterEach(cleanup);

describe('the stepper at a limit (#1474)', () => {
  // Purpose: a tap past a limit tells the caller which side it was and changes nothing, so a caller that saves on every change sends nothing.
  it('calls onLimit with the side, and not onChange', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onLimit = vi.fn();
    const { rerender } = render(<Stepper label="lanterns" value={0} min={0} max={3} onChange={onChange} onLimit={onLimit} />);
    await user.click(less());
    expect(onLimit.mock.calls).toEqual([['min']]);
    rerender(<Stepper label="lanterns" value={3} min={0} max={3} onChange={onChange} onLimit={onLimit} />);
    await user.click(more());
    expect(onLimit.mock.calls).toEqual([['min'], ['max']]);
    expect(onChange).not.toHaveBeenCalled();
  });

  // Purpose: the step that reaches a limit, and the step back from it, still count.
  it('steps onto a limit and back from it', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { rerender } = render(<Stepper label="lanterns" value={1} min={0} max={3} onChange={onChange} onLimit={noop} />);
    await user.click(less());
    rerender(<Stepper label="lanterns" value={0} min={0} max={3} onChange={onChange} onLimit={noop} />);
    await user.click(more());
    rerender(<Stepper label="lanterns" value={2} min={0} max={3} onChange={onChange} onLimit={noop} />);
    await user.click(more());
    rerender(<Stepper label="lanterns" value={3} min={0} max={3} onChange={onChange} onLimit={noop} />);
    await user.click(less());
    expect(onChange.mock.calls).toEqual([[0], [1], [3], [2]]);
  });

  // Purpose: a value already past a limit (a stack that shrank) comes back inside with a step the right way.
  it('brings a value past a limit back inside', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Stepper label="lanterns" value={6} min={1} max={4} onChange={onChange} onLimit={noop} />);
    await user.click(more());
    expect(onChange).not.toHaveBeenCalled();
    await user.click(less());
    expect(onChange.mock.calls).toEqual([[4]]);
  });
});

describe('one pill for every − and + (#2323)', () => {
  const spoken = () => screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'));

  // Purpose: the new look changes no spoken name: a count, a typed number and a + alone read as they did, and the number is read with its label.
  it('keeps the spoken names of the buttons and the number', () => {
    const { rerender } = render(<Stepper label="lanterns" value={2} min={0} max={3} onChange={noop} onLimit={noop} />);
    expect(spoken()).toEqual(['Less lanterns', 'More lanterns']);
    expect(screen.getByRole('group', { name: 'lanterns' }).textContent).toBe('2');
    rerender(<Stepper label="lanterns" value={0} min={0} max={3} onChange={noop} onLimit={noop} fromPlus />);
    expect(spoken()).toEqual(['Add lanterns']);
    rerender(<TypedStepper label="Muscle" value="" onChange={noop} onStep={noop} />);
    expect(spoken()).toEqual(['Lower Muscle', 'Raise Muscle']);
    expect(screen.getByRole('textbox', { name: 'Muscle' })).toHaveProperty('value', '');
  });

  // Purpose: a figure and the number before a change stand between the same two buttons.
  it('shows a figure, and the one before it, between − and +', () => {
    render(<Stepper label="lanterns" value={2} min={0} max={3} figure="3-in-6" was="2-in-6" onChange={noop} onLimit={noop} />);
    const [first, number, last] = screen.getByRole('group', { name: 'lanterns' }).children;
    expect([first, last]).toEqual([less(), more()]);
    expect(number!.textContent).toBe('was 2-in-6 3-in-6');
  });
});

describe('the limit stepper and How many (#1474)', () => {
  // Purpose: at each limit the pop-up says that side's words, and the next tap closes it; a step inside the limits opens none.
  it('says why at each limit, from the tapped button', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const words = { atLeast: { title: 'None picked.', why: 'Tap + to pick some.' }, atMost: { title: '3 at most.' } };
    const { rerender } = render(<LimitStepper label="lanterns" value={0} min={0} max={3} onChange={onChange} {...words} />);
    await user.click(less());
    expect(tip()).toBe('None picked.Tap + to pick some.');
    await user.click(less());
    expect(tip()).toBeNull();
    rerender(<LimitStepper label="lanterns" value={3} min={0} max={3} onChange={onChange} {...words} />);
    await user.click(more());
    expect(tip()).toBe('3 at most.');
    expect(onChange).not.toHaveBeenCalled();
    await user.click(more());
    await user.click(less());
    expect(tip()).toBeNull();
    expect(onChange.mock.calls).toEqual([[2]]);
  });

  // Purpose: a stack that shrank on another device while its sheet is open leaves the count past the limit; + brings it back to the limit, with no pop-up claiming it is there already.
  it('+ on a count past the stack brings it back to the stack', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<HowMany of={4} value={6} onChange={onChange} />);
    await user.click(screen.getByRole('button', { name: 'More how many' }));
    expect(onChange.mock.calls).toEqual([[4]]);
    expect(tip()).toBeNull();
  });

  // Purpose: How many (Give, Drop, Move, Sell) says the approved words, with the stack's own count.
  it('How many says 1 at least, and the whole stack at most', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<HowMany of={6} value={6} onChange={noop} />);
    await user.click(screen.getByRole('button', { name: 'More how many' }));
    expect(tip()).toBe("6 at most.That's the whole stack.");
    await user.click(document.body);
    rerender(<HowMany of={6} value={1} onChange={noop} />);
    await user.click(screen.getByRole('button', { name: 'Less how many' }));
    expect(tip()).toBe('1 at least.To keep them all, close this.');
  });
});
