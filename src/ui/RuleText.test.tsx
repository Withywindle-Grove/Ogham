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

describe("the character's own level's row (#2530)", () => {
  const levels: RuleBlock = { kind: 'table', title: 'Reach', columns: ['Level', 'Reach'], rows: [['1 to 2', '10 paces'], ['3 to 5', '20 paces'], ['6+', '40 paces']] };
  const own = (root: HTMLElement) => [...root.querySelectorAll('.rule-text__own')].map((el) => el.textContent);

  // Purpose: in a table by level, in a box too, the row that holds the character's level is marked and said; a table
  // that is rolled on marks none, whatever its head, and without a level no table does.
  it('is marked in a table by level, and in no other', () => {
    const blocks: RuleBlock[] = [levels, { ...levels, byRoll: true }, table('Ways'), { kind: 'box', title: '', blocks: [levels] }];
    const { container, rerender } = render(<RuleText blocks={blocks} level={9} />);
    expect(own(container)).toEqual(['6+, your level40 paces', '6+, your level40 paces']);
    rerender(<RuleText blocks={blocks} />);
    expect(own(container)).toEqual([]);
  });
});

describe("an ability's text in its pop-up (#2536)", () => {
  const blocks: RuleBlock[] = [
    { kind: 'p', lead: 'Range:', text: 'Within sight.' },
    { kind: 'p', lead: 'Barrow kings', text: 'Never.' },
    { kind: 'list', items: ['8 or lower: Nothing.', '9–17: They stop: all.', '18+: Gone.', 'Reeds: They bend.', '3 eels'] },
  ];

  // Purpose: a lead-in with a colon is a label with no pointer, any other keeps the pointer; a list has pointers, and only
  // a roll result that starts an item is bold; no word is lost.
  it('has labels, pointers and bold roll results', () => {
    const { container } = render(<RuleText marked="ability" blocks={blocks} />);
    expect([...container.querySelectorAll('.book-label')].map((el) => el.textContent)).toEqual(['Range:']);
    expect(container.querySelectorAll('.rule-text__p--lead')).toHaveLength(1);
    expect(container.querySelectorAll('.rule-text__list--pointers')).toHaveLength(1);
    expect([...container.querySelectorAll('li strong')].map((el) => el.textContent)).toEqual(['8 or lower:', '9–17:', '18+:']);
    expect([...container.querySelectorAll('li')].map((el) => el.textContent)).toEqual(['8 or lower: Nothing.', '9–17: They stop: all.', '18+: Gone.','Reeds: They bend.', '3 eels']);
  });

  // Purpose: the book's own bold and italics print in an ability's label paragraph and list, also after a bold roll
  // result; no mark ever shows as raw signs.
  it("prints the book's bold and italics, never their marks", () => {
    const marked: RuleBlock[] = [
      { kind: 'p', lead: 'Range:', text: 'Within [[mark:b|sight]].' },
      { kind: 'list', items: ['8 or lower: [[mark:i|Nothing]].', 'Reeds [[mark:b|bend]].'] },
    ];
    const { container } = render(<RuleText marked="ability" blocks={marked} />);
    expect(container.textContent).toBe('Range: Within sight.8 or lower: Nothing.Reeds bend.');
    expect([...container.querySelectorAll('b, i')].map((el) => el.textContent)).toEqual(['sight', 'Nothing', 'bend']);
    expect(container.querySelector('li strong')!.textContent).toBe('8 or lower:');
  });

  // Purpose: a spell's text stays as it was: every lead-in has the pointer, and a list has bullets with nothing in bold.
  it("leaves a spell's text as it was", () => {
    const { container } = render(<RuleText marked blocks={blocks} />);
    expect(container.querySelectorAll('.rule-text__p--lead')).toHaveLength(2);
    expect(container.querySelector('.book-label, .rule-text__list--pointers, li strong')).toBeNull();
  });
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
