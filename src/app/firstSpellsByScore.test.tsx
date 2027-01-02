// The number of first spells for a caster that gets its book after level 1, with the campaign's two spell options (#2811):
// the advanced spell books, whose table gives the number by a score, and level-0 spells, which let the class cast from
// level 1. In plain words: the learner gets the table's number once, at the level of its book, with each option alone and
// with both; creation (and To finish, which reads the same step) and level up agree; level-0 spells are counted apart; a
// class with a pick at creation has the number there, and its later levels keep their own.
// Every name and number is invented (hard rule 2).
import { describe, expect, it } from 'vitest';
import { entryOf, settingOfEntries } from '../testing/settingFixture.ts';
import { levelUpFor, type LevelUpCharacter } from './levelUpPickers.tsx';
import { spellsLeftPlan } from './spellsLeft.ts';

const names = ['dim-lamp', 'fog-bell', 'marsh-light', 'warm-stones', 'reed-knot', 'still-water', 'owl-call'];
const late = {
  listId: 'lamp-lore',
  type: 'book',
  fromLevel: 2,
  firstSpells: { given: [] },
  learnByLevel: [{ level: 2, count: 1 }, { level: 3, count: 1 }],
};
const settingWith = (books: 'standard' | 'advanced-books', small: 'on' | 'off', casting: Record<string, unknown> = late) =>
  settingOfEntries(
    [
      entryOf('rulesSet', { id: 'fen-rules', abilities: [{ key: 'GRT', name: 'Grit', short: 'GRT' }] }),
      entryOf('option', { id: 'fen-books', name: 'Book learning', ruleKey: 'spell-books', default: 'standard', choices: [{ id: 'standard', name: 'Standard books' }, { id: 'advanced-books', name: 'Advanced books', tableId: 'fen-learning', ability: 'GRT', firstSpellsColumn: 'First spells' }] }),
      entryOf('option', { id: 'small-lights', name: 'Small lights', default: 'off', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] }),
      entryOf('table', { id: 'fen-learning', name: 'Book learning', gmOnly: false, columns: ['First spells'], rows: [{ key: '9-15', values: ['4'] }] }),
      entryOf('class', {
        id: 'lantern-warden',
        name: 'Lantern Warden',
        spellcasting: casting,
        progression: [{ level: 1, spellSlots: [] }, { level: 2, spellSlots: [1] }, { level: 3, spellSlots: [2] }],
        byOption: { 'small-lights=on': { spellcasting: { fromLevel: 1, known: { listLevel: 0, byLevel: [{ level: 1, count: 1 }] } } } },
      }),
      entryOf('spellList', { id: 'lamp-lore', name: 'Lamp lore', levels: [{ level: 0, spells: ['spark', 'whistle'] }, { level: 1, spells: names }] }),
      ...[...names, 'spark', 'whistle'].map((id) => entryOf('spell', { id, name: id })),
    ],
    { choices: { 'fen-books': books, 'small-lights': small } },
  );
const wren = (level: number, spellBook: string[] = []): LevelUpCharacter => ({ name: 'Wren', level, hpMax: 4, fields: { GRT: 12 }, creation: {}, classRef: 'lantern-warden', raceRef: null, spellBook });

/** What the step asks a character made at this level: first spells, the spells of each level, level-0 spells. */
const made = (setting: ReturnType<typeof settingWith>, level: number) => {
  const plan = spellsLeftPlan(setting, wren(level));
  return plan && { first: plan.choose?.count ?? 0, learned: plan.learned.map((g) => [g.level, g.count]), small: plan.cantrips?.count ?? 0 };
};
/** How many spells the level's page asks for. */
const learns = (setting: ReturnType<typeof settingWith>, to: number, book: string[] = []) => levelUpFor(setting, wren(to - 1, book), to).preview.choices.find((c) => c.kind === 'spell')?.count ?? 0;

describe('the first spells of a book that comes after level 1', () => {
  // Purpose: the table's number stands on the level of the book, whichever level the class begins to cast at.
  it.each([
    ['neither option', 'standard', 'off', 1, 0],
    ['level-0 spells alone', 'standard', 'on', 1, 1],
    ['advanced books alone', 'advanced-books', 'off', 4, 0],
    ['both options', 'advanced-books', 'on', 4, 1],
  ] as const)('%s', (_name, books, small, count, cantrips) => {
    const setting = settingWith(books, small);
    expect(made(setting, 1)).toEqual(small === 'on' ? { first: 0, learned: [], small: 1 } : null);
    expect(made(setting, 3)).toEqual({ first: 0, learned: [[2, count], [3, 1]], small: cantrips });
    expect(learns(setting, 2)).toBe(count);
    expect(learns(setting, 3, names.slice(0, count))).toBe(1);
  });
});

describe('a class with a pick at creation', () => {
  // Purpose: the number stands on the pick, once: no later level takes it too.
  it('has the number there, with both options on', () => {
    const setting = settingWith('advanced-books', 'on', { ...late, fromLevel: 1, firstSpells: { choose: 2, given: [] } });
    expect(made(setting, 1)).toEqual({ first: 4, learned: [], small: 1 });
    expect(learns(setting, 2, names.slice(0, 4))).toBe(1);
  });
});
