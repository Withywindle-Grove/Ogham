// @vitest-environment jsdom
// The book's bold, italic and underlined words on the screen (#2366): the place card, a player's card, a rule's text, a
// note and its links. The looks themselves are `tests/layout/bookMarks.spec.ts`'s. Invented words only.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bookCardOf } from '../modules/expedition/bookCard.ts';
import { bookRowsOf } from '../modules/expedition/bookRows.ts';
import { ruleBlocks } from '../modules/expedition/placeRules.ts';
import { plainRuleBlocks } from '../modules/library/plainRuleText.ts';
import { readRuleText, type RuleTextBlocks } from '../modules/library/ruleText.ts';
import { BookBlocks } from './BookBlocks.tsx';
import { BookPartWords, BookRows, PlayersBookRows } from './BookRows.tsx';
import { LinkInText } from './LinkInText.tsx';
import { RuleText } from './RuleText.tsx';

afterEach(cleanup);

const nothing = () => undefined;
const cardOf = (blocks: Record<string, unknown>[]) => bookCardOf<never>(bookRowsOf({ id: 'fen', name: 'The Fen', gm: { text: { blocks } } }, []));
const gmCard = (blocks: Record<string, unknown>[], onOpen: () => void = nothing) => render(<BookRows card={cardOf(blocks)} tableEntry={() => null} eyes={null} onTap={nothing} onCreature={nothing} links={{ canOpen: () => true, onOpen }} />).container;

/** Each styled word with its styles, outermost first: "bu:net". */
const stylesIn = (container: Element) =>
  [...container.querySelectorAll('b, i, u')]
    .filter((el) => !el.parentElement!.closest('b, i, u'))
    .map((el) => `${[el, ...el.querySelectorAll('b, i, u')].map((one) => one.tagName.toLowerCase()).join('')}:${el.textContent}`);

const NET = '[[item:reed-net|net]]';
const WORDS = `A [[mark:b|low hall]], an [[mark:i|eel]], a [[mark:u|stove]], [[mark:biu|never]] a [[mark:bu|torn ${NET}]].`;
const SAID = 'A low hall, an eel, a stove, never a torn net.';
const STYLED = ['b:low hall', 'i:eel', 'u:stove', 'biu:never', 'bu:torn ', 'bu:net'];

describe('the book’s styles', () => {
  // Purpose: read-aloud words, a row's, a list's, a box's and a table's cell each print every style, the words once.
  it('print in every kind of row of the place card', () => {
    const blocks = [{ aloud: true, p: WORDS }, { lead: 'Net', text: WORDS }, { list: [WORDS] }, { title: 'Danger', box: [{ p: WORDS }] }, { table: { title: 'Silt', columns: ['Find'], rows: [[WORDS]] } }];
    for (const block of blocks) {
      const container = gmCard([block]);
      expect(stylesIn(container), JSON.stringify(Object.keys(block))).toEqual(STYLED);
      expect(container.textContent!.split(SAID)).toHaveLength(2);
      cleanup();
    }
  });

  // Purpose: a link inside a style stays one tap, named by its label, and the style is round it.
  it('keep a link inside them a tap', () => {
    const onOpen = vi.fn();
    const container = gmCard([{ p: WORDS }], onOpen);
    const link = screen.getByRole('link', { name: 'net' });
    expect(link.closest('u')!.closest('b')).toBeTruthy();
    link.click();
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(container.querySelectorAll('[role="link"] u, [role="link"] b')).toHaveLength(0);
  });

  // Purpose: a stat line's labels are bold only where the pack marks them, in its button and outside one.
  it('print in a stat line, and only where the pack has them', () => {
    const line = (statLine: string, statBlockId?: string) => ({ title: 'Danger', box: [{ statLine, ...(statBlockId ? { statBlockId } : {}) }] });
    expect(stylesIn(gmCard([line('[[mark:b|AC]] 4, HD 1', 'reed-crab')]))).toEqual(['b:AC']);
    expect(screen.getByRole('button', { name: 'AC 4, HD 1' })).toBeTruthy();
    cleanup();
    expect(stylesIn(gmCard([line('[[mark:b|AC]] 4, HD 1')]))).toEqual(['b:AC']);
    cleanup();
    expect(gmCard([line('AC 4, HD 1', 'reed-crab')]).querySelector('.book-rows__stat b, .book-rows__stat strong')).toBeNull();
  });

  // Purpose: a style that crosses a label and its value, or a die, prints on every word it covers, and the line's words
  // stay whole and once.
  it('print in a stat line across a label and across a die', () => {
    const container = gmCard([{ title: 'Danger', box: [{ statLine: 'AC 4, [[mark:b|HD 1, Att 1 × claw (1d]]4), [[mark:i|MV]] 60' }] }]);
    const line = container.querySelector('.book-rows__stat')!;
    expect(line.textContent).toBe('AC 4, HD 1, Att 1 × claw (1d4), MV 60');
    expect([...line.querySelectorAll('b')].map((b) => b.textContent).join(' ')).toBe('HD 1, Att 1 × claw (1d');
    expect(line.querySelector('i')!.textContent).toBe('MV');
  });

  // Purpose: an item's box has no italics of its own; the book's italics in it print.
  it('are the only italics of a box', () => {
    const box = (p: string) => [{ title: 'Reed net', box: [{ p }], tap: { item: 'reed-net' } }];
    expect(gmCard(box('Torn.')).querySelector('i, em')).toBeNull();
    cleanup();
    expect(stylesIn(gmCard(box('[[mark:i|Torn.]]')))).toEqual(['i:Torn.']);
  });

  // Purpose: a player's card prints them with nothing to tap.
  it('print on a player’s card with no tap', () => {
    const { container } = render(<PlayersBookRows card={cardOf([{ aloud: true, p: WORDS }])} rowClass={() => ''} spark={() => false} />);
    expect(stylesIn(container)).toEqual(STYLED);
    expect(screen.queryAllByRole('link')).toHaveLength(0);
  });

  // Purpose: where no link opens (a trap's pop-up), a linked name is bold in an old pack's words, and in words that carry
  // the book's own styles it has no look that the book does not have.
  it('leave no bold of the app’s own beside them', () => {
    const draw = (p: string) => render(<BookPartWords part={cardOf([{ p }]).parts[0]!} tableEntry={() => null} />).container;
    expect(draw(`A ${NET}.`).querySelector('strong')!.textContent).toBe('net');
    cleanup();
    expect(draw(`A ${NET} by a [[mark:u|stove]].`).querySelector('strong')).toBeNull();
  });
});

describe('the book’s styles in a rule’s text and a note', () => {
  const RULE = { blocks: [{ p: WORDS }, { lead: 'Net', text: WORDS }, { list: [WORDS] }, { box: [{ p: WORDS }], title: 'Aside' }, { table: { title: 'Silt', columns: ['Find'], rows: [[WORDS]] } }] };
  const FIVE = RULE.blocks.flatMap(() => STYLED);

  // Purpose: a rule's words print them in each block, by the reader of a place's rule and by the shared one, a link its label.
  it('print in every block of a rule', () => {
    const joined = FIVE.join('|').replaceAll('bu:torn |bu:net', 'bu:torn net');
    expect(stylesIn(render(<RuleText blocks={ruleBlocks(RULE)} />).container).join('|')).toBe(joined);
    cleanup();
    expect(stylesIn(render(<RuleText text={readRuleText(RULE).value as RuleTextBlocks} />).container).join('|')).toBe(joined);
    expect(screen.queryAllByRole('link')).toHaveLength(0);
  });

  // Purpose: the open book's blocks print them, with a reader of links and without one.
  it('print in the open book', () => {
    const text = readRuleText(RULE).value as RuleTextBlocks;
    const { container, rerender } = render(<BookBlocks text={text} links={{ canOpen: () => true, onOpen: nothing }} />);
    expect(stylesIn(container)).toEqual(FIVE);
    expect(screen.getAllByRole('link', { name: 'net' })).toHaveLength(5);
    rerender(<BookBlocks text={text} />);
    expect(stylesIn(container)).toEqual(FIVE);
    expect(screen.queryAllByRole('link')).toHaveLength(0);
  });

  // Purpose: a note (an item's, a fact's) prints them round its links.
  it('print in a note with links', () => {
    const { container } = render(<LinkInText text={WORDS} canOpen={() => true} onOpen={nothing} />);
    expect(stylesIn(container)).toEqual(STYLED);
    expect(screen.getByRole('link', { name: 'net' }).closest('u')).toBeTruthy();
  });

  // Purpose: a rule written as plain lines keeps them, and the "|" inside a mark never cuts a table's cell nor makes a
  // table; a heading line is plain.
  it('print in a rule written as plain lines', () => {
    expect(plainRuleBlocks('[[mark:b|Low water]]\nThe [[mark:i|eel]] sleeps.\nHour | Find\n---|---\nDawn | A [[mark:u|net]]')).toEqual([
      { kind: 'h', text: 'Low water' },
      { kind: 'p', lead: '', text: 'The [[mark:i|eel]] sleeps.' },
      { kind: 'table', title: '', columns: ['Hour', 'Find'], rows: [['Dawn', 'A [[mark:u|net]]']] },
    ]);
  });
});
