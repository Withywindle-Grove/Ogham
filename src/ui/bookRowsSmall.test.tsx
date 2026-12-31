// @vitest-environment jsdom
// The book's small arrow and a lead that ends as printed (#2415), as Book rows and a rule's text draw them. How they stand
// on the page is `tests/layout/smallArrow.spec.ts`'s. Invented words only.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bookCardOf } from '../modules/expedition/bookCard.ts';
import { bookRowsOf } from '../modules/expedition/bookRows.ts';
import { playersBookOf } from '../modules/expedition/playersBook.ts';
import { ruleBlocks } from '../modules/expedition/placeRules.ts';
import { readRuleText, type RuleTextBlocks } from '../modules/library/ruleText.ts';
import { BookPartWords, BookRows, PlayersBookRows } from './BookRows.tsx';
import { RuleText } from './RuleText.tsx';

afterEach(cleanup);

const nothing = () => undefined;
type Blocks = Record<string, unknown>[];
const cardOf = (blocks: Blocks) => bookCardOf<never>(bookRowsOf({ id: 'loft', name: 'The Loft', treasure: [{ text: 'Rope', hoard: 'Sea chest' }], gm: { text: { blocks } } }, []));
/** Each row's words with its arrow before them, whatever tap lies over it. */
const rowsIn = (container: Element) => [...container.querySelectorAll('.book-rows__p')].map((p) => p.textContent.trim());

const CHEST = { id: 'chest', sub: true, lead: 'Sea chest:', text: 'Nailed shut.', tap: { hoard: 'Sea chest' } };

describe('a row with the small arrow', () => {
  // Purpose: a lead and a paragraph with the mark have ▸ and the rest of the row's parts: the bold lead, the tap that opens
  // the treasure and the open hand; the row before them keeps its large arrow, and a plain paragraph has none.
  it('has its bold lead, its tap and its hand', () => {
    const onTap = vi.fn();
    const { container } = render(<BookRows card={cardOf([{ lead: 'Nets', text: 'Stiff.' }, CHEST, { sub: true, p: 'A drip.' }, { p: 'Plain.' }])} tableEntry={() => null} eyes={null} onTap={onTap} onCreature={nothing} giving={() => 'toGive'} />);
    expect(rowsIn(container)).toEqual(['➽Nets. Stiff.', '▸Sea chest: Nailed shut.', '▸A drip.', 'Plain.']);
    expect(container.querySelector('.book-rows__p--small .book-rows__hand')).toBeTruthy();
    expect([...container.querySelectorAll('strong')].map((el) => el.textContent)).toEqual(['Nets.', 'Sea chest:']);
    expect(container.querySelectorAll('.book-rows__hand')).toHaveLength(1);
    screen.getByRole('button', { name: 'Open the treasure: Sea chest' }).click();
    expect(onTap.mock.calls[0]![0]).toEqual({ kind: 'hoard', name: 'Sea chest', found: true });
  });

  // Purpose: a trap told in such a row opens from its name, as in any other row.
  it('opens its trap from its name', () => {
    const onOpen = vi.fn();
    render(<BookRows card={cardOf([{ lead: 'Nets', text: 'Stiff.' }, CHEST])} tableEntry={() => null} eyes={null} onTap={nothing} onCreature={nothing} traps={{ has: (id) => id === 'chest', onOpen }} />);
    screen.getByRole('link', { name: 'Open the trap: Sea chest:' }).click();
    expect(onOpen).toHaveBeenCalledWith('chest');
  });

  // Purpose: a player's card and a trap's pop-up draw the same signs, with nothing to tap.
  it('looks the same on a player’s card and in a trap’s pop-up', () => {
    const card = cardOf([{ lead: 'Nets', text: 'Stiff.' }, CHEST]);
    const said = ['➽Nets. Stiff.', '▸Sea chest: Nailed shut.'];
    const { blocks } = readRuleText({ blocks: [{ lead: 'Nets', text: 'Stiff.' }, CHEST] }).value as RuleTextBlocks;
    const players = playersBookOf(blocks.map((block, i) => ({ showId: `show-${i}`, block, aloud: false }))).card;
    expect(rowsIn(render(<PlayersBookRows card={players}rowClass={() => ''} spark={() => false} />).container)).toEqual(said);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    cleanup();
    expect(rowsIn(render(<BookPartWords part={card.parts[0]!} tableEntry={() => null} />).container)).toEqual(said);
  });
});

describe('a lead that ends as the book prints it', () => {
  const LEADS = [
    { lead: 'Straw', text: 'damp.' },
    { lead: 'Straw,', text: 'damp.' },
    { lead: '[[item:reed-net|Net,]]', text: 'torn.' },
    { lead: 'Low hall', text: '(wet).', asPrinted: true },
  ];
  const said = ['Straw. damp.', 'Straw, damp.', 'Net, torn.', 'Low hall (wet).'];

  // Purpose: a comma stays alone, under a link too; the pack's mark stops the full stop; an older pack's lead has it.
  it('on the place card', () => {
    const { container } = render(<BookRows card={cardOf(LEADS)} tableEntry={() => null} eyes={null} onTap={nothing} onCreature={nothing} links={{ canOpen: () => true, onOpen: nothing }} />);
    expect(rowsIn(container)).toEqual(said.map((words) => `➽${words}`));
    expect(screen.getByRole('link', { name: 'Net,' })).toBeTruthy();
  });

  // Purpose: a rule's words read the same, by the reader of a place's rule and by the shared one.
  it('in a rule', () => {
    const lines = (container: Element) => [...container.querySelectorAll('p')].map((p) => p.textContent);
    expect(lines(render(<RuleText blocks={ruleBlocks({ blocks: LEADS })} />).container)).toEqual(said);
    cleanup();
    expect(lines(render(<RuleText text={readRuleText({ blocks: LEADS }).value as RuleTextBlocks} />).container)).toEqual(said);
  });
});
