// Whether the rows the database reads are the item's the GM reads on the sheet (#2090): a tap shows the database's.
import { describe, expect, it } from 'vitest';
import { magicOnSheet, sameRows } from './magicOnSheet.ts';

const comb = magicOnSheet({ text: 'A shell comb', magicItem: { name: 'Comb of the Tides', properties: [{ id: 'calm', text: 'It calms one wave.' }, { id: 'cold', text: 'It is cold.' }] } })!.rows!;
const read = (change: Partial<{ id: string; text: string; shown: boolean }> = {}) => [
  { id: '', text: 'Comb of the Tides', shown: false },
  { id: 'calm', text: 'It calms one wave.', shown: false, ...change },
  { id: 'cold', text: 'It is  cold.', shown: false },
];

describe('sameRows', () => {
  // Purpose: the same ids in the same order with the same words, spacing apart, are the item; a row shown before keeps the
  // words of then, and a shown row the pack no longer has stands after the rest.
  it('takes the same rows, and one shown in older words', () => {
    expect(sameRows(comb, read())).toBe(true);
    expect(sameRows(comb, read({ text: 'It calmed a wave.', shown: true }))).toBe(true);
    expect(sameRows(comb, [...read(), { id: 'gone', text: 'It sang.', shown: true }])).toBe(true);
  });

  // Purpose (hard rule 5): other words, another row in the place, or a row missing is another table's item: a tap would
  // show players words the GM does not read beside the eye.
  it('refuses other words, another id and a missing row', () => {
    expect(sameRows(comb, read({ text: 'It drowns its holder.' }))).toBe(false);
    expect(sameRows(comb, read({ id: 'curse', shown: true }))).toBe(false);
    expect(sameRows(comb, read().slice(0, 2))).toBe(false);
  });
});
