// A trait's words on the printed sheet, its lines and the tables inside it (PRS4 of docs/specs/print-sheets.md; #1978).
// All of it is invented.
import { describe, expect, it } from 'vitest';
import { traitsOf } from '../modules/characters/bonuses.ts';
import type { TraitLine } from '../modules/characters/filledPages.ts';
import { tableEntriesOf } from '../modules/expedition/placeRules.ts';
import { NO_TABLE, SOMETHING_MISSING, traitWords } from './traitWords.ts';

const signs = { table: { title: 'Fen signs', die: 'd6', columns: ['d6', 'Sign'], rows: [['1-2', 'Mist'], ['3-5', 'A heron, asleep'], ['6', 'Bells']] } };
const SIGNS = ['| *Fen signs* d6: Sign', '| 1-2: Mist', '| 3-5: A heron, asleep', '| 6: Bells'];

const table = (packId: string, data: Record<string, unknown> = {}) => ({
  kind: 'table',
  packEntryId: 'reed-calls',
  name: `Reed calls of ${packId}`,
  packId,
  data: { die: 'd4', rows: [{ min: 1, max: 3, result: 'A low hum' }, { min: 4, max: 4, result: `The ${packId} answers` }], ...data },
});

/** A line as this test writes it: bold words between stars, and a bar before a table's line. */
const shown = ({ lead, text, row }: TraitLine) => [row ? '|' : '', lead ? `*${lead}*` : '', text].filter(Boolean).join(' ');

/** The trait as the pack gives it, on its way to the paper: the words beside its name, then each line under them. */
const printed = (note: unknown, tables: ReturnType<typeof table>[] = [], more: Record<string, unknown> = {}, off: string[] = []) => {
  const [trait] = traitsOf({ name: 'Stone kin', abilities: [{ name: 'Reads the fen', note, ...more }] }, null);
  const { text, lines = [] } = traitWords(trait!, tableEntriesOf(tables, 'fen'), (id) => off.includes(id));
  return [text, ...lines.map(shown)];
};
const byId = { blocks: [{ p: 'You call.' }, { tableRef: 'reed-calls' }] };

describe("a trait's words on paper", () => {
  // Purpose: each block of a trait's text has a line of its own, and a heading, a lead-in and a box's title are bold.
  it('gives each block a line, and its bold words apart', () => {
    const blocks = [{ p: 'You know the fen.' }, { h: 'Read a track' }, { p: 'You see who passed.' }, { lead: 'At night', text: 'only by lantern.' }, { list: ['Mud', 'Reeds'] }, { list: ['Kneel', 'Look'], numbered: true }, { box: [{ p: 'Once a day.' }], title: 'Old tracks' }, { source: 'p. 4' }];
    expect(printed({ blocks })).toEqual(['You know the fen.', '*Read a track*', 'You see who passed.', '*At night* only by lantern.', '• Mud', '• Reeds', '1. Kneel', '2. Look', '*Old tracks*', 'Once a day.', 'p. 4']);
  });

  // Purpose: a text that opens with a heading or a list has nothing beside the trait's name: the heading keeps its own
  // line, and the items stand under each other.
  it('leaves the place beside the name empty when the text opens with a heading or a list', () => {
    expect(printed({ blocks: [{ h: 'Read a track' }, { p: 'You see who passed.' }] })).toEqual(['', '*Read a track*', 'You see who passed.']);
    expect(printed({ blocks: [{ list: ['Mud', 'Reeds'] }, { p: 'More.' }] })).toEqual(['', '• Mud', '• Reeds', 'More.']);
  });

  // Purpose: a table inside a trait has every row on the paper, in the book's order, and the words after it follow it.
  it('writes each row of a table as a line of its own', () => {
    expect(printed({ blocks: [{ p: 'Once a day you read the water.' }, signs, { lead: 'Bells', text: 'Only you hear them.' }] })).toEqual(['Once a day you read the water.', ...SIGNS, '*Bells* Only you hear them.']);
  });

  // Purpose: a table inside a titled box is written out too, under the box's title.
  it('writes out a table in a box', () => {
    expect(printed({ blocks: [{ p: 'You wade.' }, { box: [{ p: 'By night only.' }, signs], title: 'Night' }] })).toEqual(['You wade.', '*Night*', 'By night only.', ...SIGNS]);
  });

  // Purpose: with more than two columns each cell has its column's name beside it, so a row reads by itself far from the
  // table's top. An empty cell is left out, a row that has its first cell alone is that cell, and a link is its label.
  it('puts the name of its column beside each cell', () => {
    const table = { title: 'Reed horn', columns: ['Level', 'Horns: Length', 'DC', 'Uses'], rows: [['Young', '', '', ''], ['1', '4″', '12', '1 / day'], ['2', '', '13', '[[rule:tide|by tide]]'], ['3', '8″', '', '']] };
    expect(printed({ blocks: [{ p: 'You call.' }, { table }] })).toEqual(['You call.', '| *Reed horn*', '| Young', '| Level 1: horns length 4″, DC 12, uses 1 / day', '| Level 2: DC 13, uses by tide', '| Level 3: horns length 8″']);
  });

  // Purpose: a die is no name for a row: it stands with the title, once, however it is written, and is never lost.
  it.each([
    ['the first column', { columns: ['d6', 'Sign', 'Lasts'] }, 'd6', '1-3'],
    ['the first column, of a hundred', { columns: ['d%', 'Sign', 'Lasts'] }, 'd%', '1-3'],
    ['its own field', { die: '2d6+1', columns: ['', 'Sign', 'Lasts'] }, '2d6+1', '1-3'],
    ['its own field beside a named column', { die: 'd4/d10', columns: ['Roll', 'Sign', 'Lasts'] }, 'd4/d10', 'Roll 1-3'],
  ])('leaves the die over the rows when it is in %s', (_, over, die, start) => {
    const table = { title: 'Fen signs', rows: [['1-3', 'Mist', 'an hour']], ...over };
    expect(printed({ blocks: [{ p: 'You look.' }, { table }] })).toEqual(['You look.', `| *Fen signs* ${die}`, `| ${start}: sign Mist, lasts an hour`]);
  });

  // Purpose: a name is not said twice, a colon in it does not stay, and a row with no first cell does not start with its
  // column's name.
  it('writes each name once', () => {
    const table = { title: '', columns: ['Level:', 'Horns:', 'Uses'], rows: [['Level 1', '4', '2 uses'], ['', '6', 'uses by tide']] };
    expect(printed({ blocks: [{ p: 'You call.' }, { table }] })).toEqual(['You call.', '| Level 1: horns 4, uses 2 uses', '| horns 6, uses by tide']);
  });

  // Purpose: a cell or a column's name in bold is its words before the two are put together, so the name is still said once.
  it('writes a name once when the book has it in bold', () => {
    const table = { title: '', columns: ['[[mark:b|Level]]', 'Horns', 'Uses'], rows: [['[[mark:b|Level 1]]', '4', '[[mark:i|uses by tide]]']] };
    expect(printed({ blocks: [{ p: 'You call.' }, { table }] })).toEqual(['You call.', '| Level 1: horns 4, uses by tide']);
  });

  // Purpose: the line over the rows reads well where the book prints no name over the first column.
  it.each([
    ['d6', '| *Which sign?* d6: Sign'],
    [undefined, '| *Which sign?* Sign'],
  ])('heads a table whose first column has no name (die %s)', (die, head) => {
    expect(printed({ blocks: [{ p: 'You look.' }, { table: { title: 'Which sign?', die, columns: ['', 'Sign'], rows: [['1', 'Mist']] } }] })).toEqual(['You look.', head, '| 1: Mist']);
  });

  // Purpose: a table named by its id is written out under its own name, from the trait's own pack first; a trait that is
  // nothing but such a table has it too, under the trait's short text.
  it('writes out a table that is named by its id', () => {
    const both = [table('hill'), table('fen')];
    const rows = ['| *Reed calls of fen* d4', '| 1–3: A low hum', '| 4: The fen answers'];
    expect(printed(byId, both)).toEqual(['You call.', ...rows]);
    expect(printed({ blocks: [{ tableRef: 'reed-calls' }] }, both, { blurb: 'Calls the reeds.' })).toEqual(['Calls the reeds.', ...rows]);
  });

  // Purpose: a table of a level by a kind has each result beside its column's name; a row's count and note and the
  // table's own note are on the paper.
  it('writes out the columns, the counts and the notes of a table named by its id', () => {
    const turning = table('fen', { die: undefined, columns: ['Bog lurker', 'Wisp'], rows: [{ level: 1, results: ['7', '–'] }, { level: 2, results: ['T', '9'] }], note: 'T: they go at once.' });
    expect(printed(byId, [turning]).slice(1)).toEqual(['| *Reed calls of fen*', '| Level 1: bog lurker 7, wisp –', '| Level 2: bog lurker T, wisp 9','| T: they go at once.']);
    const herons = table('fen', { rows: [{ min: 1, max: 4, result: 'Herons', count: '1d4', note: 'Only by night.' }] });
    expect(printed(byId, [herons]).slice(1)).toEqual(['| *Reed calls of fen* d4', '| 1–4: Herons, 1d4. Only by night.']);
  });

  // Purpose: a table that the player may not read, or that no pack has, does not go missing without a word; one that the
  // campaign's options switched off is not in play and adds nothing.
  it('says where a table is not there', () => {
    expect(printed(byId)).toEqual(['You call.', `| ${NO_TABLE}`]);
    expect(printed(byId, [], {}, ['reed-calls'])).toEqual(['You call.']);
  });

  // Purpose: what the app can't read has a line that says so: a row, every row, a table with a bad cell, a paragraph.
  it('says where something could not be read', () => {
    const missing = `| ${SOMETHING_MISSING}`;
    const rows = [{ min: 1, max: 2, result: 'Hum' }, { min: 3, max: 3, spells: ['mire-grip'] }, { min: 4, max: 4, result: 'Herons' }];
    expect(printed(byId, [table('fen', { rows })]).slice(1)).toEqual(['| *Reed calls of fen* d4', '| 1–2: Hum', '| 4: Herons', missing]);
    expect(printed(byId, [table('fen', { rows: [{ min: 3, max: 3 }] })]).slice(1)).toEqual(['| *Reed calls of fen*', missing]);
    const bad = { table: { ...signs.table, rows: [['1-3', 'Mist'], ['4-6', null]] } };
    expect(printed({ blocks: [{ p: 'You call.' }, bad] })).toEqual(['You call.', missing]);
    expect(printed({ blocks: [{ p: 'You call.' }, { p: 7 }] })).toEqual(['You call.', missing]);
  });

  // Purpose: a trait in plain words stands beside its name as before, a second paragraph has its own line, and a link is
  // its label and not its marks.
  it('leaves plain words as they were', () => {
    expect(printed('Stand fast; see [[rule:wall|the wall]].')).toEqual(['Stand fast; see the wall.']);
    expect(printed('Stand fast.\n\nThen run.')).toEqual(['Stand fast.', 'Then run.']);
  });
});
