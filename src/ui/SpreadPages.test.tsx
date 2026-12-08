// @vitest-environment jsdom
// The spread's pages (FX2-11a, #752): what a player reads in a class's or kindred's pages. The page breaks and the
// chevrons need a real browser's measures (tests/layout/fx2-spread-pages.spec.ts); here, without layout, every block
// sits on one page. Invented text only (hard rule 2).
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RuleBlock } from '../modules/library/ruleText.ts';
import { Dialog } from './Dialog.tsx';
import { ownLevelRow, SpreadPages } from './SpreadPages.tsx';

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

const open = (links?: Parameters<typeof SpreadPages>[0]['links'], level?: number) => {
  const onClose = vi.fn();
  render(
    <Dialog label="Lantern Warden" onClose={onClose}>
      <SpreadPages name="Lantern Warden" blocks={BLOCKS} source="Fen Almanac, pp. 18 to 19" {...(level !== undefined ? { level } : {})} {...(links ? { links } : {})} foot={<button type="button" className="button-secondary" onClick={onClose}>Got it</button>} />
    </Dialog>,
  );
  return { dialog: screen.getByRole('dialog', { name: 'Lantern Warden' }), onClose };
};
// The page shown (the copy measured out of sight is inert and hidden).
const page = (dialog: HTMLElement) => within(dialog.querySelector<HTMLElement>('.spread-pages__column > .spread-pages__stack')!);

afterEach(cleanup);

describe('the pages (FX2-11a)', () => {
  // Purpose: the spread opens on its first page with the header block, the words, the table and the after-level text
  // under its heading, the source line reading the pack's pages, and Got it at the foot; no tabs.
  it('shows the spread, its source and Got it', () => {
    const { dialog } = open();
    const shown = page(dialog);
    expect(shown.getByText('Prime score')).toBeTruthy();
    expect(shown.getByRole('heading', { name: 'After reaching level 8' })).toBeTruthy();
    expect(shown.getByText('A warden may raise a lantern-house.')).toBeTruthy();
    expect(within(dialog).getByText('From your setting’s rules: Fen Almanac, pp. 18 to 19.')).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Got it' })).toBeTruthy();
    expect(within(dialog).queryByRole('tab')).toBeNull();
    // One page: no count and no chevrons.
    expect(dialog.querySelector('.spread-pages__count')).toBeNull();
    expect(within(dialog).queryByRole('button', { name: /^Page \d/ })).toBeNull();
  });

  // Purpose: the character's own level's row is bold (marked, and said as "your level"); without a level none is.
  it("marks the character's own level's row", () => {
    const { dialog } = open(undefined, 3);
    const marked = dialog.querySelector('.spread-pages__column > .spread-pages__stack tr.book-table__marked');
    expect(marked?.textContent).toContain('3,200');
    expect(marked?.textContent).toContain('your level');
  });

  // Purpose: a link the caller can open is a tap that opens its entry; one it can't (a rule, no ids yet) is its label;
  // with no links at all, every link is its label and no mark shows raw.
  it('opens a link it can, and shows the label of one it cannot', async () => {
    const onOpen = vi.fn();
    const { dialog } = open({ canOpen: (link) => link.kind === 'item', onOpen });
    const shown = page(dialog);
    await userEvent.click(shown.getByRole('link', { name: 'storm lantern' }));
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ kind: 'item', id: 'storm-lantern' }));
    expect(shown.queryByRole('link', { name: 'Light and dark' })).toBeNull();
    expect(dialog.textContent).not.toContain('[[');
  });
});
