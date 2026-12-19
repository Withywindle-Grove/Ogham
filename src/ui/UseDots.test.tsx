// @vitest-environment jsdom
// The use dots in a trait's sheet (ruled 2026-10-26; lsc-b3): since lsc-6 each dot is a plain ember (a use left) or a
// cold ring (a use spent), the app's one uses mark, and the dots keep their taps. Invented names only. Purposes:
//   1. Each use is its own 44 px button holding one plain ember while it is left, one cold ring once spent.
//   2. A tap on an ember marks one more use spent; a tap on a ring gives one back.
//   3. A screen reader hears the group's "Ember ward: 1 of 3 left" and each button's action, never the marks.
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UseDots } from './parts.tsx';

afterEach(cleanup);

describe('UseDots (lsc-b3)', () => {
  it('draws a plain ember a use left and a cold ring a use spent, one to a button', () => {
    render(<UseDots name="Ember ward" uses={3} spent={2} onChange={() => undefined} />);
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(3);
    const marks = buttons.map((b) => {
      const embers = b.querySelector('.embers')!;
      expect(embers.classList.contains('embers--plain')).toBe(true);
      expect(embers.getAttribute('aria-hidden')).toBe('true');
      return embers.querySelector('.embers__ember') ? 'ember' : 'ring';
    });
    expect(marks).toEqual(['ember', 'ring', 'ring']);
    expect(buttons.map((b) => b.textContent)).toEqual(['', '', '']);
  });

  it('marks a use on an ember’s tap and gives one back on a ring’s', async () => {
    const onChange = vi.fn();
    render(<UseDots name="Ember ward" uses={3} spent={1} onChange={onChange} />);
    const user = userEvent.setup();
    await user.click(screen.getAllByRole('button', { name: 'Use Ember ward' })[0]!);
    expect(onChange).toHaveBeenLastCalledWith(2);
    await user.click(screen.getByRole('button', { name: 'Give back a use of Ember ward' }));
    expect(onChange).toHaveBeenLastCalledWith(0);
  });

  it('is heard as what is left and each button’s action', () => {
    render(<UseDots name="Ember ward" uses={3} spent={2} onChange={() => undefined} />);
    expect(screen.getByRole('group', { name: 'Ember ward: 1 of 3 left' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Give back a use of Ember ward' })).toHaveLength(2);
  });
});
