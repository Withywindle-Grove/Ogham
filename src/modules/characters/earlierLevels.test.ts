// Which rolls a character still has from levels it already passed (#2569, part 2), and the words for them. Pure; the real
// database says the same levels (supabase/tests/earlier-rolls-2569.test.ts).
import { describe, expect, it } from 'vitest';
import type { Db } from '../../core/supabase.ts';
import { EARLIER_LEVEL_CASES, EARLIER_SPELL_CASES, EARLIER_SPELLS } from '../../testing/earlierLevelCases.ts';
import { createFakeDb } from '../../testing/fakeDb.ts';
import { levelsDone, levelsOwed, loadEarlierLevels, owedWords } from './earlierLevels.ts';
import { DETAILS_KEY } from './kindredTables.ts';

const read = (level: number, growths: string[] = [], done: { growth?: number[]; roll?: number[] } = {}) => ({
  level,
  classLevel: level,
  fields: { [DETAILS_KEY]: { tables: {}, growth: growths } },
  done: { growth: done.growth ?? [], roll: done.roll ?? [] },
});

describe('the levels that still owe a roll (#2569)', () => {
  // Purpose: a growth is owed for each level above the number on the sheet, the lowest counted as had.
  it('counts the growths on the sheet against the level', () => {
    expect(levelsOwed('growth', read(1, ['Lichen']))).toEqual([]);
    expect(levelsOwed('growth', read(2, ['Lichen']))).toEqual([2]);
    expect(levelsOwed('growth', read(4, ['Lichen']))).toEqual([2, 3, 4]);
    expect(levelsOwed('growth', read(2))).toEqual([1, 2]);
  });

  // Purpose: a growth added by Edit counts, and more of them than levels owe none.
  it('counts what Edit put there, and never owes less than none', () => {
    expect(levelsOwed('growth', read(3, ['a', 'b']))).toEqual([3]);
    expect(levelsOwed('growth', read(3, ['a', 'b', 'c', 'd']))).toEqual([]);
  });

  // Purpose: a level with a record owes none, whichever it is; the growths with no record stand for the lowest levels.
  it('leaves out the levels on record', () => {
    expect(levelsOwed('growth', read(4, ['a', 'b'], { growth: [4] }))).toEqual([2, 3]);
    // One taken off by Edit since: its level is on record, so it asks for none again.
    expect(levelsOwed('growth', read(4, ['a'], { growth: [3, 4] }))).toEqual([1, 2]);
  });

  // Purpose: the class's roll starts after the first level, or at the level the class casts from.
  it('asks the class’s roll for each level after the first with no record', () => {
    expect(levelsOwed('roll', read(1))).toEqual([]);
    expect(levelsOwed('roll', read(4, [], { roll: [3] }))).toEqual([2, 4]);
    expect(levelsOwed('roll', read(5), 4)).toEqual([4, 5]);
  });

  // Purpose: a miss is a record; an undone row, another class's row and a level taken without the roll are not.
  it('reads the records', () => {
    const steps = [{ table: 'new-sign', row: '2–3' }];
    const ups = [
      { level: 2, class_index: 0, undone: false, picks: { roll: { steps }, spells: [] } },
      { level: 3, class_index: 0, undone: true, picks: { roll: { steps }, growth: ['Lichen'] } },
      { level: 4, class_index: 0, undone: false, picks: { growth: ['Lichen'] } },
      { level: 6, class_index: 1, undone: false, picks: { roll: { steps } } },
    ];
    const later = [{ kind: 'roll', level: 3, class_index: 0, undone: false }, { kind: 'roll', level: 4, class_index: 0, undone: true }, { kind: 'growth', level: 2, class_index: 0, undone: false }];
    expect(levelsDone('roll', ups, later)).toEqual([2, 3]);
    expect(levelsDone('growth', ups, later)).toEqual([2, 4]);
  });
});

describe('the character’s levels as read', () => {
  // Purpose: the class's level is the one the database goes by, also where the character's and its class's differ.
  it.each(EARLIER_LEVEL_CASES)('owes the class’s rolls: $what', async ({ level, classes, owed }) => {
    const fake = createFakeDb();
    const gm = fake.addPerson('gm@example.test');
    const campaign = fake.addCampaign('The Reed Marches', gm);
    const actor = fake.addCharacter(campaign, 'Wren', { ownerId: gm });
    Object.assign(fake.tables.actors.find((a) => a.id === actor)!, { approval: 'approved', status: 'active', level, classes });
    fake.signInAs(gm);
    const found = await loadEarlierLevels(fake.db as unknown as Db, actor);
    if (found === null || found === 'unread') throw new Error('not read');
    expect(levelsOwed('roll', found)).toEqual(owed);
  });
});

describe('the spells an earlier roll may give, on the stand-in', () => {
  // Purpose: the stand-in refuses and takes the same spells as the real database, with the same words first.
  it.each(EARLIER_SPELL_CASES)('$what', async ({ level, spells, said }) => {
    const fake = createFakeDb();
    const gm = fake.addPerson('gm@example.test');
    const campaign = fake.addCampaign('The Reed Marches', gm);
    const actor = fake.addCharacter(campaign, 'Wren', { ownerId: gm });
    Object.assign(fake.tables.actors.find((a) => a.id === actor)!, { approval: 'approved', status: 'active', level: 3, classes: [{ classRef: 'lantern-warden', level: 3, xp: 0 }], spell_book: ['cold-wick'] });
    fake.tables.campaign_packs.push({ campaign_id: campaign, pack_id: 'fen' });
    for (const spell of EARLIER_SPELLS) fake.tables.library_entries.push({ id: `spell-${spell.id}`, pack_id: 'fen', kind: 'spell', pack_entry_id: spell.id, name: spell.name, data: spell });
    fake.signInAs(gm);
    const picks = { roll: { steps: [{ table: 'new-sign', row: '7–8' }] }, spells, words: ['Fen signs: a roll'] };
    const { error } = await (fake.db as unknown as Db).rpc('roll_earlier_level', { campaign, actor, kind: 'roll', class_at: 0, at_level: level, picks });
    expect(error?.message ?? null).toBe(said);
  });
});

describe('the row’s words', () => {
  // Purpose: one roll, two, some with a gap, and a long run said short.
  it('says how many and for which levels', () => {
    expect(owedWords([2])).toBe('1 roll, for level 2');
    expect(owedWords([2, 3])).toBe('2 rolls, for levels 2 and 3');
    expect(owedWords([2, 4, 5])).toBe('3 rolls, for levels 2, 4 and 5');
    expect(owedWords([2, 3, 4, 5, 6, 7, 8, 9])).toBe('8 rolls, for each level from 2 to 9');
  });
});
