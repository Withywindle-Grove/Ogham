// @vitest-environment jsdom
// The book table's variant "tile" (the standard look, std-15; #2515): what a screen reader and the page find in it. How it
// is drawn is checked in a browser (tests/layout/xpPagesLook.spec.ts). Invented names only (hard rule 2).
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { BookTable } from './BookTable.tsx';

afterEach(cleanup);

const PROPS = { title: 'Party XP by source', head: ['Source', 'XP'], rows: [['Bog lurkers', '180'], ['All', '180']], marked: 1 };

describe('the book table on a tile', () => {
  // Purpose: on a tile the title bar is not seen, as a heading stands over it, and still names the table; its box is the
  // shared raised tile; the last row stays the marked one.
  it('keeps its name for a screen reader, with no bar', () => {
    render(<BookTable {...PROPS} tile />);
    const table = screen.getByRole<HTMLTableElement>('table', { name: 'Party XP by source' });
    expect(table.caption!.className).toBe('visually-hidden');
    expect(table.parentElement!.classList.contains('tile-surface')).toBe(true);
    expect(table.querySelector('.book-table__marked')!.textContent).toBe('All180');
  });

  // Purpose: every other book table keeps its bar and stands on no tile.
  it('changes no other table', () => {
    render(<BookTable {...PROPS} />);
    const table = screen.getByRole<HTMLTableElement>('table', { name: 'Party XP by source' });
    expect(table.caption!.className).toBe('');
    expect(table.parentElement!.className).toBe('book-table__box');
  });
});
