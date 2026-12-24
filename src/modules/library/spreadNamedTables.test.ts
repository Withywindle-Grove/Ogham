// The tables a class's or kindred's spread names by id, written into the blocks its reader draws (#2093). The
// screens that show them: src/app/spreadNamedTables.test.tsx. Invented text only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { raceEntry, type EntryContext } from '../characters/listEntries.ts';
import { blocksOfRead } from '../expedition/placeRules.ts';
import { readTable } from '../expedition/tables.ts';
import { readSpread, spreadBlocks } from './spread.ts';

const TABLES: Record<string, Record<string, unknown>> = {
  lamps: { die: 'd4', rows: [{ min: 1, max: 3, result: 'A [[item:reed-lamp|reed lamp]]' }, { min: 4, max: 4, result: 'Nothing' }] },
  weather: { die: 'd2', columns: ['Fen', 'Road'], rows: [{ min: 1, max: 1, results: ['Mist', 'Rain'] }, { min: 2, max: 2, results: ['Frost', 'Wind'] }] },
  wages: { rows: [{ key: 'Lamp boy', value: '2 a day' }] },
};
const tableOf = (id: string) => (TABLES[id] ? readTable(id, `The ${id}`, TABLES[id]) : null);
const blocksOf = (spread: unknown[], afterLevel?: unknown[]) => spreadBlocks(readSpread({ spread: { blocks: spread }, afterLevel })!, tableOf);

describe('a table the spread names by id, as a block of its words', () => {
  // Purpose: it is the block a table written in the spread is, with its die, and its cells keep their link marks, so
  // the reader opens them; a table of several columns keeps each under its name; one with no die has an empty first head.
  it('is a written table: its die, its rows with their link marks, its columns', () => {
    expect(blocksOf([{ tableRef: 'lamps' }])).toEqual([
      { kind: 'table', title: 'The lamps', die: 'd4', columns: ['d4', ''], rows: [['1–3', 'A [[item:reed-lamp|reed lamp]]'], ['4', 'Nothing']] },
    ]);
    expect(blocksOf([{ tableRef: 'weather' }])).toEqual([{ kind: 'table', title: 'The weather', die: 'd2', columns: ['d2', 'Fen', 'Road'], rows: [['1', 'Mist', 'Rain'], ['2', 'Frost', 'Wind']] }]);
    expect(blocksOf([{ tableRef: 'wages' }])).toEqual([{ kind: 'table', title: 'The wages', die: null, columns: ['', ''], rows: [['Lamp boy', '2 a day']] }]);
  });

  // Purpose: where the table is not held, a titled box keeps its title, and an after-level text that was only that table
  // loses its heading, so no heading stands over nothing.
  it('leaves no heading over an after-level text with nothing to draw, and keeps a titled box', () => {
    expect(blocksOf([{ p: 'Words.' }, { box: [{ tableRef: 'none' }], title: 'Keepsakes' }], [{ level: 8, text: { blocks: [{ tableRef: 'none' }] } }, { level: 9, text: 'Kept.' }])).toEqual([
      { kind: 'p', text: 'Words.' },
      { kind: 'box', title: 'Keepsakes', blocks: [] },
      { kind: 'h', text: 'After reaching level 9' },
      { kind: 'p', text: 'Kept.' },
    ]);
  });

  // Purpose: inside a box, a table with a die, named or written there, is marked as one rolled on, so the die's ranges
  // stay on one line on a phone; one with no die is not.
  it('keeps the die’s column whole for a table in a box', () => {
    const written = { table: { title: 'Fogs', die: 'd6', columns: ['d6', 'Fog'], rows: [['1-6', 'Thick']] } };
    const [box] = blocksOfRead({ blocks: blocksOf([{ box: [{ tableRef: 'lamps' }, written, { tableRef: 'wages' }] }]) });
    expect(box?.kind === 'box' && box.blocks.map((b) => b.kind === 'table' && [b.title, b.byRoll ?? false])).toEqual([['The lamps', true], ['Fogs', true], ['The wages', false]]);
  });

  // Purpose: a spread that is only a table the reader's setting does not hold gives no spread: the entry keeps today's
  // pop-up, never an empty one, nor one of its after-level text alone (B5).
  it('gives an entry no spread when nothing of its spread is left to draw', () => {
    const afterLevel = [{ level: 9, text: 'Kept.' }];
    expect(blocksOf([{ tableRef: 'none' }], afterLevel)).toEqual([]);
    const bogFolk = { kind: 'race', packEntryId: 'bog-folk', name: 'Bog folk', packId: 'fen', data: { spread: { blocks: [{ tableRef: 'names' }] }, afterLevel } };
    const names = { kind: 'table', packEntryId: 'names', name: 'Bog folk names', packId: 'fen', data: { die: 'd2', rows: [{ min: 1, max: 2, result: 'Sedge' }] } };
    const ctx = (all: EntryContext['all']): EntryContext => ({ all, rulesSets: [], packName: () => 'Fen Rules', scores: {}, label: (k) => k, raceRef: null, classRef: null });
    // The kindred is found, so an absent spread is the spread's doing and not a missing entry's.
    const found = raceEntry(ctx([bogFolk]), 'bog-folk');
    expect(found?.name).toBe('Bog folk');
    expect(found?.spread).toBeUndefined();
    expect(raceEntry(ctx([bogFolk, names]), 'bog-folk')?.spread?.blocks.map((b) => b.kind)).toEqual(['table', 'h', 'p']);
  });
});
