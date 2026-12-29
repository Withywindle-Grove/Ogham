// @vitest-environment jsdom
// LU3 (#826; lu-3, lu-6; frame 75-A2, approved 2026-12-08): the Party XP pop-up, opened from Experience
// (playerPage/PlayerPageLevel.test.tsx), and the title the level tile says. Invented names only.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PartyXpLine } from '../../modules/characters/partyXp.ts';
import { partyXpOf, type PartyXpPart } from '../../modules/characters/partyXpRead.ts';
import { xpSourcesOf } from '../../modules/library/levelUpRules.ts';
import { levelTitle, PartyXpSheet } from './PlayerLevel.tsx';

afterEach(cleanup);

const xpLine = (over: Partial<PartyXpLine>): PartyXpLine => ({
  id: `l-${over.what ?? 'x'}`,
  campaignId: 'c',
  source: 'foes',
  amount: 35,
  what: 'Bog lurker',
  from: null,
  sharedIn: null,
  removed: false,
  undone: false,
  version: 1,
  createdAt: '',
  ...over,
});
const fenSources = xpSourcesOf([{ xp: { sources: [{ id: 'exploration', name: 'Exploration' }] } }]);
const party = (lines: PartyXpLine[], notCounted: string[] = []): PartyXpPart => ({
  view: partyXpOf(lines, fenSources, notCounted),
  rule: ['Experience is won by those who come home alive. Treasure is counted when it is brought to safety, and only once.'],
  source: 'Fen Almanac, p. 31',
});

// Purpose: the class beside the level, or "Level N" with no class; 0 and 999 as they are.
it('says the class and the level, or the level alone', () => {
  expect([levelTitle('Lantern Warden', 0), levelTitle(' Lantern Warden ', 999), levelTitle('', 2)]).toEqual(['Lantern Warden, level 0', 'Lantern Warden, level 999', 'Level 2']);
});

describe('the Party XP pop-up (LU3, 75-A2)', () => {
  // Purpose (75-A2, lu-3, lu-6): the book pop-up has its words, one row a source that holds XP with what fed it, the sum
  // "All" in bold, the treasure not counted yet, the pack's words, its page behind ⓘ as the ⓘ's name (#1330 D6), and ✕
  // closes it.
  it('shows the sources as a book pop-up, and ✕ closes it', () => {
    const onClose = vi.fn();
    render(<PartyXpSheet part={party([xpLine({}), xpLine({ what: 'Reed hag', amount: 5 }), xpLine({ source: 'exploration', amount: 20, what: 'The hidden shrine' })], ['Silver chalice'])} onClose={onClose} />);
    const pop = screen.getByRole('dialog', { name: 'Party XP' });
    expect(within(pop).getByText('Shared by the party until the GM gives it out, back in a safe place.')).toBeTruthy();
    const table = within(pop).getByRole('table', { name: 'Party XP by source' });
    const cells = within(table)
      .getAllByRole('row')
      .map((r) => Array.from(r.querySelectorAll('th, td')).map((c) => c.textContent));
    expect(cells).toEqual([
      ['Source', 'What', 'XP'],
      ['Foes', 'Bog lurker, Reed hag', '40'],
      ['Exploration', 'The hidden shrine', '20'],
      ['All', '', '60'],
    ]);
    expect(table.querySelector('.book-table__marked')?.textContent).toBe('All60');
    expect(within(pop).getByText('Not counted yet: Silver chalice. Treasure counts once, when it reaches a settlement.')).toBeTruthy();
    expect(within(pop).getByText(/^Experience is won by those who come home alive/).closest('.party-xp__rule')?.querySelector('.info-button')).toBeTruthy();
    expect(within(pop).queryByText(/Fen Almanac, p\. 31/)).toBeNull();
    expect(within(pop).getByRole('button', { name: 'From your setting: Fen Almanac, p. 31' }).className).toBe('info-button');
    fireEvent.click(within(pop).getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  // Purpose (messy data): five-digit XP reads with its comma; no treasure line when nothing waits; no words of the
  // pack's own when it has none.
  it('reads 99,999 with its comma, and leaves out the lines it has nothing for', () => {
    render(<PartyXpSheet part={{ ...party([xpLine({ amount: 99999, what: 'The drowned king of the long reed marches and all his court' })]), rule: [], source: null }} onClose={() => undefined} />);
    const pop = screen.getByRole('dialog', { name: 'Party XP' });
    expect(within(pop).getAllByText('99,999')).toHaveLength(2);
    expect(within(pop).queryByText(/^Not counted yet/)).toBeNull();
    expect(pop.querySelector('.party-xp__rule')).toBeNull();
    expect(within(pop).queryByRole('button', { name: /^From your setting/ })).toBeNull();
  });
});
