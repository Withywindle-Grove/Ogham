// @vitest-environment jsdom
// The trait chips' spent uses (Design on PR #446; since lsc-6 the embers, a cold ring a use spent), and the words a
// screen reader hears.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TraitChips, type TraitChipItem } from './parts.tsx';

afterEach(cleanup);

const chipWith = (uses: number, spent: number): TraitChipItem => ({ key: 'c1', name: 'Ward the light', uses, spent, drawback: false, laterLevel: null, label: 'Ward the light' });
const marks = (root: Element) => [...root.querySelectorAll('.embers__ember, .embers__spent')].map((m) => (m.classList.contains('embers__ember') ? 'ember' : 'ring'));

describe('the uses on a trait chip (tc-2; lsc-6)', () => {
  // Purpose: past five uses the embers turn to counts ("×4", "×3"), so a long chip stays short, and nothing spent shows
  // no ring.
  it('counts past five with one ember and one ring, and shows no ring with nothing spent', () => {
    const many = render(<TraitChips groups={[{ id: 'class', title: 'Calling', chips: [chipWith(7, 3)] }]} onOpen={() => undefined} />).container;
    expect(marks(many)).toEqual(['ember', 'ring']);
    expect(many.querySelector('.embers')!.textContent).toBe('×4×3');
    cleanup();
    const none = render(<TraitChips groups={[{ id: 'class', title: 'Calling', chips: [chipWith(2, 0)] }]} onOpen={() => undefined} />).container;
    expect(marks(none)).toEqual(['ember', 'ember']);
  });

  // Purpose: the screen reader hears the chip's label (what's left in words), never the dots themselves.
  it('names the chip with what is left, the dots hidden', () => {
    render(
      <TraitChips
        groups={[{ id: 'class', title: 'Calling, Lantern keeper', chips: [{ key: 'c1', name: 'Ward the light', uses: 3, spent: 2, drawback: false, laterLevel: null, label: 'Ward the light, 3 uses each rest, 1 of 3 left' }] }]}
        onOpen={() => undefined}
      />,
    );
    expect(screen.getByRole('button', { name: 'Ward the light, 3 uses each rest, 1 of 3 left: open its entry' })).toBeTruthy();
  });
});
