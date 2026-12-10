// #905 (arch2-7): a minor-only class names the list its picks come from by an id; a list renamed since then is found
// by that old id.
import { describe, expect, it } from 'vitest';
import { castingTypeOf } from './minorCaster.ts';

describe('a minor-only class naming a renamed list', () => {
  // Purpose: the casting type is the renamed list's, read through the class's old id, not the arcane fallback.
  it('reads the casting type of the list found by its old id', () => {
    const klass = { spellcasting: { known: { listId: 'old-charms' } } };
    const lists = [{ packEntryId: 'reed-charms', data: { replaces: ['old-charms'], castingType: 'divine' } }];
    expect(castingTypeOf(klass, lists)).toBe('divine');
  });
});
