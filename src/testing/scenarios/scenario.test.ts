// The shared scenarios' own helpers (#2624): a read's text is compared before and after, so it must not turn on the
// order the database happened to send rows in.
import { describe, expect, it } from 'vitest';
import { readText } from './scenario.ts';

const names = (people: [string, string][], gms: string[]) => ({ people: new Map(people), gms: new Set(gms) });
const A: [string, string] = ['a', 'Wren'];
const B: [string, string] = ['b', 'Ash'];

describe('readText', () => {
  // Purpose: the same rows of a Map or a Set, met in another order, make the same text.
  it('gives the same text for the same rows in another order', () => {
    expect(readText(names([B, A], ['b', 'a']))).toBe(readText(names([A, B], ['a', 'b'])));
  });

  // Purpose: the sort hides no difference: an added, missing or changed row still changes the text.
  it('gives another text for one row more, one fewer or one changed', () => {
    const base = readText(names([A, B], ['a']));
    for (const other of [names([A, B, ['c', 'Sedge']], ['a']), names([A], ['a']), names([A, ['b', 'Reed']], ['a']), names([A, B], ['a', 'b']), names([A, B], [])])
      expect(readText(other), readText(other)).not.toBe(base);
  });

  // Purpose: only Maps and Sets are sorted. An array, such as the log's lines, in another order is another text.
  it('keeps the order of an array', () => {
    expect(readText({ log: [1, 2] })).not.toBe(readText({ log: [2, 1] }));
  });
});
