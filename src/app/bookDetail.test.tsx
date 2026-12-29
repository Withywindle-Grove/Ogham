// @vitest-environment jsdom
// The detail row and its one pop-up (sf-6a; page 44, EN1, EN3; 06 Components "Detail row"). Invented examples only.
//   The whole row is one button named "<name>: read it", with the name, its count and its stat line inside it.
//   The short row is the name and one quiet line, with no stat line.
//   A creature the packs don't have still says "Not in your packs: <name>", by name, and is no button.
//   The pop-up has no title line: the name with its count ("Bog lurker (2)") is its head, with the X on that line.
//   The kinds follow Hit points after a comma; no Kinds line at the foot.
//   A named character shows their own words, then the block they use under its name; with none in the packs, one line.
//   An item's row shows its rule's words; its pop-up how many and its rule.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { layOutStatBlock } from '../modules/library/statBlockLayout.ts';
import { BookDetailPopUp, BookDetailRow, countedName, NO_STAT_LINE, titleWithCount, type BookDetail } from './BookDetail.tsx';
import { WordsWithDice } from '../ui/StatWords.tsx';
import { CreatureRows } from './EncounterWaiting.tsx';

afterEach(cleanup);

const LAYOUT = { descriptor: ['Kind'], groups: [[['Armour', 'Attacks']]], hide: [] };
const lurker: BookDetail = {
  name: 'Bog lurker',
  count: '2',
  shown: layOutStatBlock({ name: 'Bog lurker', description: 'A grey shape under the duckweed.', fields: { Armour: '7', Attacks: 'Bite (1d6)' } }, LAYOUT),
  source: 'From your setting: Fen Rules, p. 31',
};
const harl = (uses: BookDetail['uses']): BookDetail => ({
  name: 'Old Harl',
  kind: 'a ferryman',
  shown: layOutStatBlock({ name: 'Old Harl', description: 'Works the ferry at the jetty.', fields: { Kind: 'A ferryman, wary' } }, LAYOUT),
  source: 'From your adventure: Saltwick Island, p. 13',
  uses,
});

describe('the detail row (sf-6a)', () => {
  // Purpose: the whole row is one button named "<name>: read it"; the name with its count and the stat line are inside it.
  it('is one button named "<name>: read it", the name, count and stat line inside it', () => {
    render(<BookDetailRow detail={lurker} />);
    const row = screen.getByRole('button', { name: 'Bog lurker: read it' });
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(row.textContent).toBe('Bog lurker ×2Armour 7 Attacks Bite (1d6)');
    expect(row.querySelector('.stat-line')).not.toBeNull();
  });

  // Purpose (Francis, 2026-11-26, PR #111): a dice count follows the name after a comma, with no "×" ("Bog lurker,
  // 1d4"); a fixed count keeps "×" ("Bog lurker ×2").
  it('a dice count reads "<name>, 1d4"; a fixed count keeps "×"', () => {
    expect(countedName('Bog lurker', '1d4')).toBe('Bog lurker, 1d4');
    expect(countedName('Bog lurker', '2d6')).toBe('Bog lurker, 2d6');
    expect(countedName('Bog lurker', '2')).toBe('Bog lurker ×2');
    expect(countedName('Bog lurker', '999')).toBe('Bog lurker ×999');
    expect(countedName('Bog lurker', null)).toBe('Bog lurker');
    render(<BookDetailRow detail={{ ...lurker, count: '1d4' }} />);
    expect(screen.getByRole('button', { name: 'Bog lurker: read it' }).textContent).toBe('Bog lurker, 1d4Armour 7 Attacks Bite (1d6)');
  });

  // Purpose: the short row is the name and one quiet line, with no stat line (finding 9).
  it('the short row has no stat line', () => {
    render(<BookDetailRow detail={harl({ name: 'Ferryman', shown: lurker.shown })} short="Same stat line as the Ferryman." />);
    const row = screen.getByRole('button', { name: 'Old Harl: read it' });
    expect(row.textContent).toBe('Old Harl, a ferrymanSame stat line as the Ferryman.');
    expect(row.querySelector('.stat-line')).toBeNull();
  });

  // Purpose: a creature the packs don't have still says "Not in your packs: <name>", by name, in its place, and is not a
  // row to tap.
  it('a creature the packs don’t have says so by name, and is no button', () => {
    render(<CreatureRows blocks={[{ ...lurker, description: null, count: '2' }, { missing: 'fen-rules:salt-hag', count: '1' }]} />);
    expect(screen.getByText('Not in your packs: Salt hag (fen-rules) ×1')).toBeTruthy();
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Bog lurker: read it']);
  });

  // Purpose (#111's review, finding 3): a creature the packs don't have reads its count as its neighbours do, "×2" for a
  // fixed count and ", 1d4" for dice, so the list reads one way.
  it('a creature the packs don’t have reads its count as a detail row does', () => {
    render(<CreatureRows blocks={[{ missing: 'fen-rules:salt-hag', count: '2' }, { missing: 'fen-rules:reed-hag', count: '1d4' }, { missing: 'fen-rules:mire-cat', count: null }]} />);
    expect(screen.getByText('Not in your packs: Salt hag (fen-rules) ×2')).toBeTruthy();
    expect(screen.getByText('Not in your packs: Reed hag (fen-rules), 1d4')).toBeTruthy();
    expect(screen.getByText('Not in your packs: Mire cat (fen-rules)')).toBeTruthy();
  });

  // Purpose: an item's row shows its rule's words, not a stat line.
  it('an item’s row shows its rule', () => {
    render(<BookDetailRow detail={{ name: 'Lamp oil', count: '8', rule: 'One flask fills a lantern once.', shown: layOutStatBlock({ name: 'Lamp oil' }, null), source: null }} />);
    expect(screen.getByRole('button', { name: 'Lamp oil: read it' }).textContent).toBe('Lamp oil ×8One flask fills a lantern once.');
  });
});

describe('the detail pop-up (sf-6a)', () => {
  // Purpose (F5 c; ff-1, 94-1R): the pop-up has no title line: the name with its count, "Bog lurker (2)", is its one
  // heading, the X sits on that line, and no "How many" line is left under it.
  it('has no title line, its X on the name’s line, the count in the title', async () => {
    render(<BookDetailRow detail={lurker} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Bog lurker: read it' }));
    const popUp = screen.getByRole('dialog', { name: 'Bog lurker (2)' });
    const head = popUp.querySelector<HTMLElement>('.dialog__head')!;
    expect([...popUp.querySelectorAll('h1, h2, h3')].map((h) => h.textContent)).toEqual(['Bog lurker (2)']);
    expect(within(head).getByRole('heading', { name: 'Bog lurker (2)' })).toBeTruthy();
    expect(within(head).getByRole('button', { name: 'Close' })).toBeTruthy();
    expect(popUp.textContent).not.toContain('How many');
  });

  // Purpose (ff-1): one monster, or no count, is the name alone; a dice count goes in the brackets as written; no plural is made.
  it('titles one or no count by the name alone, and a dice count in brackets', () => {
    expect(titleWithCount('Bog lurker', '1')).toBe('Bog lurker');
    expect(titleWithCount('Bog lurker', null)).toBe('Bog lurker');
    expect(titleWithCount('Bog lurker', '')).toBe('Bog lurker');
    expect(titleWithCount('Bog lurker', '1d4')).toBe('Bog lurker (1d4)');
    expect(titleWithCount('Bog lurker', '999')).toBe('Bog lurker (999)');
  });

  // Purpose (ff-2, 94-1R; words rule 11): the kinds follow Hit points after a comma (the frame's middle dot is refused
  // by words rule 11), in the quiet colour, and the foot has no Kinds line.
  it('sets the kinds after Hit points and a comma, and no Kinds line at the foot', () => {
    const shown = layOutStatBlock({ name: 'Bog lurker', hp: '2d8', hpAverage: 9, fields: { AC: 7 }, kinds: ['beast', 'fen'] }, null);
    render(<BookDetailPopUp detail={{ ...lurker, shown }} onClose={() => undefined} />);
    const popUp = screen.getByRole('dialog', { name: 'Bog lurker (2)' });
    const pair = popUp.querySelector('.stat-block__aside')!.closest('.stat-block__pair')!;
    expect(pair.textContent).toBe('Hit points 2d8 (9), beast, fen');
    expect(popUp.querySelector('.stat-block__aside')!.textContent).toBe(', beast, fen');
    expect(popUp.textContent).not.toContain('Kinds');
  });

  // Purpose (finding 12): "p." never parts from its page, and a die keeps its average on its line ("2d8 (9)").
  it('keeps "p." with its page and a die with its average', () => {
    render(<BookDetailPopUp detail={{ ...lurker, shown: layOutStatBlock({ name: 'Bog lurker', hp: '2d8', hpAverage: 9 }, null) }} onClose={() => undefined} />);
    const popUp = screen.getByRole('dialog', { name: 'Bog lurker (2)' });
    expect(popUp.querySelector('.source-line')!.textContent).toBe('From your setting: Fen Rules, p.\u00a031');
    expect(popUp.querySelector('.stat-block__die')!.textContent).toBe('2d8 (9)');
  });

  // Purpose (#111's review, finding 4): a die the app has no glyph for (a d3) still keeps its average on its line, in the
  // same no-break span as a die with a glyph, with no glyph drawn.
  it('keeps a die with no glyph whole with its average, with no glyph', () => {
    const { container } = render(<WordsWithDice text="Bites 1d3 (2), then 2d8 (9)" />);
    const dice = [...container.querySelectorAll('.stat-block__die')];
    expect(dice.map((die) => die.textContent)).toEqual(['1d3 (2)', '2d8 (9)']);
    expect(dice[0]!.querySelector('.die-glyph')).toBeNull();
    expect(dice[1]!.querySelector('.die-glyph')).not.toBeNull();
    expect(container.textContent).toBe('Bites 1d3 (2), then 2d8 (9)');
  });

  // Purpose (#2486): a bracket never parts from the die it opens on ("claw (" at a line's end, "1d6" on the next), and
  // the glyph stands after the bracket.
  it('keeps a bracket with the die after it', () => {
    const { container } = render(<WordsWithDice text="claw (1d6 + 1d4 cold)" />);
    const dice = [...container.querySelectorAll('.stat-block__die')];
    expect(dice.map((die) => die.textContent)).toEqual(['(1d6', '1d4']);
    expect(dice[0]!.firstChild!.textContent).toBe('(');
    expect(container.textContent).toBe('claw (1d6 + 1d4 cold)');
  });

  // Purpose (EN3 B): a named character shows their own words, then the block they use under its name.
  it('a named character shows their words, then the block they use under its name', () => {
    render(<BookDetailPopUp detail={harl({ name: 'Ferryman', shown: lurker.shown })} onClose={() => undefined} />);
    const popUp = screen.getByRole('dialog', { name: 'Old Harl' });
    expect(within(popUp).getByRole('heading', { name: 'Ferryman' })).toBeTruthy();
    const text = popUp.textContent!;
    expect(text.indexOf('A ferryman, wary')).toBeLessThan(text.indexOf('Works the ferry'));
    expect(text.indexOf('Works the ferry')).toBeLessThan(text.indexOf('Armour 7'));
    expect(within(popUp).getByText('From your adventure: Saltwick Island, p. 13')).toBeTruthy();
  });

  // Purpose (EN3 D; Francis, 2026-11-26, PR #111): a character with no stat block in the packs shows the name alone on
  // the row, with no quiet line; the pop-up shows the one line that says why.
  it('a character with no stat block: the name alone on the row, its one line in the pop-up', () => {
    render(<BookDetailRow detail={harl(null)} />);
    const row = screen.getByRole('button', { name: 'Old Harl: read it' });
    expect(row.textContent).toBe('Old Harl, a ferryman');
    expect(row.querySelector('.stat-line')).toBeNull();
    cleanup();
    render(<BookDetailPopUp detail={harl(null)} onClose={() => undefined} />);
    const popUp = screen.getByRole('dialog', { name: 'Old Harl' });
    expect(within(popUp).getByText(NO_STAT_LINE)).toBeTruthy();
    expect(popUp.querySelector('.stat-block__line')).toBeNull();
  });
});
