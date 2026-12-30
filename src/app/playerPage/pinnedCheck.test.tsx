// @vitest-environment jsdom
// A pinned skill's tile: the whole roll, or its short form where the name would wrap (Francis, 29 Dec 2026, "use A, except
// where text would go to two lines, then use B"; #2532). The widths in a real browser are
// tests/layout/playerPageRight.spec.ts's. Invented names and numbers.
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pinnedFit, PinnedCheck } from './PinnedCheck.tsx';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const sizes = { gap: 8, name: 100, word: 60, whole: 90, short: 50, atTimes: 0 };

describe('the whole roll or its short form (#2532)', () => {
  // Purpose: the whole roll stands while the name keeps one line beside it, and the short form from the first width where
  // it would not.
  it('takes the short form only where the name would wrap', () => {
    expect(pinnedFit({ ...sizes, room: 199 })).toEqual({ short: false, under: false, over: false });
    expect(pinnedFit({ ...sizes, room: 198 })).toEqual({ short: true, under: false, over: false });
  });

  // Purpose: a word of the name is never broken: where the longest one has no room beside the short form, the name stands
  // over it, and a situation's words under both.
  it('sets the name over the roll where a word of it would break', () => {
    expect(pinnedFit({ ...sizes, room: 119 })).toEqual({ short: true, under: false, over: false });
    expect(pinnedFit({ ...sizes, room: 118 })).toEqual({ short: true, under: false, over: true });
    expect(pinnedFit({ ...sizes, name: 60, atTimes: 45, room: 118 })).toEqual({ short: true, under: true, over: true });
  });

  // Purpose: a target for a situation never takes the whole roll away, nor makes the name wrap: it goes on its own line.
  it('puts the words for a situation on their own line where they would make the name wrap', () => {
    expect(pinnedFit({ ...sizes, atTimes: 120, room: 229 })).toEqual({ short: false, under: false, over: false });
    expect(pinnedFit({ ...sizes, atTimes: 120, room: 228 })).toEqual({ short: false, under: true, over: false });
    expect(pinnedFit({ ...sizes, atTimes: 45, room: 170 })).toEqual({ short: true, under: false, over: false });
  });
});

describe('a pinned skill’s tile (#2532)', () => {
  const chance = { hits: 1, sides: 6 };
  const seen = (check: Parameters<typeof PinnedCheck>[0]['check']) => {
    const { container } = render(<PinnedCheck name="Hark" check={check} />);
    return [...container.children].filter((el) => el.getAttribute('aria-hidden') !== 'true').map((el) => el.textContent);
  };

  // Purpose: the parts stand in order: the name, the roll, then each target that holds only at times.
  it('shows the name, the roll and each target for a situation', () => {
    expect(seen({ shown: '6+', chance, atTimes: [{ shown: '5+', when: 'foraging' }] })).toEqual(['Hark', '6+ on 1d6', '5+ when foraging']);
    cleanup();
    expect(seen({ shown: '2-in-6', chance: { hits: 2, sides: 6 } })).toEqual(['Hark', '2-in-6']);
    cleanup();
    expect(seen({ shown: '35%', chance: { hits: 35, sides: 100 } })).toEqual(['Hark', '35%']);
  });

  // Purpose: in a tile too narrow for the whole roll, the first thing drawn is already the short form.
  it('is short from the first render where the tile is narrow', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const width = this.classList.contains('pinned-check__ruler') ? 150 : 90;
      return { width } as DOMRect;
    });
    expect(seen({ shown: '6+', chance })).toEqual(['Hark', '6+']);
  });

  // Purpose: a percent has its two dice before it, and stands alone where the tile has no room for them (#2555).
  it('shows a percent with its dice, and alone where the tile is narrow', () => {
    const dice = () => document.querySelectorAll('.pinned-check__figure:not(.pinned-check__ruler *) .die-glyph--d100').length;
    const check = { shown: '35%', chance: { hits: 35, sides: 100 } };
    seen(check);
    expect(dice()).toBe(1);
    cleanup();
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return { width: this.classList.contains('pinned-check__ruler') ? 150 : 90 } as DOMRect;
    });
    expect(seen(check)).toEqual(['Hark', '35%']);
    expect(dice()).toBe(0);
  });
});
