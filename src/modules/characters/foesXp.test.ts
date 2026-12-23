// Foes' XP at an encounter card's close (LU13, #1090; lu-33 to lu-36; page 86): the pure reader. Every name is invented
// (hard rule 2).
import { describe, expect, it } from 'vitest';
import { countOf, diceAverage, foesXpAsks, foesXpNote, foesXpRows, foesXpTotal, foesXpWhat, type FoeOnCard } from './foesXp.ts';

const lurker: FoeOnCard = { id: 'bog-lurker', name: 'Bog lurker', count: '2', data: { xp: 35 } };
const hag: FoeOnCard = { id: 'mother-sedge', name: 'Mother Sedge', count: null, data: { fields: {} } };
const finch: FoeOnCard = { id: 'finch', name: 'Bartholomew Reedwater-Finch of the Lower Fens', count: 999, data: { fields: { XP: '1,250' } } };

describe("the count's average (dice entry A, lu-34)", () => {
  // Purpose: a dice count opens at its average, rounded down, so the GM starts from a number the dice can make.
  it('reads a dice count at its average, rounded down', () => {
    expect(diceAverage('1d4')).toBe(2);
    expect(diceAverage('d6')).toBe(3);
    expect(diceAverage('2d6+1')).toBe(8);
    expect(diceAverage('1d4-3')).toBe(0);
    expect(diceAverage('a few')).toBeNull();
  });

  // Purpose: a multiplied count's average is the dice's, times the multiplier, rounded down last ("1d4 × 10" is 25, not
  // 20), however the book writes the sign and its spaces.
  it('multiplies the average, and rounds down last', () => {
    for (const said of ['1d4 × 10', '1d4×10', '1d4 x 10', '1d4 * 10']) expect(diceAverage(said)).toBe(25);
    expect(diceAverage('2d6 + 1 × 10')).toBe(80);
    expect(diceAverage('1d4 − 1')).toBe(1);
    expect(countOf('1d4 × 10')).toEqual({ count: 25, dice: '1d4 × 10' });
  });

  // Purpose: a fixed count fills How many as written; nothing is one; a dice count keeps its dice for the quiet line.
  it('reads a fixed count, a blank, a number and dice', () => {
    expect(countOf('2')).toEqual({ count: 2, dice: null });
    expect(countOf(null)).toEqual({ count: 1, dice: null });
    expect(countOf(' ')).toEqual({ count: 1, dice: null });
    expect(countOf(999)).toEqual({ count: 999, dice: null });
    expect(countOf('1d4')).toEqual({ count: 2, dice: '1d4' });
    expect(countOf('a crowd')).toEqual({ count: 1, dice: null });
  });
});

describe("the Foes' XP rows (86-A2, A4)", () => {
  // Purpose: each kind of foe is one row with its XP each, read as the pack writes it; one with no XP keeps its row at null.
  it('makes one row a kind, with XP each or none', () => {
    expect(foesXpRows([lurker, finch, hag])).toEqual([
      { id: 'bog-lurker', name: 'Bog lurker', each: 35, count: 2, dice: null },
      { id: 'finch', name: 'Bartholomew Reedwater-Finch of the Lower Fens', each: 1250, count: 999, dice: null },
      { id: 'mother-sedge', name: 'Mother Sedge', each: null, count: 1, dice: null },
    ]);
  });

  // Purpose: a kind the card names twice is one row whose count is both counts.
  it('adds the counts of a kind named twice', () => {
    expect(foesXpRows([lurker, { ...lurker, count: '1d4' }])).toEqual([{ id: 'bog-lurker', name: 'Bog lurker', each: 35, count: 4, dice: null }]);
  });

  // Purpose: Done asks only once an answer stands and a foe has XP in the pack (lu-34, lu-36); otherwise it closes as built.
  it('asks only with an answer and a foe with XP', () => {
    expect(foesXpAsks(true, foesXpRows([lurker]))).toBe(true);
    expect(foesXpAsks(false, foesXpRows([lurker]))).toBe(false);
    expect(foesXpAsks(true, foesXpRows([hag]))).toBe(false);
    expect(foesXpAsks(true, [])).toBe(false);
  });

  // Purpose: the sum is each foe's XP times how many, a foe with no XP counting 0, a count below 0 counting 0.
  it('sums the XP at the counts set', () => {
    const rows = foesXpRows([lurker, finch, hag]);
    expect(foesXpTotal(rows, [2, 999, 1])).toBe(1248820);
    expect(foesXpTotal(rows, [0, -1, 5])).toBe(0);
  });

  // Purpose: the party XP line names the foes that gave XP and how many ("Bog lurker ×2"), kinds joined by commas (lu-35).
  it('words the line by the foes and counts', () => {
    const rows = foesXpRows([lurker, { id: 'reed-wight', name: 'Reed wight', count: '1', data: { xp: 10 } }, hag]);
    expect(foesXpWhat(rows, [2, 1, 3])).toBe('Bog lurker ×2, Reed wight');
    expect(foesXpWhat(rows, [0, 1, 3])).toBe('Reed wight');
  });

  // Purpose: the words never pass the 200 characters a party XP line keeps.
  it('cuts long words at the line limit', () => {
    const many = Array.from({ length: 9 }, (_, i): FoeOnCard => ({ id: `k${i}`, name: `Bartholomew Reedwater-Finch the ${i}th`, count: 2, data: { xp: 1 } }));
    const words = foesXpWhat(foesXpRows(many), many.map(() => 2));
    expect(words.length).toBeLessThanOrEqual(200);
    expect(words.endsWith('…')).toBe(true);
  });
});

describe("the pack's words on which endings pay (lu-34)", () => {
  // Purpose: the pop-up quotes the foes source's note from the pack, and none when the pack says nothing.
  it("reads the foes source's note", () => {
    expect(foesXpNote([{ xp: { sources: [{ id: 'foes', note: 'Foes slain or outwitted are worth their experience.' }] } }])).toBe('Foes slain or outwitted are worth their experience.');
    expect(foesXpNote([])).toBeNull();
  });
});
