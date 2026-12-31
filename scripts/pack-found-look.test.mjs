// A line's own words for an item that starts unidentified (#2285): `pack:check` warns where they tell what it is. Every
// pack, place, item and person is invented.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { foundLookNotes, foundLooks } from './pack-found-look.mjs';

const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const SETTING = {
  format: 'tabletop-pack',
  formatVersion: 3,
  meta: { id: 'lantern-setting', name: 'Lantern Setting', kind: 'setting' },
  rulesSets: [{ id: 'lantern-rules', name: 'Lantern rules', itemCategories: [{ id: 'magic-jewel', name: 'Magic jewels' }, { id: 'jewel', name: 'Jewels', singular: 'Jewel' }] }],
  items: [
    { id: 'jewel-07', name: 'Tear of the Weir', category: 'magic-jewel', cursed: true },
    { id: 'rusty-key', name: 'Rusty key', category: 'gear' },
  ],
};
const mill = (parts) => ({ format: 'tabletop-pack', formatVersion: 3, meta: { id: 'sunken-mill', name: 'The Sunken Mill', kind: 'adventure', code: 'sm' }, ...parts });
const tear = (text, more = {}) => ({ itemRef: 'lantern-setting:jewel-07', ...(text ? { text } : {}), ...more });
const packs = (...files) => files.map((file) => ({ name: file.meta.name, file }));

describe("a line's words for an item that starts unidentified", () => {
  // Purpose: words that tell what the item is give one warning each, wherever the line is: in a place, in a table's row and
  // with a person, by the true name, the magic item's name, or a conclusion.
  it('are warned on, with the words that tell', () => {
    const file = mill({
      locations: [{ id: 'sm-wheel', name: 'The wheel', treasure: [tear('A brooch'), tear('A tear of glass')] }],
      tables: [{ id: 'sm-mud', name: 'In the mud', die: '1d4', rows: [{ min: 1, max: 4, result: 'A find', treasure: [tear('A cursed pin')] }] }],
      npcs: [{ id: 'sm-odo', name: 'Odo', holds: [tear('A pin of grief', { magicItem: { name: 'Grief of the Mill', text: 'It weeps.' } })] }],
    });
    const notes = foundLookNotes(packs(SETTING, file));
    expect(notes.map((n) => n.split(', which')[0])).toEqual([
      'The Sunken Mill, locations: "sm-wheel": treasure 2: its item starts unidentified, and its text says "tear"',
      'The Sunken Mill, tables: "sm-mud", row 1: treasure 1: its item starts unidentified, and its text says "cursed"',
      'The Sunken Mill, npcs: "sm-odo": holds line 1: its item starts unidentified, and its text says "grief"',
    ]);
  });

  // Purpose: words that tell nothing give no warning: a plain look, a word its category shows players anyway, an item that
  // starts identified, a line with no words, and an item no file given has.
  it('are left alone when they tell nothing', () => {
    const file = mill({
      items: [{ id: 'jewel-08', name: 'Jewel of Drowning', category: 'magic-jewel', startsUnidentified: true }],
      locations: [{ id: 'sm-wheel', name: 'The wheel', treasure: [tear('A tarnished brooch'), { itemId: 'jewel-08', text: 'A cracked jewel' }, { itemRef: 'lantern-setting:rusty-key', text: 'A rusty key' }, tear(''), { itemRef: 'no-pack:jewel-07', text: 'A tear' }] }],
    });
    expect(foundLookNotes(packs(SETTING, file))).toEqual([]);
    expect(foundLookNotes(packs(file))).toEqual([]);
  });

  // Purpose: the count for a real pack: each line of a hidden item, whether it has words, and whether only its note has.
  it('are counted, a look kept only in the note too', () => {
    const file = mill({ locations: [{ id: 'sm-wheel', name: 'The wheel', treasure: [tear('A brooch'), tear('', { note: 'It looks like a brooch.' }), tear('')] }] });
    expect(foundLooks(packs(SETTING, file)).map((l) => [l.text, l.noteOnly])).toEqual([['A brooch', false], ['', true], ['', false]]);
  });

  // Purpose: odd shapes in a file never stop the check.
  it('survive a malformed file', () => {
    expect(foundLookNotes([{ name: 'Odd', file: null }, { name: 'Odd', file: { locations: [null, { treasure: 'x' }], tables: [{ rows: [3] }], npcs: [{ holds: [null, 'x', { itemId: 4 }] }] } }])).toEqual([]);
  });

  // Purpose: `npm run pack:check` prints the warning, and it alone fails nothing.
  it('is printed by the checker, the exit code 0', () => {
    const dir = mkdtempSync(join(tmpdir(), 'found-look-'));
    try {
      const path = join(dir, 'mill.pack.json');
      writeFileSync(path, JSON.stringify(mill({ items: [{ id: 'gear-01', name: 'Weeping stick', category: 'gear', cursed: true, appearsAs: 'A wet stick' }], locations: [{ id: 'sm-wheel', name: 'The wheel', type: 'location', treasure: [{ itemId: 'gear-01', text: 'A weeping branch' }] }] })));
      const run = spawnSync(process.execPath, ['scripts/check-pack.mjs', path], { cwd: CHECKOUT, encoding: 'utf8' });
      expect(run.stdout).toContain('Words that tell a hidden item (1):\n  - Warning: locations: "sm-wheel": treasure 1: its item starts unidentified, and its text says "weeping"');
      expect(run.status, run.stdout + run.stderr).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
