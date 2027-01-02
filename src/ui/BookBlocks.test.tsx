// @vitest-environment jsdom
// An ability written in blocks, in its entry's pop-up in the book format (FX2-9, #750; page 72, frame 72-B2, approved
// 2026-12-07), and the book table it draws. The ability is the layout page's invented one (layoutP1Ability.ts).
// Purposes, each a plain sentence:
//   1. Each kind of block takes the shared book face: sub-headings, a list, a book table, a labelled line, a box, the
//      table the setting holds, the source; none is the general rule reader's look.
//   2. The uses are a labelled line after the text, and nothing in the entry rolls.
//   3. A link the reader can open is a tap that opens it; one it can't is its label, in every kind of block.
//   4. An ability in plain words stays one paragraph, its link a link too.
//   5. A table the setting lacks draws nothing, nor does a box left with nothing in it.
//   6. A table with no heads has no head row, and only its columns of words wrap.
//   7. In a table by level the row of the character's level is marked, and said (#2530).
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LinkMark } from '../modules/library/linkMarks.ts';
import { readTraitNote, type RuleTextBlocks } from '../modules/library/ruleText.ts';
import { tablesOf } from '../modules/expedition/placeRules.ts';
import { quell, REED_TABLE, reedSense } from '../testing/layoutP1Ability.ts';
import { BookBlocks } from './BookBlocks.tsx';
import { BookType, EntryPanel } from './creation.tsx';

afterEach(cleanup);

const blocksOf = (note: unknown): RuleTextBlocks => {
  const { blocks } = readTraitNote(note);
  if (!blocks) throw new Error('not blocks');
  return blocks;
};
const onlyItems = (onOpen: (link: LinkMark) => void = () => undefined) => ({ canOpen: (link: LinkMark) => link.kind === 'item', onOpen });
const words = (nodes: Iterable<Element>) => [...nodes].map((n) => n.textContent);

const openQuell = (props: Partial<Parameters<typeof EntryPanel>[0]> = {}) =>
  render(
    <BookType>
      <EntryPanel name="Quell the drowned" lead={blocksOf(quell().note)} headings={[{ label: 'Uses', text: '1 of 3 left today' }]} source="Fen Almanac, p. 22" onClose={() => undefined} asSheet {...props} />
    </BookType>,
  );

describe('an ability in blocks, in the book format (72-B2)', () => {
  // Purpose 1 and 2: frame 72-B2, part by part, in its order.
  it('draws its sub-headings, list, book table and uses line in the shared book faces, and no roll control', () => {
    openQuell();
    const sheet = screen.getByRole('dialog', { name: 'Quell the drowned' });
    expect(words(sheet.querySelectorAll('h3.book-subhead'))).toEqual(['How it is done', 'What answers']);
    expect(words(sheet.querySelectorAll('ul.book-list li'))).toEqual(['Hold a lit light in one hand.', 'Speak the name of the water that took them.', 'Roll 2d6 and read the table.']);
    const table = within(sheet).getByRole('table', { name: 'Quelling' });
    expect(table.className).toContain('book-table');
    expect(words(within(table).getAllByRole('columnheader'))).toEqual(['Roll', 'The dead']);
    expect(words(within(table).getAllByRole('cell')).slice(0, 2)).toEqual(['3 or less', 'Nothing answers.']);
    expect(words(sheet.querySelectorAll('.book-line'))).toEqual(['Uses 1 of 3 left today']);
    expect(sheet.querySelector('.book-line .book-label')?.textContent).toBe('Uses');
    expect(table.compareDocumentPosition(sheet.querySelector('.book-line')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(sheet.querySelector('.rule-text')).toBeNull();
    expect(within(sheet).queryByRole('button', { name: /roll/i })).toBeNull();
  });

  // Purpose 1: the kinds Quell has not: a labelled line, a numbered list, a box, a named table, the source.
  it('draws a labelled line, a numbered list, a box, the setting’s table and the source', () => {
    const tableOf = tablesOf([{ kind: 'table', packEntryId: REED_TABLE.id, name: REED_TABLE.name, data: REED_TABLE }]);
    const { container } = render(<BookBlocks text={blocksOf(reedSense().note)} tableOf={tableOf} />);
    expect([...container.querySelectorAll('.book-line')].map((l) => [l.querySelector('.book-label')?.textContent, l.textContent])).toEqual([
      ['Range', 'Range As far as the reeds stand.'],
      ['It fails.', 'It fails. In a dead calm.'],
    ]);
    expect(words(container.querySelectorAll('ol.book-list li'))).toEqual(['Kneel at the water.', 'Listen for ten breaths.']);
    expect(container.querySelector('.book-box')?.textContent).toBe('Old sayingThe reed bends before the sunken bell rings.');
    const signs = screen.getByRole('table', { name: 'Reed signs' });
    expect(signs.className).toContain('book-table');
    expect(signs.textContent).toContain('Something without a boat.');
    expect(container.lastElementChild?.textContent).toBe('After a song of the deep fen.');
  });

  // Purpose 3: a link in the paragraph opens its entry; a rule's link, which has no entry, is its label.
  it('makes a link it can open a tap, and any other its label', async () => {
    const onOpen = vi.fn();
    openQuell({ links: onlyItems(onOpen) });
    const sheet = screen.getByRole('dialog', { name: 'Quell the drowned' });
    await userEvent.click(within(sheet).getByRole('link', { name: /storm lantern/ }));
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ kind: 'item', id: 'storm-lantern' }));
    expect(within(sheet).getAllByRole('link')).toHaveLength(1);
    expect(sheet.querySelector('.book-paragraph')?.textContent).toContain('(see Restless dead)');
    expect(sheet.textContent).not.toContain('[[');
  });

  // Purpose 3: a list, a labelled line, a box and a table's cell carry links as a paragraph does; without a reader
  // each is its label.
  it('carries links in a list, a labelled line, a box and a table’s cell, and only labels without a reader', () => {
    const link = '[[item:storm-lantern|storm lantern]]';
    const text = blocksOf({ blocks: [{ list: [`Lift the ${link}.`] }, { lead: 'Needs', text: `A ${link}.` }, { box: [{ p: `Keep the ${link} dry.` }] }, { table: { title: 'Lights', columns: ['Light'], rows: [[link]] } }] });
    const { rerender, container } = render(<BookBlocks text={text} links={onlyItems()} />);
    expect(screen.getAllByRole('link', { name: /storm lantern/ })).toHaveLength(4);
    rerender(<BookBlocks text={text} />);
    expect(screen.queryAllByRole('link')).toHaveLength(0);
    expect(container.textContent).toContain('Lift the storm lantern.');
    expect(container.textContent).not.toContain('[[');
  });

  // Purpose 3: a lead-in's own words carry a link too (104-F1, a prayer's name), and are its label without a reader.
  it('carries a link in a bold lead-in', () => {
    const text = blocksOf({ blocks: [{ lead: '[[item:storm-lantern|Storm lantern]]:', text: 'Lit at dusk.' }] });
    const { rerender, container } = render(<BookBlocks text={text} links={onlyItems()} />);
    expect(container.querySelector('.book-label')!.contains(screen.getByRole('link', { name: 'Storm lantern' }))).toBe(true);
    expect(container.textContent).toBe('Storm lantern: Lit at dusk.');
    rerender(<BookBlocks text={text} />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(container.textContent).toBe('Storm lantern: Lit at dusk.');
  });

  // Purpose 4: plain words are one paragraph, as before, with their link.
  it('keeps an ability in plain words as one paragraph, its link a tap', () => {
    openQuell({ lead: 'Lifts a [[item:storm-lantern|storm lantern]] against the dark.', links: onlyItems() });
    const sheet = screen.getByRole('dialog', { name: 'Quell the drowned' });
    expect(words(sheet.querySelectorAll('.book-paragraph'))).toEqual(['Lifts a storm lantern against the dark.']);
    expect(within(sheet).getByRole('link', { name: /storm lantern/ })).toBeTruthy();
    expect(sheet.querySelector('.book-subhead, .book-list, .book-table')).toBeNull();
  });

  // Purpose 3 (review of #750, nit 1): outside the book format, as on the full sheet, a plain text's link is its label.
  it('shows a link in plain words as its label outside the book format, never its mark', () => {
    render(<EntryPanel name="Quell the drowned" lead="Lifts a [[item:storm-lantern|storm lantern]] against the dark." headings={[]} onClose={() => undefined} asSheet />);
    const sheet = screen.getByRole('dialog', { name: 'Quell the drowned' });
    expect(sheet.textContent).toContain('Lifts a storm lantern against the dark.');
    expect(sheet.textContent).not.toContain('[[');
  });

  // Purpose 5: a table the setting lacks draws nothing, nor a box that held only it.
  it('draws nothing for a table the setting lacks, nor for a box that holds only that', () => {
    const { container } = render(<BookBlocks text={blocksOf({ blocks: [{ p: 'Words.' }, { tableRef: 'gone' }, { box: [{ tableRef: 'gone' }] }] })} />);
    expect(container.textContent).toBe('Words.');
    expect(container.children).toHaveLength(1);
  });

  // Purpose 6: a long cell's column wraps, a short one's stays on one line; blank heads draw no head row.
  it('wraps only the columns of words, and draws no head row when the heads are blank', () => {
    const { container } = render(<BookBlocks text={blocksOf({ blocks: [{ table: { title: 'Quelling', columns: ['', ''], rows: [['3 or less', 'The weakest falter and draw back.']] } }] })} />);
    expect(container.querySelector('thead')).toBeNull();
    expect([...container.querySelectorAll('td')].map((td) => td.classList.contains('book-table__figure'))).toEqual([true, false]);
  });

  // Purpose 7: the row of the character's level is marked and said, by one level or a span, in a box too.
  it('marks the row of the character’s level in a table by level, and no row of a table rolled on', () => {
    const levels = { table: { title: 'Reach', columns: ['Level', 'Reach'], rows: [['1 to 2', '10 paces'], ['3 to 5', '20 paces'], ['6+', '40 paces']] } };
    const rolled = { table: { title: 'Sparks', die: 'd4', columns: ['Level', 'Spark'], rows: [['3', 'Out.']] } };
    const text = blocksOf({ blocks: [levels, rolled, { box: [levels] }] });
    const { container, rerender } = render(<BookBlocks text={text} level={4} />);
    expect(words(container.querySelectorAll('.book-table__marked'))).toEqual(['3 to 5, your level20 paces', '3 to 5, your level20 paces']);
    rerender(<BookBlocks text={text} />);
    expect(container.querySelector('.book-table__marked')).toBeNull();
  });
});
