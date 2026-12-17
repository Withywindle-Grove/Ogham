// The foes on a waiting encounter's card (MT-2, #578; spec monsters-at-the-table, D and seam 3): the state word, the
// numbering that carries on, the picked kind that a changed row hides, and reading the rows. Invented names only.
import { describe, expect, it } from 'vitest';
import { foeStateWord, nextFoeNumbers, pickedKindOf, rowKeyOf, toEncounterFoe, toShownFoe } from './encounterFoes.ts';
import { FOE_WORD_CASES } from './foeWordCases.ts';
import { toWaitingEncounter } from './encounterPlay.ts';

describe('the state word (mdc-15), from the one table of cases the database test reads too', () => {
  it.each(FOE_WORD_CASES)('$says', ({ hp, hpMax, word }) => {
    expect(foeStateWord(hp, hpMax)).toBe(word);
  });
});

describe('the numbering carries on from the highest of the kind on the card, an undone foe included', () => {
  const foe = (statBlockId: string, number: number, undone = false) => ({ statBlockId, number, undone });

  it('starts at 1 on a card with none of that kind', () => {
    expect(nextFoeNumbers([foe('reed-drake', 1)], 'mudling', 3)).toEqual([1, 2, 3]);
  });

  it('carries on past the highest, an undone foe counted, and never fills a gap', () => {
    expect(nextFoeNumbers([foe('mudling', 1), foe('mudling', 4, true), foe('mudling', 2)], 'mudling', 2)).toEqual([5, 6]);
  });

  it('gives nothing for a count of 0', () => {
    expect(nextFoeNumbers([], 'mudling', 0)).toEqual([]);
  });
});

describe('the picked kind is the row it was picked for, or none', () => {
  const card = (row: Record<string, unknown>) => toWaitingEncounter({ id: 'w1', campaign_id: 'c1', check_result_id: 'r1', state: 'waiting', version: 2, ...row });

  it('reads the kind for the row now picked', () => {
    const encounter = card({ kind_stat_block: 'reed-drake-grown', kind_pack: 'pack-1', kind_row: rowKeyOf('bog-things', '3') });
    expect(pickedKindOf(encounter, { tableId: 'bog-things', roll: '3' })).toEqual({ statBlockId: 'reed-drake-grown', packId: 'pack-1' });
  });

  it('hides the old pick once another row is picked, and keeps it stored', () => {
    const encounter = card({ kind_stat_block: 'reed-drake-grown', kind_pack: 'pack-1', kind_row: rowKeyOf('bog-things', '3') });
    expect(pickedKindOf(encounter, { tableId: 'bog-things', roll: '4-5' })).toBeNull();
    expect(encounter.kind).toEqual({ statBlockId: 'reed-drake-grown', packId: 'pack-1', row: 'bog-things#3' });
  });

  it('has none before a pick, or before the row is picked', () => {
    expect(pickedKindOf(card({}), { tableId: 'bog-things', roll: '3' })).toBeNull();
    const encounter = card({ kind_stat_block: 'reed-drake-grown', kind_pack: null, kind_row: rowKeyOf('bog-things', '3') });
    expect(pickedKindOf(encounter, { tableId: null, roll: null })).toBeNull();
  });
});

describe('reading the rows', () => {
  it("reads a foe's row as the GM's card needs it", () => {
    expect(
      toEncounterFoe({ id: 'f1', campaign_id: 'c1', encounter_id: 'w1', stat_block_id: 'mudling', pack_id: 'pack-1', kind_name: 'Mudling', number: 2, hp_max: 9, hp: 4, shown: true, undone: false, version: 3 }),
    ).toEqual({ id: 'f1', campaignId: 'c1', encounterId: 'w1', statBlockId: 'mudling', packId: 'pack-1', kindName: 'Mudling', number: 2, hpMax: 9, hp: 4, shown: true, undone: false, version: 3 });
  });

  it('reads "Set max" as no maximum and no current hit points', () => {
    const foe = toEncounterFoe({ id: 'f1', campaign_id: 'c1', encounter_id: 'w1', stat_block_id: 'mudling', pack_id: null, kind_name: 'Mudling', number: 1, hp_max: null, hp: null, shown: false, undone: false, version: 1 });
    expect([foe.hpMax, foe.hp, foe.packId]).toEqual([null, null, null]);
  });

  it("reads a players' row with its word and nothing of its hit points", () => {
    expect(toShownFoe({ id: 'f1', stat_block_id: 'mudling', kind_name: 'Mudling', number: 2, word: 'Badly hurt' })).toEqual({ id: 'f1', statBlockId: 'mudling', kindName: 'Mudling', number: 2, word: 'Badly hurt' });
    expect(toShownFoe({ id: 'f1', stat_block_id: 'mudling', kind_name: 'Mudling', number: 2, word: null }).word).toBeNull();
    expect(toShownFoe({ id: 'f1', stat_block_id: 'mudling', kind_name: 'Mudling', number: 2, word: 'Sleeping' }).word).toBeNull();
  });
});
