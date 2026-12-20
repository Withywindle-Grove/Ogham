// @vitest-environment jsdom
// The trait chips' uses (Design on PR #446; lsc-6, 91-E2 colour A): plain embers, the spent ones cold rings, and the
// words a screen reader hears.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TraitChips, type TraitChipItem } from './parts.tsx';

afterEach(cleanup);

const marks = (root: Element) => [...root.querySelectorAll('.embers__ember, .embers__spent')].map((m) => (m.classList.contains('embers__ember') ? 'ember' : 'ring'));

const chips = (chip: Partial<TraitChipItem>) =>
  render(
    <TraitChips
      groups={[{ id: 'class', title: 'Calling, Lantern keeper', chips: [{ key: 'c1', name: 'Ward the light', uses: 3, spent: 2, drawback: false, laterLevel: null, label: 'Ward the light, 3 uses each rest, 1 of 3 left', ...chip }] }]}
      onOpen={() => undefined}
    />,
  );

describe('uses on a trait chip (tc-2; lsc-6)', () => {
  // Purpose: a chip's uses show as plain embers, an ember a use left then a cold ring a spent one, hidden from a screen reader.
  it('draws a plain ember per use left, then a cold ring per spent one', () => {
    chips({});
    const chip = screen.getByRole('button', { name: /^Ward the light/ });
    const embers = chip.querySelector('.embers')!;
    expect(embers.classList.contains('embers--plain')).toBe(true);
    expect(embers.getAttribute('aria-hidden')).toBe('true');
    expect(marks(chip)).toEqual(['ember', 'ring', 'ring']);
    expect(chip.textContent).not.toMatch(/[●○]/);
  });

  // Purpose: past five uses one ember and one ring carry the counts, so a long chip stays short; no uses, no embers.
  it('counts past five, and draws no embers for a trait with no uses', () => {
    chips({ uses: 7, spent: 3 });
    expect(marks(screen.getByRole('button', { name: /^Ward the light/ }))).toEqual(['ember', 'ring']);
    expect(screen.getByRole('button', { name: /^Ward the light/ }).textContent).toContain('×4');
    cleanup();
    chips({ uses: 0, spent: 0 });
    expect(screen.getByRole('button', { name: /^Ward the light/ }).querySelector('.embers')).toBeNull();
  });

  // Purpose: the screen reader hears the chip's label (what's left in words), never the marks themselves.
  it('names the chip with what is left, the embers hidden', () => {
    chips({});
    expect(screen.getByRole('button', { name: 'Ward the light, 3 uses each rest, 1 of 3 left: open its entry' })).toBeTruthy();
  });
});
