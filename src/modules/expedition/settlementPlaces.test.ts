// The Settlement tab's Places tile, worked out (STL6, #1144; SM5; ts-29, ts-31; page 87). Invented names only (hard
// rule 2). What it checks, in plain words:
//   1. Open places come first and closed ones go apart, each list in the order given.
//   2. A character stands at a place only when it is in this settlement and its spot names that place; the reader's
//      own character is marked; a character with no name read yet is left out.
//   3. Names are read only when someone stands at a place of this settlement.
//   4. A row's words say who is there, in plain English.
import { describe, expect, it } from 'vitest';
import type { Whereabouts } from './play.ts';
import { anyoneAtAPlace, closedWords, openFirst, peopleAtPlaces, peopleWords } from './settlementPlaces.ts';

const at = (actorId: string, placeId: string, spot: string | null): Whereabouts => ({ actorId, placeId, placeName: 'Mossford', spot, arrivedSeconds: 0 });

describe('the Places tile (STL6)', () => {
  it('puts open places first and closed ones apart, in the order given', () => {
    // Purpose: a closed place goes to the folded group at the foot, and nothing else moves (ts-29).
    const rows = [
      { name: 'Reed Market', open: true },
      { name: 'Smithy', open: false },
      { name: 'Inn', open: true },
      { name: 'Tannery', open: false },
    ];
    const { open, closed } = openFirst(rows, (r) => r.open);
    expect(open.map((r) => r.name)).toEqual(['Reed Market', 'Inn']);
    expect(closed.map((r) => r.name)).toEqual(['Smithy', 'Tannery']);
  });

  it("finds who stands at each place of this settlement, and marks the reader's own", () => {
    // Purpose: the letters beside a place are the characters whose spot names it in this settlement, and the reader's
    // own character carries the mark the pin follows (ts-31).
    const names = new Map([
      ['wenna', 'Wenna'],
      ['odo', 'Odo'],
      ['tam', 'Tam'],
    ]);
    const letters = new Map([
      ['wenna', 'W'],
      ['odo', 'O'],
      ['tam', 'T'],
    ]);
    const where = [at('wenna', 'mossford', 'place:inn'), at('odo', 'mossford', 'place:inn'), at('tam', 'mossford', null), at('bree', 'mossford', 'place:market'), at('ash', 'saltmere', 'place:inn')];
    const people = peopleAtPlaces(where, 'mossford', names, letters, new Set(['wenna']));
    expect(people.get('place:inn')).toEqual([
      { id: 'wenna', name: 'Wenna', letters: 'W', own: true },
      { id: 'odo', name: 'Odo', letters: 'O', own: false },
    ]);
    // Tam has no spot; Bree's name is not read; Ash is in another settlement.
    expect([...people.keys()]).toEqual(['place:inn']);
  });

  it('asks for names only when someone stands at a place of this settlement', () => {
    // Purpose: with no spot set (no "Go here" yet), the tab reads no names: no extra request per tap.
    expect(anyoneAtAPlace(null, 'mossford')).toBe(false);
    expect(anyoneAtAPlace([at('wenna', 'mossford', null), at('ash', 'saltmere', 'place:inn')], 'mossford')).toBe(false);
    expect(anyoneAtAPlace([at('wenna', 'mossford', 'place:inn')], 'mossford')).toBe(true);
  });

  it('says who is there in plain words, and why a closed place is closed', () => {
    // Purpose: a screen reader hears who is at a place, and a closed row's pop-up names the place (hard rule 10).
    const person = (name: string) => ({ id: name, name, letters: name[0]!, own: false });
    expect(peopleWords([])).toBe('');
    expect(peopleWords([person('Wenna')])).toBe('Wenna here');
    expect(peopleWords([person('Wenna'), person('Odo')])).toBe('Wenna and Odo here');
    expect(peopleWords([person('Wenna'), person('Odo'), person('Tam')])).toBe('Wenna, Odo and Tam here');
    expect(closedWords('Hobb’s Smithy').title).toBe('Hobb’s Smithy is closed');
  });
});
