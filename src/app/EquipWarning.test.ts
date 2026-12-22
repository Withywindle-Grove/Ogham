// The Pack's equip check for magic armour (area 3 re-check, item 3; docs/plans/m5b-review-area-3.md): the line's
// chosen base, or before one is chosen the bases it offers, come from the setting's items. Invented setting.
import { describe, expect, it } from 'vitest';
import type { Value } from '../modules/library/expression.ts';
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import { asItem, equipCheckWith, type EquipContext } from './EquipWarning.tsx';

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
