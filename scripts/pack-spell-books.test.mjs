// The pack checker on the setting's spell-book rule (scripts/pack-spell-books.mjs; #2094, point 7). Every pack is
// invented.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { spellBookFindings } from './pack-spell-books.mjs';

const books = { id: 'book-odds', name: 'Book odds', description: 'd', gmOnly: false, die: null, columns: ['INT', 'Copying', 'Most'], rows: [{ min: 3, max: 18, cells: ['3–18', '50%', '4'] }] };
const good = { id: 'advanced-books', name: 'Advanced books', tableId: 'book-odds', ability: 'INT', chanceColumn: 'Copying', capColumn: 'Most' };
const pack = (choice, extra = {}) => ({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { id: 'fen-rules', name: 'Fen rules', kind: 'setting' },
  tables: [books],
  options: [{ id: 'books', name: 'Spell books', ruleKey: 'spell-books', choices: [{ id: 'standard-books', name: 'Standard books' }, choice], ...extra }],
});
const at = 'options: "books": choice "advanced-books"';

describe('the advanced choice of the spell-book rule', () => {
  // Purpose: a choice whose table and columns are there is quiet, in the case the app reads them (any case).
  it('is quiet when the table and both columns are there', () => {
    expect(spellBookFindings(pack(good))).toEqual([]);
    expect(spellBookFindings(pack({ ...good, chanceColumn: 'copying', capColumn: ' MOST ' }))).toEqual([]);
    expect(spellBookFindings(pack({ ...good, capColumn: undefined }))).toEqual([]);
  });

  // Purpose: the table is read as the app reads it, so an id with spaces round it, an old id, and a column whose label is
  // a number are found: a pack that works earns no error.
  it('is quiet for a table and columns the app finds', () => {
    const withTable = (change, choice = good) => ({ ...pack(choice), tables: [{ ...books, ...change }] });
    expect(spellBookFindings(withTable({ id: ' book-odds ' }))).toEqual([]);
    expect(spellBookFindings(withTable({ id: 'new-odds', replaces: ['book-odds'] }))).toEqual([]);
    // A table with no rows has a note of its own; its columns are there.
    expect(spellBookFindings(withTable({ rows: [] }))).toEqual([]);
    expect(spellBookFindings(withTable({ columns: ['INT', 1, 2] },{ ...good, chanceColumn: '1', capColumn: '2' }))).toEqual([]);
  });

  // Purpose: a table that isn't there is an error naming the choice and the id; its columns are then not asked about.
  it('faults a table that is not there', () => {
    expect(spellBookFindings(pack({ ...good, tableId: 'no-odds' }))).toEqual([{ level: 'error', text: `${at}: tableId "no-odds" names no table in this pack, so the app shows no copy chance and no cap (07, Spell books).` }]);
  });

  // Purpose: each column that the table lacks is its own error, naming the column, the table and the columns it has.
  it('faults each column that is not there', () => {
    expect(spellBookFindings(pack({ ...good, chanceColumn: 'Chance', capColumn: 'Cap' }))).toEqual([
      { level: 'error', text: `${at}: chanceColumn "Chance" is no column of table "book-odds" (INT, Copying, Most), so the app shows no copy chance (07, Spell books).` },
      { level: 'error', text: `${at}: capColumn "Cap" is no column of table "book-odds" (INT, Copying, Most), so the app shows no cap (07, Spell books).` },
    ]);
  });

  // Purpose: the column with the number of first spells is checked as the other two are, and it is quiet when it is there
  // in a table shared with players (#2632).
  it('faults a column of first spells that is not there', () => {
    expect(spellBookFindings(pack({ ...good, firstSpellsColumn: 'most' }))).toEqual([]);
    expect(spellBookFindings(pack({ ...good, firstSpellsColumn: 'First' }))).toEqual([{ level: 'error', text: `${at}: firstSpellsColumn "First" is no column of table "book-odds" (INT, Copying, Most), so the app shows no number of first spells (07, Spell books).` }]);
  });

  // Purpose: a player's device never reads a table kept for the GM, so creation would ask a player for the class's own number.
  it('faults a column of first spells in a table that players can’t read', () => {
    expect(spellBookFindings({ ...pack({ ...good, firstSpellsColumn: 'Most' }), tables: [{ ...books, gmOnly: undefined }] })).toEqual([{ level: 'error', text: `${at}: firstSpellsColumn is in table "book-odds", which is the GM's alone (no "gmOnly": false), so a player is asked for the class's own number of first spells (07, Spell books).` }]);
  });

  // Purpose: with no such column a table kept for the GM still works, only less: one note names what the player misses (#2225).
  it('notes a table that players can’t read', () => {
    for (const gmOnly of [undefined, true]) {
      expect(spellBookFindings({ ...pack(good), tables: [{ ...books, gmOnly }] })).toEqual([{ level: 'note', text: `${at}: table "book-odds" is the GM's alone (no "gmOnly": false), so a player sees no copy chance and a book has no cap (07, Spell books).` }]);
    }
  });

  // Purpose: an advanced choice that gives no table, score or chance column is a note, not an error, naming what is left out.
  it('notes what an advanced choice leaves out', () => {
    expect(spellBookFindings(pack({ id: 'advanced-books', name: 'Advanced books' }))).toEqual([{ level: 'note', text: `${at} is the advanced spell-book rule and gives no tableId, no ability, no chanceColumn, so the app shows no copy chance (07, Spell books).` }]);
  });

  // Purpose: the standard choice, and an option with another key, are not this rule's to check; odd input never throws.
  it('is quiet for the standard choice, another option and odd input', () => {
    expect(spellBookFindings(pack({ id: 'standard-more', name: 'More', tableId: 'no-odds' }))).toEqual([]);
    expect(spellBookFindings(pack({ ...good, tableId: 'no-odds' }, { ruleKey: 'other-rule' }))).toEqual([]);
    for (const odd of [null, [], { options: 'x' }, { options: [null, { ruleKey: 'spell-books' }] }]) expect(spellBookFindings(odd)).toEqual([]);
  });
});

describe('npm run pack:check', () => {
  // Purpose: the error reaches the command: it is printed once, naming the entry and the wrong name, with exit code 1;
  // the same pack with the right names exits 0.
  it('exits 1 on a wrong column and 0 on a right one', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pack-spell-books-'));
    try {
      const run = (file) => {
        const path = join(dir, 'fen.pack.json');
        writeFileSync(path, JSON.stringify(file));
        return spawnSync(process.execPath, [join(import.meta.dirname, 'check-pack.mjs'), path], { encoding: 'utf8' });
      };
      const wrong = run(pack({ ...good, chanceColumn: 'Chance' }));
      expect(wrong.stdout.split('\n').filter((line) => line.includes(`${at}: chanceColumn "Chance" is no column`))).toHaveLength(1);
      expect(wrong.status).toBe(1);
      const right = run(pack(good));
      expect(right.stdout).not.toContain('chanceColumn');
      expect(right.status).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30000);
});
