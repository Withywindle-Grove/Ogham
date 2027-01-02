// The pack walk's comparisons (`npm run pack:walk`, #2867): each kind of fault, put there on purpose. Invented names only.
// Purpose:
//   1. Each figure of a class's table is compared: a wrong one is a fault, a right one in another writing is none.
//   2. A choice that the pack asks for and the app did not is a fault; one that waits under To finish is said once.
//   3. Something owed that To finish does not list is a fault; a weapon skill listed there after a level is none.
//   4. What is left under To finish after every answer is a fault.
//   5. The coin left after the gear must be in the purse, in coins of any kind.
import { describe, expect, it } from 'vitest';
import { coinFaults, creationFaults, figureFaults, levelFaults, owedFaults, pickFaults, type PlaceOf } from './faults.ts';
import type { PackSetting } from './packShape.ts';
import type { Seen } from './walked.ts';

const entry = (kind: string, id: string, data: object = {}) => ({ kind, packEntryId: id, name: `The ${id}`, data: { id, ...data } });
const settingOf = (entries: object[], rules: object = {}) => ({ all: entries, choices: {}, rulesSets: [rules] }) as unknown as PackSetting;
const placeOf: PlaceOf = (kind) => (kind === 'traitList' ? { pack: 1, at: 1 } : undefined);

const WARDEN = entry('class', 'warden', {
  weaponProficiencyCategory: 'martial',
  progression: [{ level: 1, hitDice: '1d8', attackBonus: 1, saves: { mire: 12 }, spellSlots: [1, 0] }],
  spellcasting: { listId: 'lamps', firstSpells: { choose: 1 }, learnByLevel: [{ level: 2, count: 1 }] },
  languagesAtLevels: { levels: [2] },
});
const SPELLS = [entry('spell', 'glow'), entry('spell', 'hush'), entry('spellList', 'lamps', { levels: [{ level: 1, spells: ['glow', 'hush'] }] })];
const KNACKS = entry('traitList', 'knacks', { atLevels: [1, 2], entries: [{ id: 'eel-grip', name: 'Eel grip' }] });
const setting = settingOf([WARDEN, KNACKS, ...SPELLS], { weaponProficiency: { byCategory: { martial: { start: 1, gainEvery: 1 } } } });

const SOUND: Seen = {
  level: 1,
  classId: 'warden',
  raceId: null,
  words: 'eel grip|glow',
  attack: '+1',
  hitDice: '1d8',
  saves: { mire: '12' },
  slots: [1],
  coins: {},
  creation: {},
  book: ['glow'],
  scores: {},
  languages: 1,
  weaponSkills: ['spear'],
  expertise: null,
  toFinish: [],
};
const KNACK_STEP = { title: 'The knacks', picked: ['Eel grip'], putOff: false };

describe('figures', () => {
  it('finds no fault where the sheet says what the table says', () => expect(figureFaults(setting, SOUND)).toEqual([]));
  it.each([
    ['attack', { attack: '+2' }],
    ['hit dice', { hitDice: '2d8' }],
    ['save', { saves: { mire: '13' } }],
    ['spells a day', { slots: [2] }],
  ] as const)('finds a wrong %s', (kind, wrong) => expect(figureFaults(setting, { ...SOUND, ...wrong } as Seen)).toEqual([{ kind }]));
});

describe('what was asked', () => {
  it('finds no fault where creation asked all', () => expect(creationFaults(setting, [KNACK_STEP], SOUND, placeOf)).toEqual([]));
  it('finds a list, a first spell and a put-off step', () => {
    expect(creationFaults(setting, [], SOUND, placeOf)).toEqual([{ kind: 'not asked', list: { pack: 1, at: 1 } }]);
    expect(creationFaults(setting, [KNACK_STEP], { ...SOUND, book: [] }, placeOf)).toEqual([{ kind: 'not asked', about: 'spell' }]);
    expect(creationFaults(setting, [{ ...KNACK_STEP, putOff: true }], SOUND, placeOf)).toContainEqual({ kind: 'put off', list: { pack: 1, at: 1 } });
  });
  it('finds each choice a level leaves out', () => {
    const at2 = { ...SOUND, level: 2, weaponSkills: ['spear', 'net'] };
    const asked = ['The knacks', 'Learn a spell', 'Languages'];
    const faults = (names: string[]) => levelFaults(setting, { level: 2, asked: names, picked: [] }, SOUND, at2, placeOf);
    expect(faults(asked)).toEqual([]);
    expect(faults(asked.slice(1))).toEqual([{ kind: 'not asked', list: { pack: 1, at: 1 } }]);
    expect(faults(['The knacks', 'Languages'])).toEqual([{ kind: 'not asked', about: 'spell' }]);
    expect(faults(asked.slice(0, 2))).toEqual([{ kind: 'not asked', about: 'language' }]);
  });
});

describe('what is owed', () => {
  it('finds a weapon skill owed that To finish does not list, and none where it does', () => {
    const owes = { ...SOUND, weaponSkills: [] };
    expect(creationFaults(setting, [KNACK_STEP], owes, placeOf)).toEqual([{ kind: 'not asked', about: 'weapon skill' }]);
    expect(creationFaults(setting, [KNACK_STEP], { ...owes, toFinish: ['weaponSkills'] }, placeOf)).toEqual([]);
  });
  it('finds what is left under To finish, a list by its place', () => {
    expect(owedFaults(setting, { ...SOUND, toFinish: ['languages'] }, placeOf)).toEqual([{ kind: 'to finish', list: { pack: 1, at: 1 } }]);
    expect(owedFaults(setting, { ...SOUND, toFinish: ['languages', 'weaponSkills', 'something-new'] }, () => undefined)).toEqual([
      { kind: 'to finish', about: 'language' },
      { kind: 'to finish', about: 'weapon skill' },
      { kind: 'to finish', about: 'another choice' },
    ]);
  });
  it('says once what was not asked and waits under To finish', () =>
    expect(creationFaults(setting, [KNACK_STEP], { ...SOUND, book: [], toFinish: ['spells'] }, () => undefined)).toEqual([{ kind: 'to finish', about: 'spell' }]));
});

describe('what stands on the character', () => {
  const rules = settingOf([KNACKS, ...SPELLS], { currency: [{ key: 'gp', valueInBase: 10 }, { key: 'sp', valueInBase: 1 }] });
  const creation = { startingMoney: 5, moneyCoin: { key: 'gp', valueInBase: 10 }, spentBase: 15 };
  it('finds the coin left in the purse in any coins, and misses it where it is not there', () => {
    expect(coinFaults(rules, { ...SOUND, creation, coins: { gp: 3, sp: 5 } })).toEqual([]);
    expect(coinFaults(rules, { ...SOUND, creation, coins: { sp: 35 } })).toEqual([]);
    for (const coins of [{}, { gp: 3 }, { gp: 5 }] as Record<string, number>[]) expect(coinFaults(rules, { ...SOUND, creation, coins })).toEqual([{ kind: 'starting coin' }]);
  });
  it('finds a pick that the character does not hold, and counts one with no entry', () => {
    const steps = [KNACK_STEP, { title: 'Spells', picked: ['The glow', 'The hush', 'Grey eyes'] }];
    expect(pickFaults(rules, steps, { ...SOUND, words: 'eel grip|the glow' })).toEqual({ faults: [{ kind: 'not on the character', about: 'spell' }], picks: 3, unread: 1 });
  });
});
