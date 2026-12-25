// Marching order worked out (SB12): one file, front to back. Invented characters.
//   Stored rows, of one or of up to three from before SB12, are read leniently as one file: front row first, each row left
//   to right, no id twice.
//   The order shows the party as it is: who left goes, who's new joins at the back.
//   A move takes one character to another place.
//   The log says what one move did ("moved Ash to the front"), else "changed the marching order".
import { describe, expect, it } from 'vitest';
import { arrange, moveRow, moveWords, namesWords, readRows } from './marchingRows.ts';

const names: Record<string, string> = { ash: 'Ash', wren: 'Wren', moss: 'Moss', reed: 'Reed' };
const name = (id: string) => names[id] ?? 'someone';

describe('reading and arranging', () => {
  // Purpose: an order stored in rows of one to three reads as one file, front row first, left to right.
  it('reads rows of one to three as one file, front row first, left to right', () => {
    expect(readRows([['wren', 'ash'], ['reed'], ['moss', 'fern', 'pell']])).toEqual([['wren'], ['ash'], ['reed'], ['moss'], ['fern'], ['pell']]);
  });

  // Purpose: a stored value that isn't an order never breaks the read: what isn't an id is left out, and nobody comes twice.
  it('reads stored rows leniently: no id twice, no empty rows', () => {
    expect(readRows([['ash', 'ash'], [], ['wren', 7, 'moss'], ['ash', 'reed'], 'odd'])).toEqual([['ash'], ['wren'], ['moss'], ['reed']]);
    expect(readRows(null)).toEqual([]);
  });

  // Purpose: the order shows the party of now, whatever was stored.
  it('who left goes; who is new joins at the back', () => {
    expect(arrange([['ash', 'gone'], ['gone-too'], ['wren']], ['wren', 'ash', 'moss', 'reed'])).toEqual([['ash'], ['wren'], ['moss'], ['reed']]);
    expect(arrange([], ['ash', 'wren'])).toEqual([['ash'], ['wren']]);
  });
});

const file = [['ash'], ['wren'], ['moss'], ['reed']];

describe('moving', () => {
  // Purpose: a move changes one character's place and keeps the others in their order; a place outside the file changes nothing.
  it('takes one character to another place', () => {
    expect(moveRow(file, 3, 0)).toEqual([['reed'], ['ash'], ['wren'], ['moss']]);
    expect(moveRow(file, 0, 2)).toEqual([['wren'], ['moss'], ['ash'], ['reed']]);
    expect(moveRow(file, 0, 9)).toEqual(file);
  });
});

describe('what a change did, in words', () => {
  // Purpose: the log names one move plainly, and calls anything bigger a change.
  it('names one move plainly, and anything bigger as a change', () => {
    expect(moveWords(file, moveRow(file, 3, 0), name)).toBe('moved Reed to the front');
    expect(moveWords(file, moveRow(file, 0, 3), name)).toBe('moved Ash to the back');
    expect(moveWords(file, moveRow(file, 3, 1), name)).toBe('moved Reed to place 2');
    expect(moveWords(file, [['reed'], ['moss'], ['wren'], ['ash']], name)).toBe('changed the marching order');
    expect(moveWords(file, file, name)).toBe('changed the marching order');
  });

  // Purpose: the first move after SB12 goes from rows of up to three to rows of one, and the log names only the move.
  it('reads a stored order in rows of up to three as the one file it was', () => {
    expect(moveWords([['ash', 'wren'], ['moss', 'reed']], [['reed'], ['ash'], ['wren'], ['moss']], name)).toBe('moved Reed to the front');
  });

  it('counts someone new as already at the back of the old order', () => {
    expect(moveWords([['ash'], ['wren']], [['reed'], ['ash'], ['wren']], name)).toBe('moved Reed to the front');
  });

  it('lists names as people say them', () => {
    expect([namesWords([]), namesWords(['Ash']), namesWords(['Ash', 'Wren']), namesWords(['Ash', 'Wren', 'Moss'])]).toEqual(['someone', 'Ash', 'Ash and Wren', 'Ash, Wren and Moss']);
  });
});
