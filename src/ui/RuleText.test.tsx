// A rule's tables and the keyboard (#1952; #1947). In plain words: a table wider than its box scrolls sideways, so the
// keyboard can reach the box; a table that fits is no stop; and a pop-up never opens on such a box. jsdom lays nothing
// out, so the test gives each box its widths; the real scroll is `tests/layout/ruleReaderTable.spec.ts`'s.
// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RuleBlock } from '../modules/expedition/placeRules.ts';
import { Dialog } from './Dialog.tsx';
import { RuleText } from './RuleText.tsx';

const table = (title: string): RuleBlock => ({ kind: 'table', title, columns: ['Way', 'Turns'], rows: [['Reeds', '3'], ['Mud', '999']] });

/** Every table's box is 300 px wide, its table `content` px. */
function widths(content: number) {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300);
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(content);
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("a rule's table and the keyboard", () => {
  // Purpose: a wide table is a named stop, by its title, or as "Table" where the pack gives none.
  it('is a stop where it is wider than its box, titled or not', () => {
    widths(480);
    render(<RuleText blocks={[table('Ways through'), table('')]} />);
    const stops = screen.getAllByRole('region');
    expect(stops.map((el) => [el.getAttribute('aria-label'), el.tabIndex])).toEqual([['Ways through', 0], ['Table', 0]]);
  });

  // Purpose: a table that fits adds no stop, so the keyboard and a screen reader pass it by as words.
  it('is no stop where it fits', () => {
    widths(300);
    const { container } = render(<RuleText blocks={[table('Ways through'), table('')]} />);
    expect(screen.queryAllByRole('region')).toEqual([]);
    expect(container.querySelectorAll('[tabindex]')).toHaveLength(0);
  });

  // Purpose: a pop-up whose first thing is a wide table still opens on its first control, or on its card with none.
  it('never takes a pop-up’s first focus', () => {
    widths(480);
    const { unmount } = render(
      <Dialog label="Rowing" onClose={() => undefined}>
        <RuleText blocks={[table('')]} />
        <button type="button">Show players</button>
      </Dialog>,
    );
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Show players' }));
    unmount();
    render(
      <Dialog label="Rowing" onClose={() => undefined}>
        <RuleText blocks={[table('')]} />
      </Dialog>,
    );
    expect(document.activeElement).toBe(screen.getByRole('dialog'));
  });
});
