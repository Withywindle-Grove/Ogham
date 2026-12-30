// What a stat line's words are (#2486): the labels its stat block names, the name that begins it, and nothing guessed.
// The lines are shaped as books print them; every name is invented.
import { describe, expect, it } from 'vitest';
import { statLineWords, statNamesOf } from './statLineWords.ts';

const HAG = statNamesOf({ name: 'Reed hag', data: { fields: { AC: '5', HD: '4+1', Att: '2 × claw', MV: '90′', Save: 'D10', ML: '9', AL: 'Fen-bound', XP: '275' } } });
const LINE = 'AC 5 [14], HD 4+1 (19 hp), Att 2 × claw (1d6 + 1d4 cold) or 1 × wail (2d6, save versus spells for half), MV 90′ (30′), Save D10 W11 P12, ML 9, AL Fen-bound, XP 275, hit only by silver';

const labels = (line: string, names = HAG) => statLineWords(line, names).flat().filter((w) => w.kind === 'label').map((w) => w.text);
const words = (line: string, names: typeof HAG | null) => statLineWords(line, names).flat().map((w) => w.text).join('');

describe('statLineWords', () => {
  // Purpose: the book's words, their order and their spaces come back exactly, with and without a stat block.
  it('joins back into the line, letter by letter', () => {
    for (const line of [LINE, `Reed hag (2): ${LINE}.`, 'AC 5 , HD 1 (4 hp;  AC 7', '(', '']) {
      expect(words(line, HAG)).toBe(line);
      expect(words(line, null)).toBe(line);
    }
  });

  // Purpose: each field's name in the line is a label once; the words in a bracket never are ("save versus spells").
  it("finds the block's own labels, and none in a bracket", () => {
    expect(labels(LINE)).toEqual(['AC', 'HD', 'Att', 'MV', 'Save', 'ML', 'AL', 'XP']);
    expect(labels('Att 2 × claw (2d6, save versus spells), ML 9')).toEqual(['Att', 'ML']);
  });

  // Purpose: a book that prints a label in another case, or forgets the comma before one, is still read; its own case
  // stays. In the middle of a figure's words another case is no label.
  it('reads a label in another case at a figure’s start only, and one with no comma before it', () => {
    expect(labels('AC 5, att 2 × claw (1d6) MV 90′ (30′) Save D10, ml 9')).toEqual(['AC', 'att', 'MV', 'Save', 'ml']);
    expect(labels('AC 5, those who save lose nothing')).toEqual(['AC']);
  });

  // Purpose: the figure before the label ("10 XP") is read, a label inside a longer word is not, the longest label wins.
  it('takes whole words, and the longest label', () => {
    expect(labels('10 XP, ALE 3, XPs 4')).toEqual(['XP']);
    expect(labels('Save bonus 2, Save D10', { name: '', labels: ['Save', 'Save bonus'] })).toEqual(['Save bonus', 'Save']);
  });

  // Purpose: with no stat block in the packs, or a block with no fields, nothing is guessed: every word is plain.
  it('guesses nothing', () => {
    expect(labels(LINE, statNamesOf({ name: 'Reed hag', data: {} }))).toEqual([]);
    expect(statLineWords(LINE, null).flat().every((w) => w.kind === 'words')).toBe(true);
  });

  // Purpose: only the block's own name before a colon is the name, with its count.
  it('reads the name that begins the line', () => {
    expect(statLineWords('Reed hag (2): AC 5', HAG)).toEqual([[{ kind: 'name', text: 'Reed hag (2): ' }], [{ kind: 'label', text: 'AC' }, { kind: 'words', text: ' 5' }]]);
    expect(statLineWords('Bog lurker: AC 5', HAG).flat().some((w) => w.kind === 'name')).toBe(false);
    expect(statLineWords('Reed hag AC 5', HAG).flat().some((w) => w.kind === 'name')).toBe(false);
  });

  // Purpose: the line breaks after a figure's comma, never at a comma in a bracket.
  it('parts the figures at the commas outside brackets', () => {
    expect(statLineWords('AC 5, Att 1 × wail (2d6, save for half), ML 9', HAG).map((f) => f.map((w) => w.text).join(''))).toEqual(['AC 5, ', 'Att 1 × wail (2d6, save for half), ', 'ML 9']);
  });
});
