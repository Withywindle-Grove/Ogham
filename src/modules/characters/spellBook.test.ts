// The spell book's readers (#995; spec magic-tab, MGT2, Every reader of the old list). Invented spells and books only
// (hard rule 2): Wenna Rook's Travelling book and Home book. What it checks:
//   * the old flat list reads as one book, and an empty list as no book;
//   * the list of books reads as written, with each state (none, lost, destroyed);
//   * every spell known counts every book in any state, each spell once;
//   * the spells at hand count only the books that are neither lost nor destroyed;
//   * anything the app can't read is skipped, never thrown, and never hides a spell.
import { describe, expect, it } from 'vitest';
import { booksOf, spellsAtHand, spellsKnown } from './spellBook.ts';

const travelling = { id: 'travelling', name: 'Travelling book', state: null, spells: ['glimmer', 'reed-whisper'] };
const home = { id: 'home', name: 'Home book', state: null, spells: ['ward-of-the-fen', 'glimmer'] };

describe('booksOf', () => {
  // Purpose: a character saved before the books has a flat list; it reads as the one book the migration makes of it.
  it('reads the old flat list as one book, "Spell book", its spells unchanged', () => {
    expect(booksOf(['glimmer', 'reed-whisper'])).toEqual([{ id: 'spell-book', name: 'Spell book', state: null, spells: ['glimmer', 'reed-whisper'] }]);
  });

  // Purpose: a caster with no spells yet has no book, in either shape, and a value of another kind reads as none.
  it('reads an empty old list, or nothing stored, as no book', () => {
    expect(booksOf([])).toEqual([]);
    expect(booksOf(null)).toEqual([]);
    expect(booksOf(undefined)).toEqual([]);
    expect(booksOf('glimmer')).toEqual([]);
  });

  // Purpose: the list of books reads book by book, with its name, state and spells.
  it('reads the list of books with each name, state and spells', () => {
    expect(booksOf([travelling, { ...home, state: 'lost' }, { id: 'old', name: 'Old book', state: 'destroyed', spells: [] }])).toEqual([
      { id: 'travelling', name: 'Travelling book', state: null, spells: ['glimmer', 'reed-whisper'] },
      { id: 'home', name: 'Home book', state: 'lost', spells: ['ward-of-the-fen', 'glimmer'] },
      { id: 'old', name: 'Old book', state: 'destroyed', spells: [] },
    ]);
  });

  // Purpose: a book with no spells list, and a spell id that is not text, are skipped without an error.
  it('skips a book with no spells list and anything that is not a spell id', () => {
    expect(booksOf([{ id: 'torn', name: 'Torn book' }, 'glimmer', { ...travelling, spells: ['glimmer', 7, null] }])).toEqual([
      { id: 'travelling', name: 'Travelling book', state: null, spells: ['glimmer'] },
    ]);
  });

  // Purpose: a value the app can't read never hides a book's spells: an unknown state reads as none.
  it('reads a state it does not know as none, and a missing id or name from its place', () => {
    expect(booksOf([{ state: 'drowned', spells: ['glimmer'] }])).toEqual([{ id: 'book-1', name: 'Spell book', state: null, spells: ['glimmer'] }]);
    expect(spellsAtHand([{ state: 'drowned', spells: ['glimmer'] }])).toEqual(['glimmer']);
  });
});

describe('spellsKnown', () => {
  // Purpose: the old flat list gives the same spells, in the same order, as before the books.
  it('gives the old flat list as stored', () => {
    expect(spellsKnown(['glimmer', 'reed-whisper'])).toEqual(['glimmer', 'reed-whisper']);
  });

  // Purpose: the marks, counts and "used by" read every book, lost and destroyed too, and a spell in two books once.
  it('gives every spell of every book, lost and destroyed included, each once, in book order', () => {
    const lost = { id: 'old', name: 'Old book', state: 'lost', spells: ['unmake-fear'] };
    const burnt = { id: 'burnt', name: 'Burnt book', state: 'destroyed', spells: ['phantom-lantern'] };
    expect(spellsKnown([travelling, home, lost, burnt])).toEqual(['glimmer', 'reed-whisper', 'ward-of-the-fen', 'unmake-fear', 'phantom-lantern']);
  });

  // Purpose: no book, no spells.
  it('gives nothing for no book', () => {
    expect(spellsKnown([])).toEqual([]);
  });
});

describe('spellsAtHand', () => {
  // Purpose: nothing has happened to the old flat list's one book, so every spell in it is at hand, as before.
  it('gives the old flat list as stored', () => {
    expect(spellsAtHand(['glimmer', 'reed-whisper'])).toEqual(['glimmer', 'reed-whisper']);
  });

  // Purpose: Memorise offers the spells of every book that is neither lost nor destroyed, and none of the others.
  it('leaves out the lost and destroyed books, each spell once', () => {
    const lost = { id: 'old', name: 'Old book', state: 'lost', spells: ['unmake-fear'] };
    const burnt = { id: 'burnt', name: 'Burnt book', state: 'destroyed', spells: ['make-fear'] };
    expect(spellsAtHand([travelling, home, lost, burnt])).toEqual(['glimmer', 'reed-whisper', 'ward-of-the-fen']);
  });

  // Purpose: with every book lost or destroyed, nothing is at hand.
  it('gives nothing when every book is lost or destroyed', () => {
    expect(spellsAtHand([{ ...home, state: 'destroyed' }, { ...travelling, state: 'lost' }])).toEqual([]);
  });
});
