// #905 (arch2-7): a trait's spell roll names its list by an id; a list renamed since then is found by that old id.
import { describe, expect, it } from 'vitest';
import { spellRollPlan } from './traitSpellRoll.ts';

const spells = [{ packEntryId: 'hush', name: 'Hush', data: { id: 'hush' } }];
const lists = [{ packEntryId: 'reed-songs', name: 'Reed songs', data: { replaces: ['old-songs'], levels: [{ level: 1, spells: ['hush'] }] } }];

describe('a spell roll naming a renamed list', () => {
  // Purpose: the roll's rows come from the renamed list, read through its old id, as through its new one.
  it('rolls on the list found by its old id', () => {
    const plan = spellRollPlan({ listId: 'old-songs', level: 1 }, { spells, lists });
    expect([plan.die, plan.rows.map((r) => r.spell.name)]).toEqual(['d1', ['Hush']]);
    expect(spellRollPlan({ listId: 'reed-songs', level: 1 }, { spells, lists }).rows).toHaveLength(1);
  });
});
