// The icon of an item's kind on the Player tab's and the Pack tab's rows (#1835, #1873; page 99, 99-P2; page 100, 100-P1,
// 100-P3). Invented things only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { bagIcon, itemKindIcon } from './itemKindIcon.ts';

const line = (category: string, details: Record<string, unknown> = {}, stack = 1, equipped = false, name = 'Bog thing') => ({ name, category, details, stack, qty: 1, equipped });
const thing = (...given: Parameters<typeof line>) => itemKindIcon(line(...given));

describe('itemKindIcon', () => {
  // Purpose: each kind has the icon 99-P2 and 100-P3 draw, and a thing of no known kind has the tied bag's.
  it('has an icon for each kind', () => {
    expect([thing('wand'), thing('draught', {}, 5), thing('oil', {}, 5), thing('food', {}, 5), thing('ammunition', {}, 20), thing('weapon'), thing('armour', { slot: 'armour' }), thing('armour', { slot: 'shield' }), thing('herbs'), thing('gear')]).toEqual([
      'crystal-wand', 'round-bottom-flask', 'round-bottom-flask', 'bread', 'striking-arrows', 'sword-hilt', 'robe', 'shield-bounces', 'herbs-bundle', 'swap-bag',
    ]);
  });

  // Purpose: a torch is a light first, held as a weapon or not; a word that only ends like "wand" or "oil" is neither.
  it('reads a light before a weapon, and whole words only', () => {
    expect(thing('light', { lightTypeId: 'reed-torch', weapon: { damage: '1d4' } })).toBe('torch');
    expect([thing('soil'), thing('rodent')]).toEqual(['swap-bag', 'swap-bag']);
  });

  // Purpose (Francis, 30 Dec 2026): gear that can be thrown or swung keeps the icon of gear, in hand too: a flask for a
  // flask or a vial, the bag for any other; whole words only. A weapon named after a flask stays a weapon.
  it('never draws gear as a weapon because it can be used as one', () => {
    const thrown = { slot: 'hand', weapon: { damage: '1d8' } };
    const named = (category: string, name: string, equipped = false) => itemKindIcon(line(category, thrown, 1, equipped, name));
    expect([named('light', 'Oil flask'), named('light', 'Oil flask', true), named('holy', 'Blessed water (vial)'), named('gear', 'Fen grenade'), named('gear', 'Oiled net')]).toEqual([
      'round-bottom-flask', 'round-bottom-flask', 'round-bottom-flask', 'swap-bag', 'swap-bag',
    ]);
    expect(named('weapon', 'Flask mace')).toBe('sword-hilt');
  });

  // Purpose (#2579): where the category can't tell, the attack numbers do: a thing with no category, a twin made on a base
  // (pp-6), and a magic item whose category says only "magic", with a base or without one, stay weapons. A magic thing
  // with no attack numbers, and gear whose category only holds the letters, stay gear.
  it('reads a thing with no category, a twin of a base and a magic item by its attack numbers', () => {
    const pike = { slot: 'hand', weapon: { damage: '1d8' } };
    expect([thing('', pike), thing('reeds', { ...pike, baseId: 'reed-pike' }), thing('magic-misc', pike), thing('magic', pike)]).toEqual(['sword-hilt', 'sword-hilt', 'sword-hilt', 'sword-hilt']);
    expect([thing('magic-misc', { slot: 'hand' }), thing('magical', pike)]).toEqual(['swap-bag', 'swap-bag']);
  });

  // Purpose: a weapon in hand has the drawn sword (100-P1); one that is worn or put away has the hilt.
  it('tells a weapon in hand from one put away', () => {
    const horns = { slot: 'worn', weapon: { damage: '1d6' } };
    expect([thing('weapon', { slot: 'hand' }, 1, true), thing('weapon', horns, 1, true), thing('weapon', { slot: 'hand' })]).toEqual(['broadsword', 'sword-hilt', 'sword-hilt']);
  });

  // Purpose: treasure has the gem, by the pack's own kinds of treasure or the thing's own mark.
  it('draws treasure as a gem', () => {
    const rules = { treasureWeights: { pearl: 1 } };
    expect([itemKindIcon(line('pearl'), { rules }), itemKindIcon(line('gear', { treasure: true }), { rules }), itemKindIcon(line('gear'), { rules })]).toEqual(['gem', 'gem', 'swap-bag']);
  });

  // Purpose (#1875; 100-P5): a bag worn on the back is a knapsack; any other bag is a tied bag, a plain sack too.
  it('tells a bag for the back from any other', () => {
    expect(['Backpack', 'Small knapsack', 'Belt pouch', 'Sack', 'Pack saddle'].map((name) => bagIcon({ name }))).toEqual(['knapsack', 'knapsack', 'swap-bag', 'swap-bag', 'swap-bag']);
  });

  // Purpose: a wand whose type is hidden from who looks has the icon of any other thing (hard rule 5).
  it('never tells a hidden wand by its icon', () => {
    expect(itemKindIcon(line('wand'), { typeHidden: true })).toBe(thing('gear'));
  });
});
