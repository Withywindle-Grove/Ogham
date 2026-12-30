// The Pack's equip check for magic armour (area 3 re-check, item 3; docs/plans/m5b-review-area-3.md): the line's
// chosen base, or before one is chosen the bases it offers, come from the setting's items. Invented setting.
import { describe, expect, it } from 'vitest';
import type { Value } from '../modules/library/expression.ts';
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import { workOutAc } from '../modules/characters/play.ts';
import { blankMake, checkMake, madeEdits, type MakeValues } from '../modules/inventory/makeItem.ts';
import { arrivingMarks, NO_OWN_EFFECTS, type OwnEffects } from '../modules/inventory/thingConditions.ts';
import { asItem, equipCheckWith, type EquipContext } from './EquipWarning.tsx';
import { wornGearOf } from './wornGear.ts';

const items: Record<string, Value> = {
  'quilted-coat': { id: 'quilted-coat', name: 'Quilted coat', slot: 'armour', armourType: 'quilted' },
  'iron-scale': { id: 'iron-scale', name: 'Iron scale', slot: 'armour', armourType: 'iron-scale' },
};
const context = (types: string[]): EquipContext => ({
  hooks: [],
  character: { name: 'Moss', class: { name: 'Bog mage', armourAllowed: { types, shields: false } } },
  item: (id) => items[id] ?? null,
});
const mistMail = (baseArmourId: string | null) =>
  ({
    id: 'line-1',
    name: 'Mist mail',
    sourceEntryId: 'mist-mail',
    baseArmourId,
    equipped: false,
    details: { slot: 'armour', armourType: 'chosen', armour: { magicBonus: 1, baseArmour: { choose: ['quilted-coat', 'iron-scale'] } } },
  }) as unknown as InventoryLine;

describe('equip checks on magic armour with a base to choose', () => {
  // Purpose: a class allowed no armour is blocked from chosen-type magic armour, whether its base is chosen or not.
  it('blocks a class allowed no armour, base chosen or not', () => {
    expect(equipCheckWith(context([]), mistMail('quilted-coat'), []).blocked).toEqual(["Bog mage can't use Mist mail."]);
    expect(equipCheckWith(context([]), mistMail(null), []).blocked).toEqual(["Bog mage can't use Mist mail."]);
  });

  // Purpose: an item already on, in a slot named like something every object inherits, is still found in the way (#1599).
  it('finds the item on in a slot named "constructor"', () => {
    const on = { ...mistMail(null), id: 'line-2', equipped: true, details: { slot: 'constructor' } } as InventoryLine;
    expect(Object.keys(equipCheckWith(null, mistMail(null), [on]).equipped)).toEqual(['constructor']);
  });

  // Purpose: with a base chosen, the class's armour types are checked against that base.
  it('checks the chosen base against the class', () => {
    expect(equipCheckWith(context(['quilted']), mistMail('quilted-coat'), []).blocked).toEqual([]);
    expect(equipCheckWith(context(['quilted']), mistMail('iron-scale'), []).blocked).toEqual(["Bog mage can't use Mist mail."]);
  });

  // Purpose: without the setting's items (no context lookup), the line is read as before: "chosen" passes.
  it('asItem without a lookup leaves the line as it is', () => {
    expect(asItem(mistMail('iron-scale'))).not.toHaveProperty('chosenBase');
  });
});

describe('made armour on its wearer (#2229)', () => {
  const ac = (details: Record<string, unknown>) => {
    const coat = { id: 'line-1', name: 'Reed coat', version: 1, equipped: true, details } as unknown as InventoryLine;
    return workOutAc({ rulesSets: [{ attack: { style: 'ascending', unarmouredAC: 10 } }], chosenStyle: null, worn: wornGearOf([coat], null), filled: {}, abilityName: (k) => k }).value;
  };
  const formOf = (over: Partial<MakeValues>) => {
    const made = checkMake({ ...blankMake('Reed coat'), type: 'armour', ...over }, { mode: 'coin', denominations: [], ascending: true, categories: new Map(), named: [] });
    if (!made.ok) throw new Error(made.problem);
    return made;
  };

  // Purpose: armour made on the form, with no modifier, gives its armour class to its wearer; made with no figure, it
  // changes nothing.
  it('gives the armour class typed on the form', () => {
    expect(ac(formOf({ armourClass: '13' }).item.details!)).toBe(13);
    expect(ac(formOf({}).item.details!)).toBe(10);
  });

  // Purpose: armour made before this keeps the figures it gave (none) until the GM's Edit saves it, and counts from then on.
  it('leaves armour made before as it was, until the GM edits it', () => {
    const before = { armour: { aac: 13 } };
    expect(ac(before)).toBe(10);
    expect(ac(madeEdits({ weightCoin: 1, slots: null, details: before }, formOf({ armourClass: '13' }), { mode: 'coin' }).details!)).toBe(13);
  });
});

describe('a person’s own modifier on worn gear (#2229)', () => {
  // Purpose: made armour counts for armour class once it is worn, and its modifier with it, by both names; a worn or held
  // thing that is no armour counts for its modifier alone; one with another effect does not. Fails if only stored.
  it('changes armour class, of made armour and of any worn thing', () => {
    const worn = (effects: Partial<OwnEffects>, over: Partial<MakeValues>) => {
      const modifiers = [{ kind: 'custom' as const, name: 'Keen', words: '', effects: { ...NO_OWN_EFFECTS, ...effects } }];
      const made = checkMake({ ...blankMake(), ...over, modifiers }, { mode: 'coin', denominations: [], ascending: over.armourClass !== '6', categories: new Map(), named: [] });
      if (!made.ok) throw new Error(made.problem);
      return { ...made.item, id: made.item.name, version: 1, equipped: true, conditions: arrivingMarks(made.item.details!) } as unknown as InventoryLine;
    };
    const ac = (lines: InventoryLine[], style = 'ascending') =>
      workOutAc({ rulesSets: [{ attack: { style, unarmouredAC: 10 } }], chosenStyle: null, worn: wornGearOf(lines, null), filled: {}, abilityName: (k) => k });
    const coat = worn({ ac: 2 }, { name: 'Reed coat', type: 'armour', armourClass: '13' });
    expect(ac([coat])).toMatchObject({ value: 15, lines: ['Reed coat: 13', 'Reed coat, Keen: +2'] });
    const withRing = ac([coat, worn({ ac: 1 }, { name: 'Bone ring' })]);
    expect(withRing.value).toBe(16);
    expect(withRing.lines).toContain('Bone ring, Keen: +1');
    expect(ac([coat, worn({ attack: 5 }, { name: 'Bone ring' })]).value).toBe(15);
    // Where a low armour class is the good one, a plus still helps its wearer.
    expect(ac([worn({ ac: 2 }, { name: 'Reed coat', type: 'armour', armourClass: '6' })], 'descending').value).toBe(4);
  });
});

// A magic twin read through its base, and gear by its category (pp-5, pp-6; ticket #621). Invented setting.
describe('the line as the equip check reads it: its base and its category', () => {
  const knife: Value = { id: 'knife', name: 'Knife', category: 'weapon', slot: 'hand', weaponTags: ['Melee'] };
  const wardenContext: EquipContext = {
    hooks: [],
    character: { name: 'Moss', class: { name: 'Lantern Warden', weaponsAllowed: { mode: 'list', ids: ['knife'] } } },
    item: (id) => (id === 'knife' ? knife : null),
  };
  const weaponLine = (name: string, sourceEntryId: string, category: string, details: Record<string, unknown>) =>
    ({ id: `line-${sourceEntryId}`, name, sourceEntryId, category, baseArmourId: null, equipped: false, details }) as unknown as InventoryLine;

  // Purpose: a line whose item names a base the setting has carries that base, so the class's list naming the base
  // passes it; a base the setting lacks adds nothing, and the line is read on its own.
  it('carries the base the setting has, and nothing for a base it lacks', () => {
    const moonKnife = weaponLine('Moon knife', 'moon-knife', 'magic-weapon', { slot: 'hand', baseId: 'knife', weapon: { damage: '1d4' }, weaponTags: ['Silver'] });
    expect(asItem(moonKnife, wardenContext)).toMatchObject({ id: 'moon-knife', base: knife });
    expect(equipCheckWith(wardenContext, moonKnife, []).blocked).toEqual([]);
    const lostBlade = weaponLine('Lost blade', 'lost-blade', 'magic-weapon', { slot: 'hand', baseId: 'gone', weapon: { damage: '1d6' }, weaponTags: ['Melee'] });
    expect(asItem(lostBlade, wardenContext)).not.toHaveProperty('base');
    expect(equipCheckWith(wardenContext, lostBlade, []).blocked).toEqual(["Lantern Warden can't use Lost blade."]);
  });

  // Purpose: the category comes from the item, or from the line's copy when the item carries none, so a torch on a
  // line filed as gear is never refused by the class's list.
  it("reads the line's category when the item carries none", () => {
    const torch = weaponLine('Pitch torch', 'pitch-torch', 'gear', { slot: 'hand', weapon: { damage: '1d4' }, weaponTags: ['Melee'] });
    expect(asItem(torch)).toMatchObject({ category: 'gear' });
    expect(equipCheckWith(wardenContext, torch, []).blocked).toEqual([]);
  });
});
