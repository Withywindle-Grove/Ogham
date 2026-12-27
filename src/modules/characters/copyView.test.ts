// What Copy a spell shows (specs/magic-tab.md, MGT10, #999; page 104, 104-D6 to D10). Invented spells only.
import { describe, expect, it } from 'vitest';
import type { InventoryLine } from '../inventory/inventory.ts';
import { copyBooks, copyThings, whyNotCopy, type Copyist } from './copyView.ts';
import type { SpellBookVolume } from './spellBook.ts';

const line = (more: Partial<InventoryLine>) => ({ id: 'line', actorId: 'wren', name: 'Reed scroll', approval: 'approved', identified: true, details: { spells: ['hush'] }, ...more }) as InventoryLine;
const book = (spells: string[], more: Partial<SpellBookVolume> = {}): SpellBookVolume => ({ id: 'ledger', name: 'Mossy ledger', state: null, spells, ...more });

describe('the things to copy from', () => {
  // Purpose: hard rule 5: a thing that is not identified gives no spell and no sign that it holds any, even where the
  // reader's device holds them.
  it('leaves out a thing that is not identified', () => {
    expect(copyThings([line({ identified: false })], 'wren')).toEqual([]);
  });

  // Purpose: only what this character carries, approved, and with spells in it, in the pack's order.
  it('lists what the character carries that holds spells', () => {
    const lines = [line({ id: 'a' }), line({ id: 'b', actorId: 'ash' }), line({ id: 'c', approval: 'pending' }), line({ id: 'd', details: {} }), line({ id: 'e', name: 'Eel-skin book', details: { spells: ['hush', 'mud-grip', 'hush'] } })];
    expect(copyThings(lines, 'wren')).toEqual([
      { lineId: 'a', name: 'Reed scroll', spells: ['hush'] },
      { lineId: 'e', name: 'Eel-skin book', spells: ['hush', 'mud-grip'] },
    ]);
  });
});

describe('why a spell can’t be copied', () => {
  const LEVELS: Record<string, number> = { spark: 0, hush: 1, 'mud-grip': 2, 'long-night': 3 };
  const now = (id: string) => (id === 'old-hush' ? 'hush' : id);
  const caster = (more: Partial<Copyist> = {}): Copyist => ({ level: 3, slots: [2, 1], books: [], failures: [], idNow: now, listLevel: (id) => LEVELS[now(id)] ?? null, ...more });

  // Purpose: a spell of the class's list at a level the caster casts, and a level 0 spell, can be copied.
  it('lets a spell within reach be copied', () => {
    for (const spell of ['spark', 'hush', 'mud-grip']) expect(whyNotCopy(spell, caster())).toBeNull();
  });

  // Purpose: the two the database does not refuse: a level the caster has no spells of, and a spell off the class's list.
  it('stops a spell above the caster’s level, and one off the class’s list', () => {
    expect(whyNotCopy('long-night', caster())).toEqual({ kind: 'tooHigh' });
    expect(whyNotCopy('eel-song', caster())).toEqual({ kind: 'offList' });
  });

  // Purpose: a spell in a book at hand is known, under an old id too; one only in a lost or destroyed book is not.
  it('stops a spell in a book at hand, not one in a lost or destroyed book', () => {
    expect(whyNotCopy('hush', caster({ books: [book(['old-hush'])] }))).toEqual({ kind: 'known' });
    for (const state of ['lost', 'destroyed'] as const) expect(whyNotCopy('hush', caster({ books: [book(['hush'], { state })] }))).toBeNull();
  });

  // Purpose: a failure holds for good, or until its level: at that level the spell can be tried again.
  it('stops a failed spell for good, or until the level it names', () => {
    expect(whyNotCopy('hush', caster({ failures: [{ spell: 'hush', againAtLevel: null }] }))).toEqual({ kind: 'never' });
    expect(whyNotCopy('hush', caster({ failures: [{ spell: 'hush', againAtLevel: 4 }] }))).toEqual({ kind: 'later', level: 4 });
    expect(whyNotCopy('hush', caster({ failures: [{ spell: 'hush', againAtLevel: 3 }] }))).toBeNull();
  });

  // Purpose: where two reasons hold, the first of known, failed, not the class's, too high is said.
  it('says known before failed, and failed before the list and the level', () => {
    const failures = ['hush', 'eel-song', 'long-night'].map((spell) => ({ spell, againAtLevel: null }));
    expect(whyNotCopy('hush', caster({ books: [book(['hush'])], failures }))).toEqual({ kind: 'known' });
    expect(whyNotCopy('eel-song', caster({ failures }))).toEqual({ kind: 'never' });
    expect(whyNotCopy('long-night', caster({ failures }))).toEqual({ kind: 'never' });
  });
});

describe('the books to copy into', () => {
  const levelOf = (spell: string) => (spell === 'mud-grip' ? 2 : 1);

  // Purpose: a book is full only when the spells of this level reach the limit; one place left is room.
  it('marks a book with no room at the spell’s level', () => {
    const books = [book(['hush', 'marsh-light', 'mud-grip'], { id: 'a' }), book(['hush', 'mud-grip'], { id: 'b' })];
    expect(copyBooks(books, 1, 2, levelOf).map((b) => b.full)).toEqual([true, false]);
    expect(copyBooks(books, 1, 0, levelOf).map((b) => b.full)).toEqual([true, true]);
    expect(copyBooks(books, 1, null, levelOf).map((b) => b.full)).toEqual([false, false]);
  });

  // Purpose: a lost or destroyed book is not offered, and the others keep their place, so their cover does not change.
  it('leaves out a lost and a destroyed book, and keeps the others’ places', () => {
    const books = [book([], { id: 'a', state: 'lost' }), book([], { id: 'b' }), book([], { id: 'c', state: 'destroyed' }), book([], { id: 'd' })];
    expect(copyBooks(books, 1, 2, levelOf).map((b) => [b.id, b.place])).toEqual([
      ['b', 1],
      ['d', 3],
    ]);
  });
});
