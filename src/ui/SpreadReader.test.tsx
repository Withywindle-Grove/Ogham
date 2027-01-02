// @vitest-environment jsdom
// The spread's reader (FX2-11a, #752; one page that scrolls, #2118): what a player reads in a class's or kindred's
// entry. What stays in view as it scrolls needs a real browser (tests/layout/fx2-spread-pages.spec.ts). Invented text
// only (hard rule 2).
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RuleBlock } from '../modules/library/ruleText.ts';
import { Dialog } from './Dialog.tsx';
import { ownLevelRow } from './ownLevelRow.ts';
import { SpreadReader } from './SpreadReader.tsx';

type Table = Extract<RuleBlock, { kind: 'table' }>;
const table = (columns: string[], rows: string[][], die: string | null = null): Table => ({ kind: 'table', title: 'Warden advancement', die, columns, rows });

describe("the character's own level's row (fx2-18)", () => {
  // Purpose: in a table whose first column is the level, the row holding the character's level is the one marked,
  // whether it gives one level or a span of them.
  it('finds the level by a single level or a span', () => {
    expect(ownLevelRow(table(['Level', 'Experience'], [['1', '0'], ['2', '1,600'], ['3', '3,200']]), 3)).toBe(2);
    expect(ownLevelRow(table(['Level', 'Stone'], [['1 to 4', '13'], ['5 to 8', '11']]), 3)).toBe(0);
    expect(ownLevelRow(table(['Level', 'Stone'], [['1-4', '13'], ['5+', '11']]), 9)).toBe(1);
  });

  // Purpose: a table rolled on, one whose first column is not the level, or one with a row that is not a level, marks
  // no row; nor does any table where there is no character (creation).
  it('marks nothing in any other table', () => {
    expect(ownLevelRow(table(['d6', 'Name'], [['1', 'Wren'], ['3', 'Tam']], 'd6'), 3)).toBeNull();
    expect(ownLevelRow(table(['Roll', 'The dead'], [['3 or less', 'Nothing.'], ['4 to 8', 'Falter.']]), 3)).toBeNull();
    expect(ownLevelRow(table(['Level', 'Title'], [['1', 'Lamp boy'], ['Any', 'Warden']]), 1)).toBeNull();
    expect(ownLevelRow(table(['Level', 'Experience'], [['1', '0'], ['3', '3,200']]), undefined)).toBeNull();
    expect(ownLevelRow(table(['Level', 'Experience'], [['1', '0'], ['2', '1,600']]), 999)).toBeNull();
  });
});

const BLOCKS: RuleBlock[] = [
  { kind: 'lead', lead: 'Prime score', text: 'Grit' },
  { kind: 'lead', lead: 'Hit dice', text: '1d6 a level' },
  { kind: 'p', text: 'It burns out (see [[rule:light-and-dark|Light and dark]]); a [[item:storm-lantern|storm lantern]] is the first charge.' },
  table(['Level', 'Experience'], [['1', '0'], ['2', '1,600'], ['3', '3,200']]),
  { kind: 'h', text: 'After reaching level 8' },
  { kind: 'p', text: 'A warden may raise a lantern-house.' },
];

const open = (props: Partial<Parameters<typeof SpreadReader>[0]> = {}) => {
  render(
    <Dialog label="Lantern Warden" onClose={() => {}}>
      <SpreadReader name="Lantern Warden" blocks={BLOCKS} source="Fen Almanac, pp. 18 to 19" {...props} />
    </Dialog>,
  );
  return screen.getByRole('dialog', { name: 'Lantern Warden' });
};

afterEach(cleanup);

describe('the spread on one page (#2118)', () => {
  // Purpose: every block of the spread is there at once, in the book's order, and the source line ends the words.
  it('shows the whole spread in order, the source line last', () => {
    const dialog = open();
    const words = within(dialog).getByRole('group', { name: 'Lantern Warden' });
    const text = words.textContent ?? '';
    const order = ['Prime score', 'Hit dice', 'It burns out', 'Warden advancement', 'After reaching level 8', 'A warden may raise a lantern-house.', 'From your setting’s rules: Fen Almanac, pp. 18 to 19.'].map((s) => text.indexOf(s));
    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(words.lastElementChild?.textContent).toBe('From your setting’s rules: Fen Almanac, pp. 18 to 19.');
  });

  // Purpose: the ✕ is the only button of a pop-up that is only read: no page arrows, no page count, no foot.
  it('has no button but the ✕, no page count and no foot', () => {
    const dialog = open();
    expect(within(dialog).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Close']);
    expect(dialog.textContent).not.toMatch(/\d of \d/);
    expect(dialog.querySelector('.dialog__actions')).toBeNull();
  });

  // Purpose: a caller's own button (Pick) stands in the foot, the pop-up's last part, which
  // is what keeps it in view.
  it("puts the caller's button in the foot, last", () => {
    const dialog = open({ foot: <button type="button">Pick</button> });
    expect(dialog.lastElementChild?.classList.contains('dialog__actions')).toBe(true);
    expect(within(dialog.lastElementChild as HTMLElement).getByRole('button', { name: 'Pick' })).toBeTruthy();
  });

  // Purpose: the words take focus as the pop-up opens, not a link or a table that may be out of sight, so the arrow
  // keys scroll from the top.
  it('opens with focus on the words', () => {
    const dialog = open({ links: { canOpen: () => true, onOpen: () => {} } });
    expect(document.activeElement).toBe(within(dialog).getByRole('group', { name: 'Lantern Warden' }));
  });

  // Purpose: the character's own level's row is bold (marked, and said as "your level"); without a level none is.
  it("marks the character's own level's row", () => {
    const marked = open({ level: 3 }).querySelectorAll('tr.book-table__marked');
    expect(marked).toHaveLength(1);
    expect(marked[0]?.textContent).toContain('3,200');
    expect(marked[0]?.textContent).toContain('your level');
    cleanup();
    expect(open().querySelector('tr.book-table__marked')).toBeNull();
  });

  // Purpose: a link the caller can open is a tap that opens its entry; one it can't (a rule, no ids yet) is its label;
  // no mark shows raw.
  it('opens a link it can, and shows the label of one it cannot', async () => {
    const onOpen = vi.fn();
    const dialog = open({ links: { canOpen: (link) => link.kind === 'item', onOpen } });
    await userEvent.click(within(dialog).getByRole('link', { name: 'storm lantern' }));
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ kind: 'item', id: 'storm-lantern' }));
    expect(within(dialog).queryByRole('link', { name: 'Light and dark' })).toBeNull();
    expect(dialog.textContent).toContain('Light and dark');
    expect(dialog.textContent).not.toContain('[[');
  });

  // Purpose (#2195): a link in a bold start or a heading is a tap where the reader can open it, else its label; a
  // table's title and heads are always the label; none shows raw, in the lines the spread opens with or below them.
  it('reads a link in a bold start, a heading and a table', async () => {
    const blocks: RuleBlock[] = [
      { kind: 'lead', lead: '[[item:reed-token|Reed token]]', text: 'Given at the first lamp.' },
      { kind: 'lead', lead: 'Oath', text: 'Sworn to the [[rule:lamp|lamp]].' },
      { kind: 'h', text: 'The [[item:storm-lantern|storm lantern]]' },
      { kind: 'lead', lead: 'Under [[rule:oath|oath]]', text: 'No lamp goes out.' },
      { ...table(['[[rule:levels|Level]]', 'Experience'], [['1', '0'], ['[[rule:levels|2]]', '1,600']]), title: 'The [[rule:climb|climb]]' },
    ];
    const onOpen = vi.fn();
    const dialog = open({ blocks, level: 2, links: { canOpen: (link) => link.kind === 'item', onOpen } });
    expect(dialog.innerHTML).not.toContain('[[');
    expect(within(dialog).getByRole('heading', { name: 'The storm lantern' })).toBeTruthy();
    expect(within(dialog).getByRole('region', { name: 'The climb' })).toBeTruthy();
    expect(dialog.textContent).toContain('Under oath');
    expect(dialog.querySelector('tr.book-table__marked')?.textContent).toContain('1,600');
    await userEvent.click(within(dialog).getByRole('link', { name: 'Reed token' }));
    await userEvent.click(within(dialog).getByRole('link', { name: 'storm lantern' }));
    expect(onOpen.mock.calls.map(([link]) => link.id)).toEqual(['reed-token', 'storm-lantern']);
  });

  // Purpose: with no links given (creation), every link is its label.
  it('shows every link as its label without links', () => {
    const dialog = open();
    expect(within(dialog).queryByRole('link')).toBeNull();
    expect(dialog.textContent).toContain('storm lantern');
    expect(dialog.textContent).not.toContain('[[');
  });
});
