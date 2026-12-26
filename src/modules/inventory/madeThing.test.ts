// The GM's made-thing sheet, its readers (spec pack-tab-make-give-reveal, The screens: the GM's made-thing sheet; seam
// A; ticket MG-3 #1033; page 85, 85-D2, and page 92, 92-2). Invented things only (hard rule 2). Purposes:
//   1. A made thing's facts line says its type, its weight in the campaign's mode ("1 coin", "2 slots", "small", none
//      without encumbrance) and its value in the setting's coins, each left out when it has none.
//   2. "Made by Wenna Rook, today." on the day it was made, the date on another day, no day when none is known.
//   3. Edit's changes as Approve's edits: the form's name, type, weight, how many, value and words; the line's other
//      data kept; a type's old block gone when the type changes; the weight of the mode not in play left as it was.
import { describe, expect, it } from 'vitest';
import type { Denomination } from './coinWords.ts';
import { checkMake, madeByWords, madeEdits, madeFacts, valuesOfLine, type MakeRules } from './makeItem.ts';

const coins: Denomination[] = [
  { key: 'gp', label: 'gold' },
  { key: 'sp', label: 'silver' },
];
const categories = new Map([
  ['gear', { name: 'Gear', order: 1 }],
  ['weapons', { name: 'Weapons', order: 2 }],
]);
const rules: MakeRules = { mode: 'coin', denominations: coins, ascending: true, categories, named: [] };
const whistle = { name: 'Bone whistle', category: 'gear', weightCoin: 1, slots: null, qty: 1, details: { description: 'Carved from a heron’s wing bone.', madeValue: { sp: 2 } } };

describe('madeFacts', () => {
  it('says the type, the weight in coins and the value', () => {
    expect(madeFacts(whistle, rules)).toEqual({ type: 'Gear', weight: '1 coin', value: '2 silver' });
    expect(madeFacts({ ...whistle, weightCoin: 999 }, rules).weight).toBe('999 coins');
  });

  it('says slots in the slot mode, small with no weight, and nothing without encumbrance', () => {
    expect(madeFacts({ ...whistle, slots: 2 }, { ...rules, mode: 'slot' }).weight).toBe('2 slots');
    expect(madeFacts({ ...whistle, slots: 1 }, { ...rules, mode: 'slot' }).weight).toBe('1 slot');
    expect(madeFacts({ ...whistle, weightCoin: null }, rules).weight).toBe('small');
    expect(madeFacts(whistle, { ...rules, mode: 'none' }).weight).toBe('');
  });

  it('leaves the value out when the thing has none, and reads a weapon as a weapon', () => {
    const club = { ...whistle, name: 'Eel club', category: 'weapons', details: { weapon: { damage: '1d4' } } };
    expect(madeFacts(club, rules)).toEqual({ type: 'Weapon', weight: '1 coin', value: '' });
  });
});

describe('madeByWords', () => {
  const now = new Date(2026, 11, 19, 18, 0);
  it('says today on the day it was made', () => {
    expect(madeByWords('Wenna Rook', new Date(2026, 11, 19, 9, 30).toISOString(), now)).toBe('Made by Wenna Rook, today.');
  });

  it('says the date on another day', () => {
    expect(madeByWords('Wenna Rook', new Date(2026, 11, 12, 9, 30).toISOString(), now)).toMatch(/^Made by Wenna Rook, (12 Dec|Dec 12)\.$/);
  });

  it('says no day when none is known', () => {
    expect(madeByWords('Wenna Rook', null, now)).toBe('Made by Wenna Rook.');
  });
});

describe('madeEdits', () => {
  it('gives the form as edits, keeping the line’s other data', () => {
    const line = { ...whistle, details: { ...whistle.details, gmNote: 'kept' } };
    const values = { ...valuesOfLine(line, rules), name: 'Bone whistle of the fen', weight: '2', qty: '3', value: '5 silver', words: 'Shrill.' };
    const made = checkMake(values, rules);
    if (!made.ok) throw new Error(made.problem);
    expect(madeEdits(line, made, rules)).toEqual({
      name: 'Bone whistle of the fen',
      weightCoin: 2,
      slots: null,
      category: 'gear',
      qty: 3,
      details: { gmNote: 'kept', description: 'Shrill.', madeValue: { sp: 5 } },
    });
  });

  it('drops the old type’s block when the type changes', () => {
    const club = { ...whistle, category: 'weapons', details: { weapon: { damage: '1d4' } } };
    const made = checkMake({ ...valuesOfLine(club, rules), type: 'gear' }, rules);
    if (!made.ok) throw new Error(made.problem);
    expect(madeEdits(club, made, rules).details).toEqual({});
  });

  it('leaves the weight of the mode not in play as it was', () => {
    const line = { ...whistle, weightCoin: 7, slots: 2 };
    const bySlots = checkMake({ ...valuesOfLine(line, { ...rules, mode: 'slot' }), weight: '3' }, { ...rules, mode: 'slot' });
    if (!bySlots.ok) throw new Error(bySlots.problem);
    expect(madeEdits(line, bySlots, { ...rules, mode: 'slot' })).toMatchObject({ weightCoin: 7, slots: 3 });
    const none = checkMake(valuesOfLine(line, { ...rules, mode: 'none' }), { ...rules, mode: 'none' });
    if (!none.ok) throw new Error(none.problem);
    expect(madeEdits(line, none, { ...rules, mode: 'none' })).toMatchObject({ weightCoin: 7, slots: 2 });
  });
});
