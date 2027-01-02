// A weapon already held that a rule's bar now refuses (pp-11, story 48): it stays held, shown in the disallowed state,
// as gear a pack already disallows is today (equippedProblems). Invented content only (hard rule 2).
import { describe, expect, it } from 'vitest';
import type { EquipContext } from './equipAsItem.ts';
import { equippedProblems } from './EquipWarning.tsx';
import type { InventoryLine } from '../modules/inventory/inventory.ts';

const bow = { id: 'line-bow', name: 'Marsh bow', category: 'weapon', equipped: true, details: { slot: 'hand', weaponTags: ['Reed-bow'], weapon: { damage: '1d6' } }, sourceEntryId: 'marsh-bow' } as unknown as InventoryLine;
const context = (bars: Record<string, string[]>): EquipContext => ({
  hooks: [],
  character: { class: { id: 'fen-scribe', name: 'Fen scribe', weaponProficiencyCategory: 'lettered', weaponsAllowed: { mode: 'any' } }, race: { id: 'reed-folk', name: 'Reed-folk' } },
  weaponRules: [{ category: 'Reed-bow', classCategories: ['lettered'], bars }],
});

describe('a held weapon a bar now refuses (pp-11)', () => {
  // Purpose: the held bow is named among the problems once a bar names the class's category, and not before.
  it('shows the held weapon in the disallowed state', () => {
    expect(equippedProblems(context({}), [bow]).size).toBe(0);
    expect(equippedProblems(context({ classCategories: ['lettered'] }), [bow]).get('line-bow')).toBe("Fen scribe can't use Marsh bow. The Reed-bow rule bars lettered classes.");
    expect(equippedProblems(context({ races: ['reed-folk'] }), [bow]).get('line-bow')).toBe("Reed-folk can't use Marsh bow. The Reed-bow rule bars Reed-folk.");
  });
});
