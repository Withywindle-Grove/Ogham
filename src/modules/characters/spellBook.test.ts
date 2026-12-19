// The spell book's readers (SB-1 #995, expand; spec magic-tab-spell-books, Every reader of the spell book; seam A).
// Invented spells and books only (hard rule 2): Wenna Rook's Travelling book and Home book. What it checks:
//   * the old flat list reads as one book with the caster, and an empty list as no book;
//   * the new list of books reads as written, with each state;
//   * every spell known counts every book in any state, each spell once;
//   * the spells at hand count only the books with the caster;
//   * anything the app can't read is skipped, never thrown, and never hides a spell.
import { describe, expect, it } from 'vitest';
import { booksOf, spellsAtHand, spellsKnown } from './spellBook.ts';

const travelling = { id: 'travelling', name: 'Travelling book', state: 'with', spells: ['glimmer', 'reed-whisper'] };
const home = { id: 'home', name: 'Home book', state: 'home', where: 'at the tower in Saltmere', spells: ['ward-of-the-fen', 'glimmer'] };

describe('booksOf', () => {
  // Purpose: a character saved before the books has a flat list; it reads as the one book the migration makes of it.
  it('reads the old flat list as one book, "Spell book", with the caster, its spells unchanged', () => {
    expect(booksOf(['glimmer', 'reed-whisper'])).toEqual([{ id: 'spell-book', name: 'Spell book', state: 'with', where: null, spells: ['glimmer', 'reed-whisper'] }]);
  });

  // Purpose: a caster with no spells yet has no book, in either shape, and a value of another kind reads as none.
  it('reads an empty old list, or nothing stored, as no book', () => {
    expect(booksOf([])).toEqual([]);
    expect(booksOf(null)).toEqual([]);
    expect(booksOf(undefined)).toEqual([]);
    expect(booksOf('glimmer')).toEqual([]);
  });

  // Purpose: the new shape reads book by book, with its name, state, where it is kept and its spells.
  it('reads the new list of books with each name, state, place and spells', () => {
    expect(booksOf([travelling, home])).toEqual([
      { id: 'travelling', name: 'Travelling book', state: 'with', where: null, spells: ['glimmer', 'reed-whisper'] },
      { id: 'home', name: 'Home book', state: 'home', where: 'at the tower in Saltmere', spells: ['ward-of-the-fen', 'glimmer'] },
    ]);
  });

  // Purpose: a book with no spells list, and a spell id that is not text, are skipped without an error.
  it('skips a book with no spells list and anything that is not a spell id', () => {
    expect(booksOf([{ id: 'torn', name: 'Torn book' }, 'glimmer', { ...travelling, spells: ['glimmer', 7, null] }])).toEqual([
      { id: 'travelling', name: 'Travelling book', state: 'with', where: null, spells: ['glimmer'] },
    ]);
  });

  // Purpose: a value the app can't read never hides a book's spells: an unknown state reads as with the caster.
  it('reads a state it does not know as with the caster, and a missing id or name from its place', () => {
    expect(booksOf([{ state: 'drowned', spells: ['glimmer'] }])).toEqual([{ id: 'book-1', name: 'Spell book', state: 'with', where: null, spells: ['glimmer'] }]);
  });
});

describe('spellsKnown', () => {
  // Purpose: the old flat list gives the same spells, in the same order, as before the books.
  it('gives the old flat list as stored', () => {
    expect(spellsKnown(['glimmer', 'reed-whisper'])).toEqual(['glimmer', 'reed-whisper']);
  });

  // Purpose: the marks, counts and "used by" read every book, lost and captured too, and a spell in two books once.
  it('gives every spell of every book, lost and captured included, each once, in book order', () => {
    const lost = { id: 'old', name: 'Old book', state: 'lost', spells: ['unmake-fear'] };
    const taken = { id: 'taken', name: 'Taken book', state: 'captured', spells: ['phantom-lantern'] };
    expect(spellsKnown([travelling, home, lost, taken])).toEqual(['glimmer', 'reed-whisper', 'ward-of-the-fen', 'unmake-fear', 'phantom-lantern']);
  });

  // Purpose: no book, no spells.
  it('gives nothing for no book', () => {
    expect(spellsKnown([])).toEqual([]);
  });
});

describe('spellsAtHand', () => {
  // Purpose: the old flat list's one book is with the caster, so every spell in it is at hand, as before.
  it('gives the old flat list as stored: its one book is with the caster', () => {
    expect(spellsAtHand(['glimmer', 'reed-whisper'])).toEqual(['glimmer', 'reed-whisper']);
  });

  // Purpose: Memorise offers the spells of every book carried, and none from a book at home, lost or captured.
  it('gives only the spells of the books with the caster, two carried books both counted, each spell once', () => {
    const second = { id: 'pocket', name: 'Pocket book', state: 'with', spells: ['reed-whisper', 'phantom-lantern'] };
    const lost = { id: 'old', name: 'Old book', state: 'lost', spells: ['unmake-fear'] };
    const taken = { id: 'taken', name: 'Taken book', state: 'captured', spells: ['make-fear'] };
    expect(spellsAtHand([travelling, home, second, lost, taken])).toEqual(['glimmer', 'reed-whisper', 'phantom-lantern']);
  });

  // Purpose: with no book carried, nothing is at hand.
  it('gives nothing when no book is with the caster', () => {
    expect(spellsAtHand([home, { ...travelling, state: 'lost' }])).toEqual([]);
  });
});
