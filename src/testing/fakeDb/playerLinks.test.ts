// The stand-in reads the book's marks as the database does (#2367): the same case table as
// supabase/tests/text-2367-marks-for-players.test.ts.
import { describe, expect, it } from 'vitest';
import { plainLinks } from '../../modules/library/linkMarks.ts';
import { BROKEN_CASES, MASK_CASES, MASK_FACE, OLD_TOM, OPEN_CASES, OPEN_LINKS, TEXT_CASES } from '../textMarkCases.ts';
import { masked, patternOf } from './magicWords.ts';
import { markedDeep, markedText, plainText, playerMarkedText } from './playerLinks.ts';

describe('a text as a player is sent it, on the stand-in', () => {
  // Purpose: the book's marks stay, a link is its label, and no id is left, whatever is broken.
  it.each(TEXT_CASES)('$says', ({ text, read }) => {
    expect(markedText(text)).toBe(read);
    expect(read).not.toContain(OLD_TOM);
  });

  // Purpose: a reader that draws no marks prints words alone, so no old version of the app shows a raw mark.
  it.each(TEXT_CASES)('prints as plain words in a reader that draws no marks: $says', ({ read }) => {
    expect(plainLinks(read)).not.toMatch(/\[\[|mark:/);
  });

  // Purpose: in the setting (#2505) a link the player may open stays too, in, round or beside a mark, and no other id is left.
  it.each(OPEN_CASES)('in the setting $says', ({ text, read }) => {
    expect(playerMarkedText(text, OPEN_LINKS)).toBe(read);
    expect(read).not.toContain(OLD_TOM);
    expect(plainLinks(read)).not.toMatch(/\[\[|mark:/);
  });

  // Purpose: with no link open, a text of the setting reads as a place's text does.
  it.each(TEXT_CASES)('in the setting, with no link open: $says', ({ text, read }) => {
    expect(playerMarkedText(text, [])).toBe(read);
    expect(playerMarkedText(text, OPEN_LINKS)).toBe(read);
  });

  // Purpose: words that every reader gets plain (a heading, a place's name) hold no id of a broken link either.
  it.each(BROKEN_CASES)('in plain words $says', ({ text, read }) => {
    expect(plainText(text)).toBe(read);
  });

  // Purpose: names, titles, leads and a table's heads stay plain in a rule's JSON.
  it('keeps marks in texts and cells alone', () => {
    const rule = { name: '[[mark:b|Tide]]', blocks: [{ lead: '[[mark:b|Cold]]', text: '[[mark:i|wet]]' }, { table: { title: '[[mark:b|T]]', columns: ['[[mark:b|d6]]'], rows: [['[[mark:b|1]]', 2]] } }] };
    expect(markedDeep(rule)).toEqual({ name: 'Tide', blocks: [{ lead: 'Cold', text: '[[mark:i|wet]]' }, { table: { title: 'T', columns: ['d6'], rows: [['[[mark:b|1]]', 2]] } }] });
  });
});

describe('the mask over a true name in a text with marks, on the stand-in', () => {
  // Purpose: a mark round, inside or across a hidden name never uncovers it.
  it.each(MASK_CASES)('$says', ({ text, name, read }) => {
    expect(masked(text, patternOf(name), MASK_FACE)).toBe(read);
  });
});
