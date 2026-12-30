// What a modifier that a person wrote does to a thing's figures (#2229; docs/specs/pack-tab.md, PKT13), from the custom
// item's form to each figure: attack, damage, weight (the row, the bag, the load, where it goes) and value; armour class
// is in EquipWarning.test.ts. Each check fails if the effect is only stored. Invented names and numbers only.
import { describe, expect, it } from 'vitest';
import { weaponFigures, weaponRolls } from '../modules/characters/play.ts';
import { addPlaces } from '../modules/inventory/addItemTable.ts';
import { carriedLoad, combineEncumbrance, toLoadLine } from '../modules/inventory/encumbrance.ts';
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import { blankMake, checkMake, type MakeRules, type MakeValues } from '../modules/inventory/makeItem.ts';
import { amountText, heldIn, rowWeight, tinyCountsNothing } from '../modules/inventory/packView.ts';
import { arrivingMarks, effectsOnThing, NO_OWN_EFFECTS, type OwnEffects } from '../modules/inventory/thingConditions.ts';
import { itemFields } from '../modules/library/itemFields.ts';
import type { ResolvedEntry } from '../modules/library/stack.ts';
import { copyOf } from './itemCopy.ts';

const formRules: MakeRules = { mode: 'coin', denominations: [], ascending: true, categories: new Map(), named: [] };
const rules = combineEncumbrance([{ coin: { maxLoadCoin: 100, tiers: [{ label: 'Easy', max: 50 }] }, slot: { baseSlots: 10, tiers: [] } }]);

/** A class with an attack bonus of 1, so that the attack is a roll. */
const WARDEN = { progression: [{ level: 1, attackBonus: 1 }] };

let next = 0;
/** The line that the database makes of a form with this one modifier: its modifiers are its conditions. */
function made(effects: Partial<OwnEffects>, over: Partial<MakeValues> = {}, line: Partial<InventoryLine> = {}): InventoryLine {
  const values = { ...blankMake('Eel hook'), weight: '10', ...over, modifiers: [{ kind: 'custom' as const, name: 'Keen', words: '', effects: { ...NO_OWN_EFFECTS, ...effects } }] };
  const checked = checkMake(values, formRules);
  if (!checked.ok) throw new Error(checked.problem);
  const { modifiers, ...details } = checked.item.details!;
  return {
    ...checked.item,
    id: `line-${++next}`,
    actorId: 'wren',
    qty: 1,
    perUnits: 1,
    containerLineId: null,
    equipped: false,
    approval: 'approved',
    version: 1,
    ...line,
    details: { ...details, ...line.details },
    conditions: arrivingMarks({ modifiers }),
  } as unknown as InventoryLine;
}

describe('a person’s own modifier changes the figures of its thing', () => {
  const rolls = (effects: Partial<OwnEffects>) => {
    const line = made(effects, { type: 'weapon', damage: '1d6' });
    const conditions = effectsOnThing(line.conditions, []);
    const item = { name: line.name, ...line.details };
    return {
      parts: weaponRolls(item, {}, WARDEN, 1, [], { conditions }).map((r) => ({ line: r.line, named: r.parts.filter((p) => p.label === 'Keen') })),
      figure: weaponFigures(item, {}, WARDEN, 1, [], { conditions }),
    };
  };

  // Purpose: attack changes the attack roll and nothing else; damage the damage roll and nothing else; each says its name.
  it('attack and damage, each by its name in its own roll', () => {
    expect(rolls({ attack: 2 }).parts).toEqual([{ line: 'Roll 1d20 + 3 to hit', named: [{ label: 'Keen', value: '+2' }] }, { line: 'Roll 1d6 for damage', named: [] }]);
    expect(rolls({ damage: -1 }).parts).toEqual([{ line: 'Roll 1d20 + 1 to hit', named: [] }, { line: 'Roll 1d6 − 1 for damage', named: [{ label: 'Keen', value: '−1' }] }]);
    expect(rolls({ attack: 2, damage: 3 }).figure).toBe('+3, 1d6+3');
  });

  // Purpose: weight changes the row, the load, the room in a bag and what still fits, in coins and in slots, for each of a
  // stack; it stops at 0; a thing with no weight of its own weighs only what makes it heavier.
  it('weight, everywhere it is counted', () => {
    const load = (lines: InventoryLine[], mode: 'coin' | 'slot' = 'coin') => (carriedLoad(lines.map(toLoadLine), rules, mode) as { load: number }).load;
    const heavy = made({ weight: 30 }, {}, { qty: 2, slots: 1 });
    expect([load([heavy]), load([heavy], 'slot'), amountText(heavy, 'coin', rules), rowWeight(heavy, 'coin', rules, [heavy]).weight]).toEqual([80, 62, '80 coins', '80 coins']);
    expect(load([made({ weight: -30 })])).toBe(0);
    const small = { small: true, weight: '' };
    expect([amountText(made({ weight: -3 }, small), 'coin', rules), amountText(made({ weight: 3 }, small), 'coin', rules)]).toEqual(['—', '3 coins']);
    expect([tinyCountsNothing([made({}, small)], 'coin'), tinyCountsNothing([made({ weight: 3 }, small)], 'coin')]).toEqual([true, false]);

    const bag = made({}, { name: 'Sack', type: 'container', holds: '50' });
    const inside = { ...heavy, qty: 1, containerLineId: bag.id };
    expect(heldIn(bag, [bag, inside], 'coin')).toMatchObject({ held: 40 });
    // On its way in, it weighs as it will: 40 beside 40 does not fit in 50.
    const coming = { category: '', slot: '', qty: 1, weightCoin: 10, details: { modifiers: [{ custom: true, name: 'Keen', words: '', effects: { weight: 30 } }] } };
    const full = (item: Parameters<typeof addPlaces>[0]) => addPlaces(item, [bag, inside], 'coin', { rules }).places.find((p) => p.line === bag)?.full;
    expect([full(coming), full({ ...coming, details: {} })]).toEqual([true, false]);
  });

  // Purpose: value multiplies the value its sheet shows, of a made thing and of one from the lists, where a list's own row
  // shows the weight and the value the thing will have.
  it('value, on its sheet and in the lists', () => {
    const rulesSets = [{ currency: [{ key: 'heron', label: 'herons', valueInBase: 1 }] }];
    const figures = (data: Record<string, unknown>, timesValue?: number) => itemFields({ name: 'Eel hook', data }, { rulesSets, ...(timesValue ? { timesValue } : {}) }).figures;
    expect(figures({ madeValue: { heron: 5 } }, 3)).toEqual([{ label: 'Value', value: '15 herons' }]);
    const modifiers = [{ custom: true, name: 'Gilt', words: '', effects: { value: 2, weight: 4 } }, { custom: true, name: 'Rare', words: '', effects: { value: 3 } }];
    expect(figures({ value: { heron: 5 }, weightCoin: 10, modifiers })).toEqual([{ label: 'Cost', value: '30 herons' }, { label: 'Weight', value: '14 coins' }]);
  });

  // Purpose: an item of the lists tells `addItem` that it brings modifiers, so it gets a line of its own; one without says
  // nothing more than before.
  it('the copy of a list item carries its modifiers and nothing else', () => {
    const entry = (data: Record<string, unknown>) => ({ name: 'Eel hook', entryId: 'entry-1', data }) as unknown as ResolvedEntry;
    expect(copyOf(entry({ modifiers: [{ id: 'bent', name: 'Bent' }], notes: 'Cold.' })).details).toEqual({ modifiers: [{ id: 'bent', name: 'Bent' }] });
    expect(copyOf(entry({ notes: 'Cold.' }))).not.toHaveProperty('details');
  });
});
