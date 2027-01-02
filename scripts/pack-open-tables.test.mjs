// pack:check on a table in a rules part (#553): pack-open-tables.mjs, and the checker's own view of such a table.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { heldTableNotes } from './pack-open-tables.mjs';

const ROWS = [{ min: 1, max: 2, result: 'A reed flute' }];
const packOf = (tables) => ({ format: 'tabletop-pack', formatVersion: 4, meta: { name: 'Fen Callings', version: '1' }, parts: [{ id: 'callings', name: 'Callings', kind: 'rules' }, { id: 'tools', name: 'Tools', kind: 'toolkit' }], tables });
const table = (id, more = {}) => ({ id, name: id, description: 'A roll in the fen.', die: 'd2', part: 'callings', rows: ROWS, ...more });

describe('pack:check on a table in a rules part (#553)', () => {
  // Purpose: a table that its part would open, but for what it holds, is named with the reason; an open one, one the pack
  // marks, a table of rumours and one in a toolkit part are not.
  it('names a table that stays the GM\'s for what it holds', () => {
    const treasure = [{ min: 1, max: 2, result: 'A chest', treasure: [{ text: 'Pins', qty: 4 }] }];
    expect(
      heldTableNotes(packOf([table('ways'), table('hoard', { rows: treasure }), table('shut', { gmOnly: true, rows: treasure }), table('heard', { uses: ['world.rumours'] }), table('tool', { part: 'tools', rows: treasure })])),
    ).toEqual(['tables: "hoard" is in a rules part, but a row of it holds treasure, so it stays the GM\'s. Write "gmOnly": true if that is right, or "gmOnly": false to open it to players.']);
    const why = (more) => heldTableNotes(packOf([table('ways', more)])).join();
    expect(why({ uses: ['treasure.itemUse'] })).toContain("but it is a thing's own table, so");
    expect(why({ rows: [{ ...ROWS[0], note: 'It leaks', gmOnly: ['note'] }] })).toContain('but a part of it is marked for the GM, so');
    expect(heldTableNotes({ ...packOf([table('ways')]), gmReference: [{ id: 'p', title: 'P', gmOnly: true, entries: [{ heading: 'H', text: 'T', tableId: 'ways' }] }] }).join()).toContain('but a GM-only panel names it, so');
    expect(heldTableNotes(null)).toEqual([]);
  });

  // Purpose: a table offered at creation needs no mark in a rules part, and is still named without one in a toolkit part.
  it('asks for no mark on a creation table in a rules part', () => {
    const folder = mkdtempSync(join(tmpdir(), 'open-tables-'));
    try {
      const said = (part) => {
        const path = join(folder, `${part}.pack.json`);
        writeFileSync(path, JSON.stringify(packOf([table('quirks', { part, uses: ['creation.details'] })])));
        return spawnSync('node', ['scripts/check-pack.mjs', path], { encoding: 'utf8' }).stdout;
      };
      expect(said('tools')).toContain('tables: "quirks": creation.details offers it at creation, but players can\'t read it');
      expect(said('callings')).not.toContain("players can't read it");
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
