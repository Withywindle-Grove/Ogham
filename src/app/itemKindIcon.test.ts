// The icon of an item's kind on the Player tab's rows (#1835; page 99, 99-P2). Invented things only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { itemKindIcon } from './itemKindIcon.ts';

const thing = (category: string, details: Record<string, unknown> = {}, stack = 1) => itemKindIcon({ category, details, stack, qty: 1 });

describe('itemKindIcon', () => {
  // Purpose: each kind has the icon 99-P2 draws, and a thing of no known kind has the pack's.
  it('has an icon for each kind', () => {
    expect([thing('wand'), thing('draught', {}, 5), thing('oil', {}, 5), thing('food', {}, 5), thing('ammunition', {}, 20), thing('weapon'), thing('armour', { slot: 'armour' }), thing('gear')]).toEqual([
      'crystal-wand', 'round-bottom-flask', 'round-bottom-flask', 'bread', 'quiver', 'sword-hilt', 'robe', 'knapsack',
    ]);
  });

  // Purpose: a torch is a light first, held as a weapon or not; a word that only ends like "wand" or "oil" is neither.
  it('reads a light before a weapon, and whole words only', () => {
    expect(thing('light', { lightTypeId: 'reed-torch', weapon: { damage: '1d4' } })).toBe('torch');
    expect([thing('soil'), thing('rodent')]).toEqual(['knapsack', 'knapsack']);
  });
});
