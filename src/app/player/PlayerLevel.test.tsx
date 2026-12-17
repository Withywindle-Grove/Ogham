// @vitest-environment jsdom
// dec-13 C3 (docs/plans/dec-13-the-player-screen.md; ps-8, frame P1, approved ps-9 2026-11-14): the level block on the
// Player screen's left reads the class beside the level, the experience and its bar, and the company, as one row that
// opens how the level is worked out. Invented names only.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PartyXpLine, XpShare } from '../../modules/characters/partyXp.ts';
import { lastShareOf } from '../useLastShare.ts';
import { partyXpOf, type PartyXpPart } from '../../modules/characters/partyXpRead.ts';
import { xpSourcesOf } from '../../modules/library/levelUpRules.ts';
import { ListRow, RowList } from '../../ui/parts.tsx';
import { levelTitle, PlayerLevel, PlayerLevelBlock } from './PlayerLevel.tsx';

afterEach(cleanup);

const block = (over: Partial<Parameters<typeof PlayerLevelBlock>[0]> = {}) => {
  const onOpen = vi.fn();
  const view = render(
    <PlayerLevelBlock className="Lantern Warden" level={2} experience="2,400 of 4,000 experience" fraction={0.6} company="The Lantern Company" onOpen={onOpen} {...over} />,
  );
  return { onOpen, view };
};

describe('the level block (dec-13 C3)', () => {
  // Purpose: the row reads the class beside the level, then the experience, the bar and the company, and a tap opens
  // how the level is worked out.
  it('reads the class beside the level, the experience, the bar and the company; a tap opens the level', () => {
    const { onOpen, view } = block();
    const row = screen.getByRole('button', { name: "Lantern Warden, level 2, 2,400 of 4,000 experience, The Lantern Company: how it's worked out" });
    expect(row.textContent).toBe('Lantern Warden, level 22,400 of 4,000 experienceThe Lantern Company');
    expect(view.container.querySelector('.advancement__fill')?.getAttribute('style')).toContain('inline-size: 60%');
    fireEvent.click(row);
    expect(onOpen).toHaveBeenCalledOnce();
  });

  // Purpose (tfr-2, C6): the experience row has no chevron and a tap still opens how the level is worked out; a list
  // row (a skill's) keeps its chevron.
  it('has no chevron and still opens the level on a tap; a list row keeps its chevron', () => {
    const { onOpen, view } = block();
    const row = screen.getByRole('button', { name: /: how it's worked out$/ });
    expect(row.querySelector('.list-row__chevron')).toBeNull();
    expect(view.container.querySelector('.list-row__chevron')).toBeNull();
    fireEvent.click(row);
    expect(onOpen).toHaveBeenCalledOnce();
    cleanup();
    render(
      <RowList>
        <ListRow title="Listen" value="5+" figure onOpen={() => undefined} />
      </RowList>,
    );
    expect(screen.getByRole('button', { name: 'Listen, 5+' }).querySelector('.list-row__chevron')).not.toBeNull();
  });

  // Purpose: with no class shown the row reads "Level N"; with no experience, no next level and no company it is the
  // title alone, with no empty line and no bar.
  it('reads "Level N" with no class, and leaves out what the character has not got', () => {
    const { view } = block({ className: '', experience: '', fraction: null, company: null });
    expect(screen.getByRole('button', { name: "Level 2: how it's worked out" }).textContent).toBe('Level 2');
    expect(view.container.querySelector('.list-row__sub')).toBeNull();
    expect(view.container.querySelector('.advancement__bar')).toBeNull();
  });

  // Purpose: each part shows on its own: the experience without a bar (no next level), the company without experience.
  it('shows each part only when it is there', () => {
    const { view } = block({ fraction: null, company: '' });
    expect(view.container.querySelector('.advancement__bar')).toBeNull();
    expect(view.container.querySelector('.player-level__company')).toBeNull();
    cleanup();
    const second = block({ experience: '', fraction: null });
    expect(second.view.container.querySelector('.player-level__company')?.textContent).toBe('The Lantern Company');
  });

  // Purpose: the edges: level 0 and 999 read as numbers, an empty bar is drawn at 0 % and a full one never runs past
  // 100 %.
  it('reads level 0 and 999, and keeps the bar between empty and full', () => {
    expect(levelTitle('Lantern Warden', 0)).toBe('Lantern Warden, level 0');
    expect(levelTitle('  ', 999)).toBe('Level 999');
    const { view } = block({ level: 999, experience: '0 experience', fraction: 0 });
    expect(screen.getByText('Lantern Warden, level 999')).toBeTruthy();
    expect(view.container.querySelector('.advancement__fill')?.getAttribute('style')).toContain('inline-size: 0%');
    cleanup();
    const over = block({ fraction: 1.4 });
    expect(over.view.container.querySelector('.advancement__fill')?.getAttribute('style')).toContain('inline-size: 100%');
  });

  // Purpose: a long class name and company are kept whole (the row wraps them; nothing is cut).
  it('keeps a long class and company whole', () => {
    const longClass = 'Keeper of the Drowned Lanterns of the Western Reed Marches';
    const longCompany = 'The Company of the Lantern, the Reed and the Long Night Under the Barrow';
    block({ className: longClass, company: longCompany });
    expect(screen.getByText(`${longClass}, level 2`)).toBeTruthy();
    expect(screen.getByText(longCompany)).toBeTruthy();
  });

  // Purpose: a class with forms keeps its form switch under the row.
  it('keeps the form switch under the row', () => {
    block({ formSwitch: <p>Form switch here</p> });
    expect(screen.getByText('Form switch here')).toBeTruthy();
  });

  // Purpose: the hosted sheet hands the level over as figures and the Player screen draws the block from them (the
  // shared sheet imports nothing from the Player screen); no figures, no block.
  it('draws the block from the figures the sheet hands over, and nothing without them', () => {
    const onOpen = vi.fn();
    render(<PlayerLevel part={{ className: 'Lantern Warden', level: 3, experience: '3,400 of 6,000 experience', fraction: 0.57, company: null, onOpen, formSwitch: null }} />);
    fireEvent.click(screen.getByRole('button', { name: "Lantern Warden, level 3, 3,400 of 6,000 experience: how it's worked out" }));
    expect(onOpen).toHaveBeenCalledOnce();
    cleanup();
    expect(render(<PlayerLevel part={null} />).container.innerHTML).toBe('');
  });

  // Purpose: a fraction that isn't a number draws no bar rather than a width of "NaN%".
  it('draws no bar for a fraction that is not a number', () => {
    const { view } = block({ fraction: Number.NaN });
    expect(view.container.querySelector('.advancement__bar')).toBeNull();
  });

  // Purpose: the company reads as frame P1 draws it, its name alone under the bar (no campaign before it); the lead,
  // 2026-11-15.
  it('reads the company as its name alone, under the bar', () => {
    const { view } = block({ company: 'The Lantern Company' });
    const company = view.container.querySelector('.player-level__company');
    expect(company?.textContent).toBe('The Lantern Company');
    const bar = view.container.querySelector('.player-level__bar')!;
    expect(bar.compareDocumentPosition(company!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // Purpose: a character with no company shows no company line at all (nothing empty, no stand-in words).
  it('shows no company line for a character with no company', () => {
    for (const company of [null, '']) {
      const { view } = block({ company });
      expect(view.container.querySelector('.player-level__company')).toBeNull();
      expect(view.container.querySelector('.list-row__sub')?.textContent).toBe('2,400 of 4,000 experience');
      cleanup();
    }
  });
});

// LU3 (#826; lu-1, lu-6; frames 75-A1, A2, approved 2026-12-08): the Party XP row under the experience, and its pop-up.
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

describe('the Party XP row (LU3, 75-A1, A2)', () => {
  // Purpose (75-A1, lu-1): under the experience, a row "Party XP, 55" (a comma for the drawn middle dot, words rule 11),
  // "Shared by the party. Given out back in safety", with its chevron; the level row stays first and keeps its own tap.
  it('reads "Party XP, N" under the experience, with its chevron', () => {
    const { onOpen } = block({ partyXp: party([xpLine({}), xpLine({ source: 'exploration', amount: 20, what: 'The hidden shrine' })]) });
    const rows = screen.getAllByRole('button');
    expect(rows[0]!.getAttribute('aria-label')).toMatch(/: how it's worked out$/);
    const row = screen.getByRole('button', { name: 'Party XP 55: open the sources' });
    expect(row.textContent).toBe('Party XP, 55Shared by the party. Given out back in safety');
    expect(row.querySelector('.list-row__chevron')).not.toBeNull();
    fireEvent.click(rows[0]!);
    expect(onOpen).toHaveBeenCalledOnce();
  });

  // Purpose (75-A1): no row while party XP is 0 (nothing waiting, or every line taken out or shared).
  it('draws no row while party XP is 0', () => {
    for (const partyXp of [null, party([]), party([xpLine({ removed: true }), xpLine({ sharedIn: 'share-1' })])]) {
      block({ partyXp });
      expect(screen.queryByRole('button', { name: /^Party XP/ })).toBeNull();
      cleanup();
    }
  });

  // Purpose (75-A2, lu-3, lu-6): the tap opens the book pop-up: its words, one row a source that holds XP with what fed
  // it, the sum "All" in bold, the treasure not counted yet, the pack's words, its page behind ⓘ as the ⓘ's name (#1330
  // D6), and Got it closes it.
  it('opens the sources as a book pop-up, and Got it closes it', () => {
    block({ partyXp: party([xpLine({}), xpLine({ what: 'Reed hag', amount: 5 }), xpLine({ source: 'exploration', amount: 20, what: 'The hidden shrine' })], ['Silver chalice']) });
    fireEvent.click(screen.getByRole('button', { name: 'Party XP 60: open the sources' }));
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
    expect(within(pop).getByText(/^Experience is won by those who come home alive/).className).toContain('party-xp__rule');
    expect(within(pop).queryByText(/Fen Almanac, p\. 31/)).toBeNull();
    expect(within(pop).getByRole('button', { name: 'From your setting: Fen Almanac, p. 31' }).className).toBe('info-button');
    fireEvent.click(within(pop).getByRole('button', { name: 'Got it' }));
    expect(screen.queryByRole('dialog', { name: 'Party XP' })).toBeNull();
  });

  // Purpose (messy data): five-digit XP reads with its comma; no treasure line when nothing waits; no words of the
  // pack's own when it has none.
  it('reads 99,999 with its comma, and leaves out the lines it has nothing for', () => {
    block({ partyXp: { ...party([xpLine({ amount: 99999, what: 'The drowned king of the long reed marches and all his court' })]), rule: [], source: null } });
    fireEvent.click(screen.getByRole('button', { name: 'Party XP 99,999: open the sources' }));
    const pop = screen.getByRole('dialog', { name: 'Party XP' });
    expect(within(pop).getAllByText('99,999')).toHaveLength(2);
    expect(within(pop).queryByText(/^Not counted yet/)).toBeNull();
    expect(pop.querySelector('.party-xp__rule')).toBeNull();
    expect(within(pop).queryByRole('button', { name: /^From your setting/ })).toBeNull();
  });
});

// LU13 (#1090; lu-37; frames 86-C1 to C4, approved 2026-12-11): the Last share-out row under Party XP, and where-from.
const share = (over: Partial<XpShare> = {}): XpShare => ({
  id: 's-1',
  campaignId: 'c',
  shareOut: 'out-1',
  actorId: 'wren',
  given: 77,
  parts: { sources: [{ source: 'foes', amount: 70 }], bonuses: [{ name: 'Prime requisite', amount: 7 }], capLost: 0, trainingLost: 0, when: 'Day 14, in Brindle' },
  undone: false,
  createdAt: '',
  ...over,
});

describe('the Last share-out row (LU13, 86-C1 to C4)', () => {
  // Purpose (86-C1): under Party XP, "Last share-out, +77" with its day and place under it and its chevron; a tap opens
  // where the share came from (LU5's where-from), the character's own record.
  it('reads "Last share-out, +N" under Party XP and opens where-from', () => {
    block({ partyXp: party([xpLine({})]), lastShare: lastShareOf(share(), 'Wren', null) });
    const rows = screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'));
    expect(rows.slice(1)).toEqual(['Party XP 35: open the sources', 'Last share-out, plus 77: where it came from']);
    const row = screen.getByRole('button', { name: 'Last share-out, plus 77: where it came from' });
    expect(row.textContent).toBe('Last share-out, +77Day 14, in Brindle');
    expect(row.querySelector('.list-row__chevron')).not.toBeNull();
    fireEvent.click(row);
    const pop = screen.getByRole('dialog', { name: 'Wren’s 77 XP' });
    expect(within(pop).getByRole('table', { name: 'Wren’s share' })).toBeTruthy();
    expect(within(pop).getByText('Wren gets')).toBeTruthy();
  });

  // Purpose (86-C2): with no party XP waiting the Party XP row hides, as built, and Last share-out stays.
  it('stays while Party XP is 0', () => {
    block({ partyXp: party([]), lastShare: lastShareOf(share(), 'Wren', null) });
    expect(screen.queryByRole('button', { name: /^Party XP/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Last share-out, plus 77: where it came from' })).toBeTruthy();
  });

  // Purpose: no row before the first share-out; a record that kept no day shows the row with no line under it.
  it('draws no row before the first share-out, and no line for a record with no day', () => {
    block({ partyXp: party([]), lastShare: null });
    expect(screen.queryByRole('button', { name: /^Last share-out/ })).toBeNull();
    cleanup();
    block({ lastShare: lastShareOf(share({ parts: { sources: [{ source: 'foes', amount: 77 }] } }), 'Wren', null) });
    expect(screen.getByRole('button', { name: /^Last share-out/ }).querySelector('.list-row__sub')).toBeNull();
  });

  // Purpose (86-C4, messy data): a seven-digit share and a 45-letter name read whole.
  it('reads a seven-digit share and a long name whole', () => {
    const long = 'Bartholomew Reedwater-Finch of the Lower Fens';
    block({ lastShare: lastShareOf(share({ given: 1248820, parts: { sources: [{ source: 'foes', amount: 1248820 }], when: 'Day 999, in Brindle-under-the-Long-Reed-Marches' } }), long, null) });
    const row = screen.getByRole('button', { name: 'Last share-out, plus 1,248,820: where it came from' });
    expect(row.textContent).toBe('Last share-out, +1,248,820Day 999, in Brindle-under-the-Long-Reed-Marches');
    fireEvent.click(row);
    expect(screen.getByRole('dialog', { name: `${long}’ 1,248,820 XP` })).toBeTruthy();
  });
});
