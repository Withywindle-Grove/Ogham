// A class's or a kindred's spread as the book prints it (fx2-18, fx2-19, fx2-23; FX2-10, #751): the fields' reader and
// the blocks the pages are made from. Invented text only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { readSpread, spreadPageBlocks } from './spread.ts';

const spread = {
  blocks: [
    { lead: 'Requirement', text: 'None.' },
    { lead: 'Hit dice', text: '1d8.' },
    { h: 'Keeping the lamps' },
    { p: 'A lantern warden tends the lamps of the fen road.' },
    { source: 'pp. 18 to 19' },
  ],
};

describe('the spread fields (FX2-10)', () => {
  // Purpose: a class's spread is read as rule text in blocks, its source kept apart, and its after-level text in level
  // order, whether written as plain words or as blocks.
  it('reads the spread and the after-level text in level order', () => {
    const read = readSpread({
      spread,
      afterLevel: [
        { level: 9, text: { blocks: [{ p: 'The warden may build a lamp house.' }] } },
        { level: 5, text: 'The warden lights a lamp with a word.' },
      ],
    });
    expect(read?.blocks.map((b) => b.kind)).toEqual(['lead', 'lead', 'h', 'p']);
    expect(read?.sources).toEqual(['pp. 18 to 19']);
    expect(read?.afterLevel.map((a) => a.level)).toEqual([5, 9]);
    expect(read?.afterLevel[0]?.text.words).toBe('The warden lights a lamp with a word.');
    expect(read?.afterLevel[1]?.text.blocks).not.toBeNull();
  });

  // Purpose: without a spread there are no pages, and the after-level text is not shown on its own (B5).
  it('gives nothing without a spread, even when after-level text is given', () => {
    expect(readSpread({ afterLevel: [{ level: 5, text: 'The warden lights a lamp with a word.' }] })).toBeNull();
    expect(readSpread({ spread: { blocks: [] } })).toBeNull();
    expect(readSpread({ spread: 7 })).toBeNull();
  });

  // Purpose: an after-level entry with a level that is not a whole number of 1 or more, or with no words, is left out
  // (the checker names it); the rest are kept.
  it('leaves out an after-level entry with a bad level or no words', () => {
    const read = readSpread({
      spread,
      afterLevel: [{ level: 0, text: 'Zero.' }, { level: 2.5, text: 'Half.' }, { level: '3', text: 'Words.' }, { level: 4, text: '' }, { level: 6, text: 'Kept.' }, 'odd'],
    });
    expect(read?.afterLevel.map((a) => a.level)).toEqual([6]);
  });
});

describe('the blocks the pages are made from (B24)', () => {
  // Purpose: the pages end with each after-level text, in level order, under "After reaching level N"; the spread's
  // source is not one of the page's blocks (the foot reads it).
  it('ends with each after-level text under its heading, in level order', () => {
    const read = readSpread({
      spread,
      afterLevel: [
        { level: 9, text: { blocks: [{ p: 'The warden may build a lamp house.' }, { list: ['A keeper', 'A lamp'] }] } },
        { level: 5, text: 'The warden lights a lamp with a word.' },
      ],
    });
    const blocks = spreadPageBlocks(read!);
    expect(blocks.slice(4)).toEqual([
      { kind: 'h', text: 'After reaching level 5' },
      { kind: 'p', text: 'The warden lights a lamp with a word.' },
      { kind: 'h', text: 'After reaching level 9' },
      { kind: 'p', text: 'The warden may build a lamp house.' },
      { kind: 'list', items: ['A keeper', 'A lamp'], numbered: false },
    ]);
    expect(blocks.some((b) => b.kind === 'source')).toBe(false);
  });
});
