// An item category's word (k22-3, ⚑ 4; fxl-5, ⚑ 11 A; fixes loop FX3, #657): the one function the Player screen's
// Pack and the details reader's callers read. Invented content only.
import { describe, expect, it } from 'vitest';
import { categoryName, categoryWord, tidiedCategory } from './categoryWord.ts';

const lower = { itemCategories: [{ id: 'weapon', name: 'Weapons', singular: 'Weapon' }, { id: 'magic-misc', name: 'Wondrous items' }, { id: 'reed-craft', name: '  ' }] };
const upper = { itemCategories: [{ id: 'magic-misc', name: 'Curios', singular: 'Curio' }, 'not a category', { id: 'lamp', singular: '' }] };

describe('the word for one thing of a category', () => {
  // Purpose: a category's `singular` is its word; without one, its `name`.
  it('reads the singular, else the name', () => {
    expect(categoryWord('weapon', [lower])).toBe('Weapon');
    expect(categoryWord('magic-misc', [lower])).toBe('Wondrous items');
  });

  // Purpose: in a stack the highest rules set that names the category wins (the list is lowest first).
  it('the highest rules set that names the category wins', () => {
    expect(categoryWord('magic-misc', [lower, upper])).toBe('Curio');
    expect(categoryWord('magic-misc', [upper, lower])).toBe('Wondrous items');
    // A higher set that lists the category with no word leaves it to the one below.
    expect(categoryWord('weapon', [lower, { itemCategories: [{ id: 'weapon', name: '' }] }])).toBe('Weapon');
  });

  // Purpose: a category no rules set names (or names with blank words) reads as its stored word with a capital and its
  // dashes as spaces; no word at all reads "Item".
  it('else the stored word tidied, and "Item" for none', () => {
    expect(categoryWord('reed-craft', [lower])).toBe('Reed craft');
    expect(categoryWord('lamp', [upper])).toBe('Lamp');
    expect(categoryWord('magic-misc')).toBe('Magic misc');
    expect(categoryWord('', [lower])).toBe('Item');
    expect(categoryWord(' - ')).toBe('Item');
  });

  // Purpose: the tidied word alone, for the reader's own fallback.
  it('tidies a stored word', () => {
    expect(tidiedCategory('magic-misc')).toBe('Magic misc');
    expect(tidiedCategory('fen_lore-books')).toBe('Fen lore books');
    expect(tidiedCategory('')).toBe('');
  });
});

describe('the category’s own name, for a thing’s Type (ruling 8 of sitting C on PR 1053; 85-B1)', () => {
  // Purpose: the item sheet's Type reads the pack's name for the category ("Weapons", not "Weapon"), the highest rules
  // set that names it winning; a category no set names (or names blank) has no name, so the sheet keeps its kind word.
  it('reads the name, the highest set winning, and none where no set names it', () => {
    expect(categoryName('weapon', [lower])).toBe('Weapons');
    expect(categoryName('magic-misc', [lower, upper])).toBe('Curios');
    expect(categoryName('magic-misc', [upper, lower])).toBe('Wondrous items');
    expect(categoryName('reed-craft', [lower])).toBeUndefined();
    expect(categoryName('lamp', [upper])).toBeUndefined();
    expect(categoryName('', [lower])).toBeUndefined();
  });
});
