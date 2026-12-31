// A magic thing with attack numbers filed under another kind (#2669, part 2): `pack:check` names it and asks what it is.
// Every item is invented.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { hiddenWeaponNotes } from './pack-hidden-weapon.mjs';

const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PIKE = { id: 'misc-07', name: 'Pike of the ninth heron', category: 'magic-misc', weapon: { damage: '1d8' } };
const notesOf = (...items) => hiddenWeaponNotes({ items });

describe('a magic item with attack numbers in a category that is no weapon', () => {
  // Purpose: such an item gives one note, which names it, its category and the category a weapon takes.
  it('is named, with what to write', () => {
    const notes = notesOf(PIKE);
    expect(notes).toHaveLength(1);
    for (const word of ['"misc-07"', '"magic-misc"', '"magic-weapon"']) expect(notes[0]).toContain(word);
  });

  // Purpose: the word "magic" counts at either end of the category, and an item with no id is named by its name.
  it('is found in "misc-magic" too, and named by its name when it has no id', () => {
    const [note] = notesOf({ ...PIKE, id: undefined, category: 'misc-magic' });
    expect(note).toContain('"Pike of the ninth heron"');
  });

  // Purpose: nothing is said of an item the rule does not touch: a weapon, ammunition, the word "magic" alone, one made on
  // a base, one with no attack numbers, and a plain flask that can be thrown.
  it.each([
    ['a magic weapon', { category: 'magic-weapon' }],
    ['magic ammunition', { category: 'magic-ammunition' }],
    ['the category "magic" alone', { category: 'magic' }],
    ['an item made on a base', { baseId: 'pike' }],
    ['an item with no attack numbers', { weapon: undefined }],
    ['a plain thing', { category: 'misc' }],
    ['an item with no category', { category: undefined }],
  ])('is not said of %s', (_what, change) => {
    expect(notesOf({ ...PIKE, ...change })).toEqual([]);
  });

  // Purpose: a file with no list of items, or one with rows that are no items, is passed over.
  it('passes over a file with no items', () => {
    expect(hiddenWeaponNotes({})).toEqual([]);
    expect(hiddenWeaponNotes(null)).toEqual([]);
    expect(notesOf(null, 'pike', 7)).toEqual([]);
  });

  // Purpose: the command prints the note among the Format notes and its exit code stays 0.
  it('is printed by the checker, which still passes', () => {
    const folder = mkdtempSync(join(tmpdir(), 'hidden-weapon-'));
    try {
      const path = join(folder, 'pack.json');
      writeFileSync(path, JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { name: 'Heronmere Arms', version: '1.0.0' }, items: [PIKE] }));
      const run = spawnSync(process.execPath, [join(CHECKOUT, 'scripts/check-pack.mjs'), path], { encoding: 'utf8', cwd: CHECKOUT });
      expect(run.stdout).toContain('items: "misc-07": a "weapon" block in the category "magic-misc"');
      expect(run.status).toBe(0);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
