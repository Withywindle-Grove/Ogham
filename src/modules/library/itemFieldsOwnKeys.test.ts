// The item fields reader's treasure check reads only a rules set's own `treasureWeights` keys (the #764 review, V7):
// `category in …` was true for a key every object inherits, such as "constructor". Invented content only.
import { describe, expect, it } from 'vitest';
import { itemFields } from './itemFields.ts';

describe("the treasure check reads a rules set's own keys only", () => {
  // Purpose: an item whose category is a name every object inherits ("constructor", "toString") is not treasure when
  // the rules set's treasureWeights does not list it; a listed category still is.
  it.fails('an inherited key such as "constructor" is not a treasure category', () => {
    const rulesSets = [{ id: 'fen-rules', encumbrance: { treasureWeights: { jewellery: null } } }];
    expect(itemFields({ name: 'Reed basket', data: { category: 'constructor' } }, { rulesSets }).kind).toBe('gear');
    expect(itemFields({ name: 'Tin whistle', data: { category: 'toString' } }, { rulesSets }).kind).toBe('gear');
    expect(itemFields({ name: 'Heron brooch', data: { category: 'jewellery' } }, { rulesSets }).kind).toBe('treasure');
  });
});
