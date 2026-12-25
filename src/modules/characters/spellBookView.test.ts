// What the spell books' pop-up shows (specs/magic-tab.md, MGT9; page 104, frames 104-D1 to D4). Invented spells only.
import { describe, expect, it } from 'vitest';
import type { MagicRow } from './magic.ts';
import type { SpellBookVolume } from './spellBook.ts';
import { bookPages } from './spellBookView.ts';

const LEVELS: Record<string, number> = { spark: 0, hush: 1, 'marsh-light': 1, 'mud-grip': 2, 'long-night': 4 };
const rowsOf = (book: SpellBookVolume) => book.spells.map((id) => ({ key: id, name: id, choice: { id, level: LEVELS[id] } }) as unknown as MagicRow);
const book = (spells: string[], state: SpellBookVolume['state'] = null): SpellBookVolume => ({ id: 'b', name: 'Mossy ledger', state, spells });
/** Each level as [level, spells, limit]. */
const shown = (b: SpellBookVolume, capAt: (level: number) => number | null, slots: number[]) => bookPages([b], rowsOf, capAt, slots)[0]!.levels.map((l) => [l.level, l.rows.length, l.cap]);

describe('a spell book by level', () => {
  // Purpose: a level the caster casts at shows with room left, even empty; one the caster can't cast at doesn't.
  it('shows an empty level that the rule leaves room at, only where the caster casts', () => {
    expect(shown(book(['hush']), () => 3, [3, 2])).toEqual([[1, 1, 3], [2, 0, 3]]);
  });

  // Purpose: with no limit there is no count and no empty level.
  it('shows only the levels with a spell when the rule has no limit', () => {
    expect(shown(book(['mud-grip', 'hush']), () => null, [3, 2])).toEqual([[1, 1, null], [2, 1, null]]);
  });

  // Purpose: a spell the caster can't cast yet is still in the book, and minor spells come first with no limit.
  it('shows every spell the book holds, in the order of the levels', () => {
    expect(shown(book(['long-night', 'spark', 'hush']), (level) => (level === 0 ? null : level === 1 ? 3 : 0), [3])).toEqual([[0, 1, null], [1, 1, 3], [4, 1, 0]]);
  });

  // Purpose: a lost or destroyed book shows what it held, with no count and no empty level.
  it('shows no count in a lost or a destroyed book', () => {
    for (const state of ['lost', 'destroyed'] as const) expect(shown(book(['hush'], state), () => 3, [3, 2])).toEqual([[1, 1, null]]);
  });

  // Purpose: the books keep the order they were given in.
  it('keeps the books in their order', () => {
    expect(bookPages([{ ...book([]), id: 'z' }, { ...book([]), id: 'a' }], rowsOf, () => null, []).map((p) => p.id)).toEqual(['z', 'a']);
  });
});
