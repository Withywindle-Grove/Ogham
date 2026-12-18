// @vitest-environment jsdom
// The hit points box's − and + squares (#1133 B, I3; Francis, 2026-12-17: "minus and plus (no text, just icon)"). In
// plain words: each square draws the app's minus or plus icon and no text, keeps its spoken name, and still steps by 1.
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HpBox } from './HpBox.tsx';
import { Icon } from './icons.tsx';

afterEach(cleanup);

describe('the hit points box (I3)', () => {
  // Purpose: the squares are the minus and plus icons with no text, named for a screen reader, and each steps by one.
  it('draws the minus and plus icons, no text, and steps by one', async () => {
    const onStep = vi.fn();
    render(<HpBox hp={5} max={8} fills={[1, 1, 1, 1, 1, 0, 0, 0]} figureLabel="Hit points 5 of 8. Type a value" onFigure={() => undefined} onStep={onStep} />);
    const minus = screen.getByRole('button', { name: 'Take 1 damage' });
    const plus = screen.getByRole('button', { name: 'Heal 1' });
    expect(minus.textContent).toBe('');
    expect(plus.textContent).toBe('');
    const drawn = (name: 'minus' | 'plus') => {
      const view = render(<Icon name={name} size={24} />);
      const inner = view.container.querySelector('svg')!.innerHTML;
      view.unmount();
      return inner;
    };
    expect(minus.querySelector('svg')!.innerHTML).toBe(drawn('minus'));
    expect(plus.querySelector('svg')!.innerHTML).toBe(drawn('plus'));
    await userEvent.click(minus);
    await userEvent.click(plus);
    expect(onStep.mock.calls).toEqual([[-1], [1]]);
  });
});
