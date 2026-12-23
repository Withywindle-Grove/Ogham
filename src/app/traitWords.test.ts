// A trait's words on the printed sheet, and the tables inside them (PRS4 of docs/specs/print-sheets.md; #1978). All of it
// is invented.
import { describe, expect, it } from 'vitest';
import { traitsOf } from '../modules/characters/bonuses.ts';
import { tableEntriesOf } from '../modules/expedition/placeRules.ts';
import { NO_TABLE, SOMETHING_MISSING, traitWords } from './traitWords.ts';

const signs = { table: { title: 'Fen signs', die: 'd6', columns: ['d6', 'Sign'], rows: [['1-2', 'Mist'], ['3-5', 'A heron, asleep'], ['6', 'Bells']] } };

const table = (packId: string, data: Record<string, unknown> = {}) => ({
  kind: 'table',
  packEntryId: 'reed-calls',
  name: `Reed calls of ${packId}`,
  packId,
  data: { die: 'd4', rows: [{ min: 1, max: 3, result: 'A low hum' }, { min: 4, max: 4, result: `The ${packId} answers` }], ...data },
});

/** The trait as the pack gives it, on its way to the paper. */
const printed = (note: unknown, tables: ReturnType<typeof table>[] = [], more: Record<string, unknown> = {}, off: string[] = []) => {
  const [trait] = traitsOf({ name: 'Stone kin', abilities: [{ name: 'Reads the fen', note, ...more }] }, null);
  return traitWords(trait!, tableEntriesOf(tables, 'fen'), (id) => off.includes(id));
};
const byId = { blocks: [{ p: 'You call.' }, { tableRef: 'reed-calls' }] };

describe("a trait's words on paper", () => {
  // Purpose: a table inside a trait has every row on the paper, in the book's order, and the words after it follow it.
  it('writes each row of a table as a line of its own', () => {
    expect(printed({ blocks: [{ p: 'Once a day you read the water.' }, signs, { lead: 'Bells', text: 'Only you hear them.' }] })).toEqual({
      name: 'Reads the fen',
      text: 'Once a day you read the water.',
      lines: ['Fen signs. d6: Sign', '1-2: Mist', '3-5: A heron, asleep', '6: Bells', 'Bells. Only you hear them.'],
    });
  });

  // Purpose: a table inside a titled box is written out too, under the box's title.
  it('writes out a table in a box', () => {
    expect(printed({ blocks: [{ p: 'You wade.' }, { box: [{ p: 'By night only.' }, signs], title: 'Night' }] })).toMatchObject({ text: 'You wade. Night By night only.', lines: ['Fen signs. d6: Sign', '1-2: Mist', '3-5: A heron, asleep', '6: Bells'] });
  });

  // Purpose: with more columns each cell keeps its place: an empty one before another is a dash, a row that has its first
  // cell alone is that cell, and a link in a cell is its label.
  it('keeps the columns apart', () => {
    const table = { title: '', columns: ['Level', 'Range', 'Uses'], rows: [['Young', '', ''], ['1', '40 ft', '1'], ['2', '', '[[rule:tide|by tide]]'], ['3', '60 ft', '']] };
    expect(printed({ blocks: [{ p: 'You call.' }, { table }] }).lines).toEqual(['Level: Range; Uses', 'Young', '1: 40 ft; 1', '2: –; by tide', '3: 60 ft']);
  });

  // Purpose: the line over the rows reads well where the book prints no name over the first column, and after a title
  // that ends with a mark of its own.
  it.each([
    ['d6', 'Which sign? d6: Sign'],
    [undefined, 'Which sign? Sign'],
  ])('heads a table whose first column has no name (die %s)', (die, head) => {
    expect(printed({ blocks: [{ p: 'You look.' }, { table: { title: 'Which sign?', die, columns: ['', 'Sign'], rows: [['1', 'Mist']] } }] }).lines).toEqual([head, '1: Mist']);
  });

  // Purpose: a table named by its id is written out under its own name, from the trait's own pack first; a trait that is
  // nothing but such a table has it too, under the trait's short text.
  it('writes out a table that is named by its id', () => {
    const both = [table('hill'), table('fen')];
    const lines = ['Reed calls of fen. d4', '1–3: A low hum', '4: The fen answers'];
    expect(printed(byId, both)).toMatchObject({ text: 'You call.', lines });
    expect(printed({ blocks: [{ tableRef: 'reed-calls' }] }, both, { blurb: 'Calls the reeds.' })).toMatchObject({ text: 'Calls the reeds.', lines });
  });

  // Purpose: a table of a level by a kind has each result in the order of its columns; a row's count and note and the
  // table's own note are on the paper.
  it('writes out the columns, the counts and the notes of a table named by its id', () => {
    const turning = table('fen', { die: undefined, columns: ['Bog lurker', 'Wisp'], rows: [{ level: 1, results: ['7', '–'] }, { level: 2, results: ['T', '9'] }], note: 'T: they go at once.' });
    expect(printed(byId, [turning]).lines).toEqual(['Reed calls of fen. Bog lurker; Wisp', '1: 7; –', '2: T; 9', 'T: they go at once.']);
    const herons = table('fen', { rows: [{ min: 1, max: 4, result: 'Herons', count: '1d4', note: 'Only by night.' }] });
    expect(printed(byId, [herons]).lines).toEqual(['Reed calls of fen. d4', '1–4: Herons, 1d4. Only by night.']);
  });

  // Purpose: a table that the player may not read, or that no pack has, does not go missing without a word; one that the
  // campaign's options switched off is not in play and adds nothing.
  it('says where a table is not there', () => {
    expect(printed(byId).lines).toEqual([NO_TABLE]);
    expect(printed(byId, [], {}, ['reed-calls'])).toEqual({ name: 'Reads the fen', text: 'You call.' });
  });

  // Purpose: what the app can't read has a line that says so: a row, every row, a table with a bad cell, a paragraph.
  it('says where something could not be read', () => {
    const rows = [{ min: 1, max: 2, result: 'Hum' }, { min: 3, max: 3, spells: ['mire-grip'] }, { min: 4, max: 4, result: 'Herons' }];
    expect(printed(byId, [table('fen', { rows })]).lines).toEqual(['Reed calls of fen. d4', '1–2: Hum', '4: Herons', SOMETHING_MISSING]);
    expect(printed(byId, [table('fen', { rows: [{ min: 3, max: 3 }] })]).lines).toEqual(['Reed calls of fen', SOMETHING_MISSING]);
    const bad = { table: { ...signs.table, rows: [['1-3', 'Mist'], ['4-6', null]] } };
    expect(printed({ blocks: [{ p: 'You call.' }, bad] })).toMatchObject({ text: 'You call.', lines: [SOMETHING_MISSING] });
    expect(printed({ blocks: [{ p: 'You call.' }, { p: 7 }] })).toMatchObject({ text: 'You call.', lines: [SOMETHING_MISSING] });
  });

  // Purpose: a trait with no table reads as before, in one piece, and a link in it is its label and not its marks.
  it('leaves a trait without a table as it was', () => {
    expect(printed('Stand fast; see [[rule:wall|the wall]].')).toEqual({ name: 'Reads the fen', text: 'Stand fast; see the wall.' });
    expect(printed({ blocks: [{ p: 'You wade.' }, { list: ['Mud', 'Reeds'] }, { source: 'p. 4' }] })).toEqual({ name: 'Reads the fen', text: 'You wade. Mud Reeds p. 4' });
  });
});
