// What the pack walk reads from a pack by itself, who it makes, and its report (`npm run pack:walk`, #2867). Invented names only.
// Purpose:
//   1. The table's row in force, the highest level and the picks of each level are read as docs/07 writes them.
//   2. Every class and every kindred gets a character, with the options that open it switched on.
//   3. The report puts the levels of one fault together, and prints places, never names.
import { describe, expect, it } from 'vitest';
import { figuresAt, firstSpells, inForce, levelAsks, listsAsked, topLevel, weaponSkills, type PackSetting } from './packShape.ts';
import { allOn, planWalk } from './plan.ts';
import { faultLines, reportLines, type Fault } from './report.ts';

const entry = (kind: string, id: string, data: object = {}) => ({ kind, packEntryId: id, name: id, data: { id, ...data } });
const settingOf = (entries: object[], choices: object = {}, rules: object = {}) => ({ all: entries, choices, rulesSets: [rules] }) as unknown as PackSetting;

describe('the pack as the walk reads it', () => {
  const singer = entry('class', 'singer', {
    progression: [{ level: 1, hitDice: '1d4', spellSlots: [1] }, { level: 4, hitDice: '4d4', spellSlots: [2, 1] }],
    maxLevel: 9,
    spellcasting: { listId: 'songs', firstSpells: { given: ['a-song'], choose: 5 }, learnByLevel: [{ level: 2, count: 1 }] },
  });
  const songs = [...['a-song', 'b-song', 'c-song'].map((id) => entry('spell', id)), entry('spell', 'off-song', { option: 'more-songs=on' }), entry('spellList', 'songs', { levels: [{ level: 1, spells: ['a-song', 'b-song', 'c-song', 'off-song'] }] })];
  const setting = settingOf([singer, ...songs, entry('race', 'heron-folk', { classMaxLevels: { singer: 5 } }), entry('race', 'eel-folk')]);

  it('takes the highest row at or below the level', () => expect([3, 4, 8].map((n) => figuresAt(setting, 'singer', n).hitDice)).toEqual(['1d4', '4d4', '4d4']));
  it('takes the kindred’s limit before the class’s, and the last row where neither says', () => {
    expect(topLevel(setting, { classId: 'singer', raceId: 'heron-folk' })).toBe(5);
    expect(topLevel(setting, { classId: 'singer', raceId: 'eel-folk' })).toBe(9);
    expect(topLevel(settingOf([entry('class', 'plain', { progression: [{ level: 1 }, { level: 3 }] })]), { classId: 'plain', raceId: null })).toBe(3);
  });
  it('finds a class that the pack renamed by its old id', () => {
    const renamed = settingOf([entry('class', 'choir-singer', { replaces: ['singer'], progression: [{ level: 1, hitDice: '1d6' }] })]);
    expect(figuresAt(renamed, 'singer', 1).hitDice).toBe('1d6');
  });
  it('asks for no more first spells than the list has in force', () => expect(firstSpells(setting, { classId: 'singer', raceId: null })).toBe(3));
  it('asks for a new spell only where one is left', () => {
    const at2 = (book: string[]) => levelAsks(setting, { classId: 'singer', raceId: null }, 2, book);
    expect(at2(['a-song'])).toEqual(['spell']);
    expect(at2(['a-song', 'b-song', 'c-song'])).toEqual([]);
  });
  it('asks for a list at its own levels, for its own classes, and through the sheet’s field', () => {
    const lists = settingOf([
      singer,
      entry('traitList', 'knacks', { atLevels: [3], forClasses: ['singer'], entries: [{ id: 'k' }] }),
      entry('traitList', 'others', { atLevels: [3], forClasses: ['digger'], entries: [{ id: 'o' }] }),
      entry('traitList', 'pasts', { rolls: 2, entries: [{ id: 'p' }] }),
      entry('fieldTemplate', 'sheet', { fields: [{ key: 'past', from: 'pasts' }] }),
    ]);
    const asked = (level: number) => listsAsked(lists, { classId: 'singer', raceId: null }, level);
    expect(asked(1)).toEqual([{ listId: 'pasts', count: 2 }]);
    expect(asked(3)).toEqual([{ listId: 'knacks', count: 1 }]);
  });
  it('counts the weapon skills of a level', () => {
    const armed = settingOf([entry('class', 'digger', { weaponProficiencyCategory: 'strong' })], {}, { weaponProficiency: { byCategory: { strong: { start: 2, gainEvery: 3 } } } });
    expect([1, 3, 4, 7].map((n) => weaponSkills(armed, { classId: 'digger' }, n))).toEqual([2, 2, 3, 4]);
  });
  it('leaves out an entry whose option is off', () => expect(inForce(setting, 'spell').map((e) => e.packEntryId)).toEqual(['a-song', 'b-song', 'c-song']));
});

describe('who is walked', () => {
  const entries = [entry('option', 'more', { choices: [{ id: 'off' }, { id: 'on' }] }), entry('class', 'singer'), entry('class', 'digger', { option: 'more=on' }), entry('race', 'eel'), entry('race', 'heron'), entry('race', 'toad')];
  const groups = planWalk(settingOf(entries, { more: 'off' }));
  const walkers = groups.flatMap((g) => g.walkers);
  it('makes every class and every kindred', () => {
    expect(new Set(walkers.map((w) => w.classId))).toEqual(new Set(['singer', 'digger']));
    expect(new Set(walkers.map((w) => w.raceId))).toEqual(new Set(['eel', 'heron', 'toad']));
  });
  it('switches on the option that a class needs, in a campaign of its own', () => {
    const own = groups.find((g) => g.walkers.some((w) => w.classId === 'digger'))!;
    expect([...own.chosen]).toEqual([['more', 'on']]);
    expect(groups.find((g) => g.walkers.some((w) => w.classId === 'singer'))!.chosen.size).toBe(0);
  });
  it('knows every option that is off', () => expect([...allOn(settingOf(entries, { more: 'off' }))]).toEqual([['more', 'on']]));
});

describe('the report', () => {
  const klass = { pack: 1, at: 4 };
  const fault = (level: number, more: Partial<Fault> = {}): Fault => ({ kind: 'hit dice', klass, kindred: { pack: 2, at: 1 }, level, ...more });
  it('puts the levels of a fault together', () => {
    expect(faultLines([1, 2, 3, 5, 7, 8].map((n) => fault(n)))).toEqual(['class 1.4, kindred 2.1, levels 1 to 3, 5, 7, 8: the Hit Dice are not those in the class’s table']);
    expect(faultLines([fault(2, { kind: 'not asked', about: 'language' })])).toEqual(['class 1.4, kindred 2.1, level 2: language was not asked for']);
  });
  it('says what was not walked, and that there are no faults', () => {
    const counts = { characters: 2, classes: 1, kindreds: 1, levels: 3, picks: 4, unread: 0 };
    expect(reportLines({ faults: [], counts, notWalked: [{ kind: 'class', at: klass }] }).slice(1)).toEqual(['Not walked: class 1.4 (no way to a character of it with these options).', 'No faults found.']);
  });
});
