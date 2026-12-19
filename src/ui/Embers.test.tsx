// @vitest-environment jsdom
// The embers (loop 9a, RC-5 #983; spec magic-tab-read-and-cast, Solution: Embers; frames 84-L1 and 84-M, approved
// 2026-12-10, mt-23, mt-25). Invented counts only. Purposes, each a plain sentence:
//   1. A casting left is a glowing ember and a spent one a cold ring, the left ones first, as many of each as there are.
//   2. The ember takes the caster's kind: arcane (blue), divine (gold), or none (the muted ink); a spent ring is the same
//      for every kind.
//   3. The marks are hidden from a screen reader: the row's or tile's own words say what is left.
//   4. Past five castings, one ember and one ring carry the counts ("×98", "×1"), so 999 never spills a row.
//   5. The tile's embers are the large size; a row's are the small one.
//   6. A count of uses that is neither arcane nor divine takes the plain kind, verdigris green (lsc-6); past five as
//      every kind; where the words left the row, `said` gives them to a screen reader alone.
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Embers } from './Embers.tsx';

afterEach(cleanup);

const marks = (root: HTMLElement) => [...root.querySelectorAll('.embers__ember, .embers__spent')].map((m) => (m.classList.contains('embers__ember') ? 'ember' : 'ring'));

describe('the embers (mt-23, mt-25)', () => {
  it('draws an ember a casting left, then a cold ring a casting spent', () => {
    const { container } = render(<Embers left={2} spent={1} kind="arcane" />);
    expect(marks(container)).toEqual(['ember', 'ember', 'ring']);
  });

  it('colours the embers by the kind of caster, and never the spent rings', () => {
    for (const kind of ['arcane', 'divine', null] as const) {
      const { container, unmount } = render(<Embers left={1} spent={1} kind={kind} />);
      expect(container.querySelector('.embers')!.classList.contains(`embers--${kind ?? 'none'}`)).toBe(true);
      unmount();
    }
  });

  it('is hidden from a screen reader', () => {
    const { container } = render(<Embers left={1} spent={0} kind="divine" />);
    expect(container.querySelector('.embers')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('counts past five with one ember and one ring', () => {
    const { container } = render(<Embers left={98} spent={1} kind="arcane" />);
    expect(marks(container)).toEqual(['ember', 'ring']);
    expect(container.textContent).toContain('×98');
    expect(container.textContent).toContain('×1');
    cleanup();
    const all = render(<Embers left={0} spent={999} kind="arcane" />);
    expect(marks(all.container)).toEqual(['ring']);
    expect(all.container.textContent).toContain('×999');
  });

  it('draws five or fewer one by one, with no count', () => {
    const { container } = render(<Embers left={3} spent={2} kind="divine" />);
    expect(marks(container)).toHaveLength(5);
    expect(container.textContent).not.toContain('×');
  });

  it('is small on a row and large in a tile', () => {
    const { container } = render(<Embers left={1} spent={0} kind="arcane" size="large" />);
    expect(container.querySelector('.embers--large')).not.toBeNull();
    cleanup();
    const row = render(<Embers left={1} spent={0} kind="arcane" />);
    expect(row.container.querySelector('.embers--large')).toBeNull();
  });
});

describe('the plain ember, the one mark for uses (lsc-6; 91-E1, 91-E2 colour A)', () => {
  it('draws a use that is neither arcane nor divine in the plain kind, its rings as every kind’s', () => {
    const { container } = render(<Embers left={2} spent={1} kind="plain" />);
    expect(container.querySelector('.embers')!.classList.contains('embers--plain')).toBe(true);
    expect(container.querySelector('.embers--none')).toBeNull();
    expect(marks(container)).toEqual(['ember', 'ember', 'ring']);
  });

  it('counts past five in the plain kind as in the others', () => {
    const { container } = render(<Embers left={98} spent={1} kind="plain" />);
    expect(marks(container)).toEqual(['ember', 'ring']);
    expect(container.textContent).toBe('×98×1');
  });

  // The words come just before the marks: after the marks' inline box a browser puts a space before their comma.
  it('says the words the row no longer shows to a screen reader only, just before the hidden marks', () => {
    const { container } = render(<Embers left={1} spent={0} kind="plain" said=", 1 of 1 left, back each day" />);
    expect(container.querySelector('.embers')!.getAttribute('aria-hidden')).toBe('true');
    const said = container.querySelector('.visually-hidden')!;
    expect(said.textContent).toBe(', 1 of 1 left, back each day');
    expect(said.nextElementSibling).toBe(container.querySelector('.embers'));
  });

  it('adds no hidden words without `said`', () => {
    const { container } = render(<Embers left={1} spent={0} kind="plain" />);
    expect(container.querySelector('.visually-hidden')).toBeNull();
  });
});
