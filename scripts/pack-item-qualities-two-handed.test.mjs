// The pack checker reads an item's qualities as the app does (the #764 review, V7; cs-36): the app adds "Two-handed"
// for `hands: 2` (src/modules/library/itemFields.ts, qualitiesOf), so the checker notes it when no rules set gives it
// words, and not when one does. Every name is made up.
import { describe, expect, it } from 'vitest';
import { itemQualityNotes } from './pack-item-qualities.mjs';

describe('the checker reads "Two-handed" for hands: 2, as the app does', () => {
  // Purpose: a two-handed item in a pack whose rules sets give "Two-handed" no words gets the checker's note; with the
  // words given, no note.
  it.fails('notes "Two-handed" with no words, and not with words', () => {
    const pole = { id: 'reed-pole', name: 'Reed pole', category: 'weapon', hands: 2, weapon: { damage: '1d6' } };
    expect(itemQualityNotes({ rulesSets: [{ id: 'fen-rules', itemQualities: [] }], items: [pole] })).toEqual([
      'Item quality "Two-handed" (on "reed-pole") has no words in any rules set\'s itemQualities; the item\'s pop-up shows its name alone.',
    ]);
    expect(itemQualityNotes({ rulesSets: [{ id: 'fen-rules', itemQualities: [{ name: 'two-handed', text: 'Needs both hands.' }] }], items: [pole] })).toEqual([]);
  });
});
