// The make form's readers (spec pack-tab-make-give-reveal, The readers: the make form's fields, Copy from; seam A; ticket
// MG-2 #1032). Invented things only (hard rule 2). Purposes:
//   1. Each type asks its own few fields: a weapon its damage, armour its armour class, a container how much it holds;
//      gear, treasure and other ask none.
//   2. A type takes the setting's own category where one fits, else its plain word; Other has none.
//   3. The form's check: a name; whole numbers for weight, how many, armour class and how much it holds (hard rule 8);
//      a value the setting's coins can read.
//   4. A checked form becomes a one-off: no library entry; the weight in the campaign's mode or none for small; the
//      type's block; the words; the value kept apart from `value`, so no total counts it (B2).
//   5. Copy from fills the form from an item of the lists: its name, type, weight, value, words and the type's figure.
//   6. A line's values fill the form again (MG-3's Edit), and give back what the form made.
import { describe, expect, it } from 'vitest';
import type { Denomination } from './coinWords.ts';
import { blankMake, categoryFor, checkMake, copyFrom, makeAsks, valuesOfLine, type MakeValues } from './makeItem.ts';

const coins: Denomination[] = [
  { key: 'gp', label: 'gold' },
  { key: 'sp', label: 'silver' },
];
const categories = new Map([
  ['gear', { name: 'Gear', order: 1 }],
  ['weapons', { name: 'Weapons', order: 2 }],
  ['armour', { name: 'Armour', order: 3 }],
  ['treasure', { name: 'Treasure', order: 4 }],
]);
const rules = { mode: 'coin' as const, denominations: coins, ascending: true, categories };
const form = (over: Partial<MakeValues>): MakeValues => ({ ...blankMake('Bone whistle'), ...over });

describe('makeAsks', () => {
  it('asks each type its own few fields', () => {
    expect(makeAsks('weapon')).toEqual(['damage']);
    expect(makeAsks('armour')).toEqual(['armourClass']);
    expect(makeAsks('container')).toEqual(['holds']);
    expect(makeAsks('gear')).toEqual([]);
    expect(makeAsks('treasure')).toEqual([]);
    expect(makeAsks('other')).toEqual([]);
  });
});

describe('categoryFor', () => {
  it("takes the setting's own category where one fits, else the plain word; Other has none", () => {
    expect(categoryFor('weapon', categories)).toBe('weapons');
    expect(categoryFor('armour', categories)).toBe('armour');
    expect(categoryFor('container', categories)).toBe('gear');
    expect(categoryFor('treasure', new Map())).toBe('treasure');
    expect(categoryFor('gear', new Map())).toBe('gear');
    expect(categoryFor('other', categories)).toBe('');
  });
});

describe('checkMake', () => {
  it('needs a name', () => {
    expect(checkMake(form({ name: '   ' }), rules)).toEqual({ ok: false, problem: 'Give the item a name.' });
  });

  it('needs whole numbers (hard rule 8)', () => {
    expect(checkMake(form({ weight: '1.5' }), rules)).toMatchObject({ ok: false, problem: 'Weight must be a whole number of coins.' });
    expect(checkMake(form({ qty: '0' }), rules)).toMatchObject({ ok: false, problem: 'How many must be a whole number, 1 to 999.' });
    expect(checkMake(form({ qty: '1000' }), rules)).toMatchObject({ ok: false });
    expect(checkMake(form({ type: 'armour', armourClass: 'x' }), rules)).toMatchObject({ ok: false, problem: 'Armour class must be a whole number.' });
    expect(checkMake(form({ type: 'container', holds: '-3' }), rules)).toMatchObject({ ok: false, problem: 'How much it holds must be a whole number.' });
  });

  it("refuses a value the setting's coins cannot read, and names one of them", () => {
    expect(checkMake(form({ value: 'a lot' }), rules)).toEqual({ ok: false, problem: 'Write the value in coins, for example 2 gold.' });
  });

  it('makes a one-off: no entry, the weight, the words, and the value kept apart so nothing counts it (B2)', () => {
    const made = checkMake(form({ weight: '1', qty: '6', value: '2 silver', words: 'Carved from a heron’s wing bone.' }), rules);
    expect(made).toEqual({
      ok: true,
      qty: 6,
      item: {
        libraryEntryId: null,
        name: 'Bone whistle',
        category: 'gear',
        weightCoin: 1,
        slots: null,
        stack: 1,
        details: { description: 'Carved from a heron’s wing bone.', madeValue: { sp: 2 } },
      },
    });
    if (made.ok) expect(made.item.details).not.toHaveProperty('value');
  });

  it('a small thing has no weight; slots in the slot mode; none without encumbrance', () => {
    expect(checkMake(form({ small: true, weight: '9' }), rules)).toMatchObject({ ok: true, item: { weightCoin: null, slots: null } });
    expect(checkMake(form({ weight: '2' }), { ...rules, mode: 'slot' })).toMatchObject({ ok: true, item: { weightCoin: null, slots: 2 } });
    expect(checkMake(form({ weight: '2' }), { ...rules, mode: 'none' })).toMatchObject({ ok: true, item: { weightCoin: null, slots: null } });
    expect(checkMake(form({ weight: '' }), rules)).toMatchObject({ ok: false, problem: 'Weight must be a whole number of coins.' });
  });

  it("writes the type's block: damage, armour class in the setting's direction, how much it holds, treasure", () => {
    expect(checkMake(form({ type: 'weapon', damage: ' 1d6 ' }), rules)).toMatchObject({ ok: true, item: { category: 'weapons', details: { weapon: { damage: '1d6' } } } });
    expect(checkMake(form({ type: 'armour', armourClass: '13' }), rules)).toMatchObject({ ok: true, item: { details: { armour: { aac: 13 } } } });
    expect(checkMake(form({ type: 'armour', armourClass: '6' }), { ...rules, ascending: false })).toMatchObject({ ok: true, item: { details: { armour: { ac: 6 } } } });
    expect(checkMake(form({ type: 'container', holds: '50' }), rules)).toMatchObject({ ok: true, item: { details: { container: { capacityCoin: 50 } } } });
    expect(checkMake(form({ type: 'container', holds: '2' }), { ...rules, mode: 'slot' })).toMatchObject({ ok: true, item: { details: { container: { capacitySlots: 2 } } } });
    expect(checkMake(form({ type: 'treasure' }), rules)).toMatchObject({ ok: true, item: { category: 'treasure', details: { treasure: true } } });
  });

  it('a field the type does not ask is left out, though the form still holds it', () => {
    const made = checkMake(form({ type: 'gear', damage: '1d6', armourClass: 'x' }), rules);
    expect(made).toMatchObject({ ok: true });
    if (made.ok) expect(made.item.details).toEqual({});
  });
});

describe('copyFrom', () => {
  it('fills the form from an item of the lists, for the player to change', () => {
    const helmet = { name: 'Dented helmet', data: { category: 'armour', weightCoin: 40, value: { gp: 3 }, description: 'Rings when struck.', armour: { aac: 11, ac: 8 } } };
    expect(copyFrom(helmet, rules)).toEqual({ ...blankMake('Dented helmet'), type: 'armour', weight: '40', value: '3 gold', words: 'Rings when struck.', armourClass: '11' });
    const sack = { name: 'Reed basket', data: { category: 'gear', container: { capacityCoin: 300 } } };
    expect(copyFrom(sack, rules)).toMatchObject({ type: 'container', holds: '300', small: true, weight: '' });
    const knife = { name: 'Eel knife', data: { category: 'weapons', weightCoin: 10, weapon: { damage: '1d4' } } };
    expect(copyFrom(knife, rules)).toMatchObject({ type: 'weapon', damage: '1d4', weight: '10' });
    expect(copyFrom({ name: 'Mill bell', data: { category: 'treasure', weightCoin: 60 } }, rules)).toMatchObject({ type: 'treasure' });
    expect(copyFrom({ name: 'Odd stone', data: { category: 'curio' } }, rules)).toMatchObject({ type: 'other' });
  });
});

describe('valuesOfLine', () => {
  // Purpose (#2203): the form shows a link as its words; saved with the words unchanged, the link is still in the
  // stored text; with other words, the typed ones are saved.
  it('shows a link as its words, and keeps the link when the words are saved unchanged', () => {
    const description = 'Cut from [[item:reed|a reed]] at dusk.';
    const line = { name: 'Bone whistle', category: 'gear', weightCoin: 5, slots: null, qty: 1, details: { description } };
    const form = valuesOfLine(line, rules);
    expect(form.words).toBe('Cut from a reed at dusk.');
    expect(checkMake(form, rules)).toMatchObject({ item: { details: { description } } });
    expect(checkMake({ ...form, words: `${form.words} ` }, rules)).toMatchObject({ item: { details: { description } } });
    expect(checkMake({ ...form, words: 'Cut at dawn.' }, rules)).toMatchObject({ item: { details: { description: 'Cut at dawn.' } } });
  });

  it('fills the form from a made line again, and the form gives back what it made', () => {
    const made = checkMake(form({ type: 'weapon', damage: '1d6', weight: '5', value: '2 silver', words: 'Notched.' }), rules);
    if (!made.ok) throw new Error('not made');
    const back = valuesOfLine({ ...made.item, qty: 3, details: made.item.details ?? {} }, rules);
    expect(back).toEqual({ ...blankMake('Bone whistle'), type: 'weapon', damage: '1d6', weight: '5', qty: '3', value: '2 silver', words: 'Notched.' });
    expect(checkMake(back, rules)).toEqual({ ...made, qty: 3 });
  });
});
