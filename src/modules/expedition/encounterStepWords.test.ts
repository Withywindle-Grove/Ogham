// A run step's words as its sheet lays them out (scene-build SB7; 97-G14 to 97-G17; #1678). Invented words only.
import { describe, expect, it } from 'vitest';
import { stepWordsOf } from './encounterStepWords.ts';

describe('A step’s words', () => {
  // Purpose: the first paragraph that names a die is the roll, wherever it stands; every other word is kept, in order.
  it('takes the first paragraph with a die as the roll and keeps the rest', () => {
    const words = stepWordsOf({ blocks: [{ kind: 'p', text: 'Lanterns give you away.' }, { kind: 'p', text: 'Each side rolls 2d6.' }, { kind: 'p', text: 'Ties roll 1d4 more.' }] });
    expect(words.roll).toBe('Each side rolls 2d6.');
    expect(words.rest.map((b) => 'text' in b && b.text)).toEqual(['Lanterns give you away.', 'Ties roll 1d4 more.']);
    expect(words.named).toBeNull();
  });

  // Purpose: a roll with a name of its own keeps it before its words, so no word of the pack is lost.
  it('keeps the name of a named roll', () => {
    expect(stepWordsOf({ blocks: [{ kind: 'lead', lead: 'Reaction roll', text: 'Roll 2d8.' }] })).toEqual({ roll: 'Reaction roll. Roll 2d8.', rest: [], named: null });
  });

  // Purpose (#2366): the roll is a line of plain words, so a mark of the book's shows no signs in it; the rest keeps its marks.
  it('gives the roll as plain words and keeps the marks of the rest', () => {
    const words = stepWordsOf({ blocks: [{ kind: 'p', text: 'Each side rolls [[mark:b|2d6]].' }, { kind: 'lead', lead: 'A tie.', text: '[[mark:i|Both]] act.' }] });
    expect(words.roll).toBe('Each side rolls 2d6.');
    expect(words.named).toEqual([{ name: 'A tie.', text: '[[mark:i|Both]] act.' }]);
  });

  // Purpose: named pieces only where every other piece has a name; one without keeps them all as plain words.
  it('gives named pieces only when each has a name', () => {
    const named = [{ kind: 'lead' as const, lead: 'A tie.', text: 'Both act.' }, { kind: 'lead' as const, lead: 'Each round.', text: 'Roll again.' }];
    expect(stepWordsOf({ blocks: [{ kind: 'p', text: 'Roll 1d6.' }, ...named] }).named).toEqual([{ name: 'A tie.', text: 'Both act.' }, { name: 'Each round.', text: 'Roll again.' }]);
    expect(stepWordsOf({ blocks: [...named, { kind: 'p', text: 'Mind the mud.' }] }).named).toBeNull();
  });

  // Purpose: words with no die have no roll, and a word that only looks like one ("add 6", "bad6") is not a roll.
  it('has no roll where no die is named', () => {
    expect(stepWordsOf('Add 6 to the count of bad6.').roll).toBeNull();
    expect(stepWordsOf(null)).toEqual({ roll: null, rest: [], named: null });
  });
});
