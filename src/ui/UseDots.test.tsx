// @vitest-environment jsdom
// The use dots in a trait's sheet (ruled 2026-10-26; lsc-b3): since lsc-6 each dot is a plain ember (a use left) or a
// cold ring (a use spent), the app's one uses mark, and the dots keep their taps. Invented names only. Purposes:
//   1. The uses left are plain embers in one button, the uses spent cold rings in another, with no words on screen
//      (Francis, 2026-12-23); with none left, or none spent, that button is not there.
//   2. A tap on the embers marks one more use spent; a tap on the rings gives one back.
//   3. A screen reader hears the group's "Ember ward: 1 of 3 left" and each button's action.
//   4. Up to five uses in all each has its mark; past five both parts are one mark and "×N", so 999 uses are two marks.
//   5. When the last ember is used by keyboard, its button goes and the place moves to the rings' button;
//      someone who has moved on before the change arrives keeps their place.
//   6. Where the marks are counts, each button's name holds the count it shows, so a voice user can say it (#2210).
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UseDots } from './parts.tsx';

afterEach(cleanup);

describe('UseDots (lsc-b3)', () => {
  const marksOf = (button: HTMLElement) => {
    const embers = button.querySelector('.embers')!;
    expect(embers.classList.contains('embers--plain')).toBe(true);
    expect(embers.getAttribute('aria-hidden')).toBe('true');
    return [...embers.querySelectorAll('.embers__ember, .embers__spent')].map((m) => (m.classList.contains('embers__ember') ? 'ember' : 'ring'));
  };

  it('draws the uses left as embers in one button and the uses spent as rings in another, with no words', () => {
    const { container, rerender } = render(<UseDots name="Ember ward" uses={3} spent={2} onChange={() => undefined} />);
    expect(screen.getAllByRole('button').map(marksOf)).toEqual([['ember'], ['ring', 'ring']]);
    expect(container.textContent).toBe('');
    rerender(<UseDots name="Ember ward" uses={3} spent={0} onChange={() => undefined} />);
    expect(screen.getAllByRole('button').map(marksOf)).toEqual([['ember', 'ember', 'ember']]);
    rerender(<UseDots name="Ember ward" uses={3} spent={3} onChange={() => undefined} />);
    expect(screen.getAllByRole('button').map(marksOf)).toEqual([['ring', 'ring', 'ring']]);
  });

  it('leaves the place of someone who has moved on before the change arrives', async () => {
    let arrive = () => undefined as void;
    function Slow() {
      const [spent, setSpent] = useState(1);
      return (
        <>
          <UseDots name="Ember ward" uses={2} spent={spent} onChange={(n) => (arrive = () => setSpent(n))} />
          <button type="button">Got it</button>
        </>
      );
    }
    render(<Slow />);
    const user = userEvent.setup();
    screen.getByRole('button', { name: 'Use Ember ward' }).focus();
    await user.keyboard('{Enter}');
    screen.getByRole('button', { name: 'Got it' }).focus();
    act(() => arrive());
    expect(screen.queryByRole('button', { name: 'Use Ember ward' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Got it' }));
  });

  it('draws both parts as one mark and its count past five uses in all', () => {
    const { container, rerender } = render(<UseDots name="Ember ward" uses={5} spent={2} onChange={() => undefined} />);
    expect(screen.getAllByRole('button').map(marksOf)).toEqual([['ember', 'ember', 'ember'], ['ring', 'ring']]);
    rerender(<UseDots name="Ember ward" uses={6} spent={2} onChange={() => undefined} />);
    expect(container.textContent).toBe('×4×2');
    rerender(<UseDots name="Ember ward" uses={999} spent={998} onChange={() => undefined} />);
    expect(screen.getAllByRole('button').map(marksOf)).toEqual([['ember'], ['ring']]);
    expect(container.textContent).toBe('×1×998');
  });

  it('names each button with the count it shows past five uses, and with none up to five', () => {
    const { rerender } = render(<UseDots name="Ember ward" uses={999} spent={998} onChange={() => undefined} />);
    const names = () => screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'));
    expect(names()).toEqual(['Use Ember ward, ×1 left', 'Give back a use of Ember ward, ×998 used']);
    for (const button of screen.getAllByRole('button')) expect(button.getAttribute('aria-label')).toContain(button.textContent);
    rerender(<UseDots name="Ember ward" uses={5} spent={2} onChange={() => undefined} />);
    expect(names()).toEqual(['Use Ember ward', 'Give back a use of Ember ward']);
  });

  it('moves a keyboard’s place to the rings when the last ember is used', async () => {
    function Live() {
      const [spent, setSpent] = useState(1);
      return <UseDots name="Ember ward" uses={2} spent={spent} onChange={setSpent} />;
    }
    render(<Live />);
    const user = userEvent.setup();
    screen.getByRole('button', { name: 'Use Ember ward' }).focus();
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('button', { name: 'Use Ember ward' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Give back a use of Ember ward' }));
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
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Use Ember ward', 'Give back a use of Ember ward']);
  });
});
