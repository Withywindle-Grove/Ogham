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
//   7. The custom item's Value (#1884) is a whole number of one coin: the one whose worth is 1, else the setting's first.
//      A copied price is counted in that coin, and left out where it is no whole number of it, never rounded.
//   8. Where the load goes by the armour worn, a made thing keeps its weight in coins: that load weighs treasure.
import { describe, expect, it } from 'vitest';
import type { Denomination } from './coinWords.ts';
import { blankMake, categoryFor, checkMake, copyFrom, madeEdits, makeAsks, valueCoinName, valueCoinOf, valuesOfLine, type MadeModifier, type MakeValues } from './makeItem.ts';
import { NO_OWN_EFFECTS } from './thingConditions.ts';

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
const rules = { mode: 'coin' as const, denominations: coins, ascending: true, categories, named: ['Floats', 'Range'] };
const form = (over: Partial<MakeValues>): MakeValues => ({ ...blankMake('Bone whistle'), ...over });

describe('the Value in one coin (#1884)', () => {
  const crown: Denomination = { key: 'crown', label: 'crowns' };
  const heron: Denomination = { key: 'heron', label: 'hn', unitName: 'heron', pluralName: 'herons' };
  const worth = (crowns: number, herons: number) => [{ key: 'crown', valueInBase: crowns }, { key: 'heron', valueInBase: herons }];
  const inHerons = { ...rules, denominations: [crown, heron], valueCoin: valueCoinOf([crown, heron], worth(20, 1)) };

  it('is counted in the coin whose worth is 1, not the first; in the first when none is; in none when the setting names no coin', () => {
    expect(valueCoinOf([crown, heron], worth(20, 1))?.coin).toBe(heron);
    expect(valueCoinOf([crown, heron], worth(20, 5))?.coin).toBe(crown);
    expect(valueCoinOf([], [])).toBeNull();
    expect(valueCoinName(inHerons.valueCoin!)).toBe('herons');
    expect(valueCoinName({ coin: crown, worth: new Map() })).toBe('crowns');
  });

  it('is kept as that many of the coin; nothing or 0 is no value; anything else is refused and names the coin', () => {
    expect(checkMake(form({ value: ' 12 ' }), inHerons)).toMatchObject({ ok: true, item: { details: { madeValue: { heron: 12 } } } });
    for (const none of ['', '0']) {
      const made = checkMake(form({ value: none }), inHerons);
      expect(made.ok && made.item.details).toEqual({});
    }
    for (const wrong of ['1.5', '-2', '2 herons']) expect(checkMake(form({ value: wrong }), inHerons)).toEqual({ ok: false, problem: 'Value must be a whole number of herons.' });
  });

  it('counts a copied price in that coin; one that is no whole number of it, or names an unknown coin, is left out', () => {
    const priced = (value: unknown) => ({ name: 'Mill bell', data: { category: 'treasure', value } });
    expect(copyFrom(priced({ crown: 1, heron: 3 }), inHerons).value).toBe('23');
    expect(copyFrom(priced({ shell: 4 }), inHerons).value).toBe('');
    expect(copyFrom(priced(undefined), inHerons).value).toBe('');
    const inCrowns = { ...inHerons, valueCoin: valueCoinOf([crown, heron], worth(20, 5)) };
    expect(copyFrom(priced({ heron: 8 }), inCrowns).value).toBe('2');
    expect(copyFrom(priced({ heron: 3 }), inCrowns).value).toBe('');
  });
});

describe('the load by armour worn', () => {
  it('keeps the weight in coins, made or edited by the GM', () => {
    const byArmour = { ...rules, mode: 'armour' as const };
    const made = checkMake(form({ type: 'treasure', weight: '60' }), byArmour);
    if (!made.ok) throw new Error('not made');
    expect(made.item).toMatchObject({ weightCoin: 60, slots: null });
    expect(madeEdits({ weightCoin: 5, slots: 2, details: {} }, made, byArmour)).toMatchObject({ weightCoin: 60, slots: 2 });
  });
});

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

describe('modifiers and qualities (#2229)', () => {
  const own = (over: Partial<Extract<MadeModifier, { kind: 'custom' }>> = {}): MadeModifier => ({ kind: 'custom', name: ' Keen ', words: ' Sings. ', effects: { ...NO_OWN_EFFECTS, attack: 1 }, ...over });
  const detailsOf = (over: Partial<MakeValues>) => {
    const made = checkMake(form(over), rules);
    if (!made.ok) throw new Error(made.problem);
    return made.item.details;
  };
  const problemOf = (over: Partial<MakeValues>) => {
    const made = checkMake(form(over), rules);
    return made.ok ? null : made.problem;
  };

  // Purpose: the setting's modifier goes by its id and name, a person's own by its name, words and what it changes.
  it('writes the modifiers for the new line', () => {
    expect(detailsOf({ modifiers: [{ kind: 'pack', id: 'bent', name: 'Bent' }, own(), own({ name: 'Plain', words: '', effects: NO_OWN_EFFECTS })] })).toEqual({
      modifiers: [{ id: 'bent', name: 'Bent' }, { custom: true, name: 'Keen', words: 'Sings.', effects: { attack: 1 } }, { custom: true, name: 'Plain', words: '' }],
    });
  });

  // Purpose: a named quality goes in its type's block, where the rolls read melee and missile; one with a person's own
  // words goes beside it with them; Two-handed takes both hands; a blank form writes none of it.
  it('writes the qualities where they are read', () => {
    const qualities = [{ name: 'Melee', words: '' }, { name: 'two-handed', words: '' }, { name: 'Eel bane', words: 'Eels flee.' }];
    const ownQualities = [{ name: 'Eel bane', words: 'Eels flee.' }];
    expect(detailsOf({ type: 'weapon', damage: '1d6', qualities })).toEqual({ weapon: { damage: '1d6', qualities: ['Melee', 'two-handed'] }, ownQualities, hands: 2 });
    expect(detailsOf({ type: 'armour', armourClass: '13', qualities: [qualities[2]!, { name: 'Floats', words: '' }] })).toEqual({ slot: 'armour', armour: { aac: 13, qualities: ['Floats'] }, ownQualities });
    expect(detailsOf({ qualities: [{ name: 'Floats', words: '' }] })).toEqual({ qualities: ['Floats'] });
    expect(detailsOf({})).toEqual({});
  });

  // Purpose (hard rule 5): a name that is neither the setting's nor one the rolls read is a person's own also without words, so an
  // unidentified thing's face does not show it. Ranges in brackets may follow a listed name; words may not, nor a bonus, which
  // would tell the player that the thing is magic. The GM's Edit moves one that an older form left with the setting's.
  it('keeps a typed name with a person’s own qualities', () => {
    const typed = ['Range of the Tide', 'Melee bane', 'Tide bane', 'Melee +3', 'Melee −1', 'RANGE 5', 'Missile (+2)', 'Missile (30/60/90) +1', 'Melee (magic)'];
    const qualities = ['missile (30/60/90)', 'RANGE (5’–10’)', ...typed].map((name) => ({ name, words: '' }));
    const own = typed.map((name) => ({ name, words: '' }));
    for (const type of ['weapon', 'armour', 'gear'] as const) {
      const details = detailsOf({ type, qualities });
      const listed = ['missile (30/60/90)', 'RANGE (5’–10’)'];
      expect(details, type).toMatchObject({ ownQualities: own, ...(type === 'gear' ? { qualities: listed } : { [type]: { qualities: listed } }) });
    }
    const old = { name: 'Eel hook', category: 'weapon', weightCoin: 1, slots: null, qty: 1, details: { weapon: { damage: '1d6', qualities: ['Melee', 'Tide bane'] } } };
    const saved = checkMake(valuesOfLine(old, rules), rules);
    expect(saved).toMatchObject({ ok: true, item: { details: { weapon: { qualities: ['Melee'] }, ownQualities: [{ name: 'Tide bane', words: '' }] } } });
  });

  // Purpose: what the database would refuse is said on the form first, in words, at each limit and one past it.
  it('says what is wrong with one', () => {
    expect(problemOf({ modifiers: [own({ name: ' ' })] })).toBe('Give the modifier a name.');
    expect(problemOf({ qualities: [{ name: 'n'.repeat(61), words: '' }] })).toBe('A quality’s name is 60 characters at most.');
    expect(problemOf({ qualities: [{ name: 'n'.repeat(60), words: 'w'.repeat(501) }] })).toBe('A quality’s words are 500 characters at most.');
    expect(problemOf({ modifiers: [own({ effects: { ...NO_OWN_EFFECTS, attack: 1.5 } })] })).toBe('Attack must be a whole number, −99 to 99.');
    expect(problemOf({ modifiers: [own({ effects: { ...NO_OWN_EFFECTS, value: 0 } })] })).toBe('Value must be a whole number, 1 to 100.');
    expect(problemOf({ modifiers: [own({ effects: { attack: -99, damage: 99, ac: 99, weight: -9999, value: 100 } })] })).toBeNull();
    expect(problemOf({ modifiers: Array.from({ length: 21 }, (_, i) => own({ name: `Notch ${i}` })) })).toBe('A thing has 20 modifiers at most.');
    expect(problemOf({ qualities: Array.from({ length: 21 }, (_, i) => ({ name: `Notch ${i}`, words: '' })) })).toBe('A thing has 20 qualities at most.');
  });

  // Purpose: "Copy a list item" fills in the qualities and the modifiers, and what is made of it says the same.
  it('fills the form from an item of the lists', () => {
    const data = { category: 'weapons', weightCoin: 10, hands: 2, weapon: { damage: '1d6', qualities: ['Melee'] }, ownQualities: [{ name: 'Eel bane', words: 'Eels flee.' }], modifiers: [{ id: 'bent', name: 'Bent' }, { custom: true, name: 'Keen', words: '', effects: { ac: 1 } }] };
    const copied = copyFrom({ name: 'Eel hook', data }, rules);
    expect(copied.qualities).toEqual([{ name: 'Melee', words: '' }, { name: 'Two-handed', words: '' }, { name: 'Eel bane', words: 'Eels flee.' }]);
    expect(copied.modifiers).toEqual([{ kind: 'pack', id: 'bent', name: 'Bent' }, { kind: 'custom', name: 'Keen', words: '', effects: { ...NO_OWN_EFFECTS, ac: 1 } }]);
    expect(checkMake(copied, rules)).toMatchObject({ ok: true, item: { details: { modifiers: data.modifiers, ownQualities: data.ownQualities, hands: 2 } } });
  });

  // Purpose: the GM's Edit takes a quality off when the form no longer has it, and keeps what the form does not ask.
  it('the GM’s Edit replaces the qualities', () => {
    const made = checkMake(form({ type: 'weapon', damage: '1d6' }), rules);
    if (!made.ok) throw new Error('not made');
    const details = { weapon: { damage: '1d6', qualities: ['Melee'] }, ownQualities: [{ name: 'Eel bane', words: '' }], hands: 2, looks: 'Wet.' };
    expect(madeEdits({ weightCoin: 1, slots: null, details }, made, rules).details).toEqual({ looks: 'Wet.', weapon: { damage: '1d6' } });
  });
});
