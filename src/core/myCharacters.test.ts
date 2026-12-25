import { describe, expect, it } from 'vitest';
import { parseHpMax, spellBooksOfRow } from './myCharacters.ts';

describe('the spell books of a character row (#996)', () => {
  const home = { id: 'home', name: 'Home book', state: null, spells: ['glimmer'], place: 2 };
  const old = { id: 'old', name: 'Old book', state: 'lost', spells: ['reed-hum'], place: 1 };

  // Purpose: the books come in their own order, whatever order the read gave them in, with the failed spells beside them.
  it('gives the books by place, and the failed spells', () => {
    expect(spellBooksOfRow({ spell_books: [home, old], spell_failures: [{ spell: 'mud-wink', again_at_level: null }] })).toEqual({
      spellBooks: [old, home],
      spellFailures: [{ spell: 'mud-wink', againAtLevel: null }],
    });
  });

  // Purpose: a reader who may not read the books, and a copy a device kept from before them, fall back on the old list:
  // the books are left out, never an empty list that would read as "no spells".
  it('leaves the books out when none was read', () => {
    expect(spellBooksOfRow({ spell_books: [], spell_failures: [] })).toEqual({ spellFailures: [] });
    expect(spellBooksOfRow({})).toEqual({ spellFailures: [] });
  });
});

describe('typing HP max', () => {
  it('leaves it empty when nothing is typed', () => {
    expect(parseHpMax('')).toBeUndefined();
    expect(parseHpMax('   ')).toBeUndefined();
  });

  it('accepts a whole number of at least 1', () => {
    expect(parseHpMax('5')).toBe(5);
    expect(parseHpMax(' 12 ')).toBe(12);
  });

  it('refuses anything else, so the screen can say why', () => {
    for (const bad of ['0', '-3', '2.5', 'five', '5 hp']) {
      expect(parseHpMax(bad), bad).toBeNull();
    }
  });
});
