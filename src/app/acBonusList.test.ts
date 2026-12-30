// A class, a kindred or a picked trait with more than one armour class bonus (#2583): `acBonus` as a list, read through
// the figures the sheet, the Player tab and creation share. Purposes, in plain words:
//   1. A kindred with a bonus against one kind of foe and a penalty in one situation has a Breakdown line for each, and
//      the Armour class tile an at-times line for each; the figure itself does not move.
//   2. A part that always counts is added in, beside one that holds at times.
//   3. The same situation from a class and from a trait is one at-times line, both added up, as with single bonuses.
//   4. A part the app cannot read, or one that gives nothing, leaves the others as they are.
// Every name and number is invented (hard rule 2).
import { describe, expect, it } from 'vitest';
import type { FieldDefinition } from '../modules/characters/fields.ts';
import { acAtTimesLines } from '../modules/characters/play.ts';
import { entryOf, settingOfEntries } from '../testing/settingFixture.ts';
import { characterFigures } from './fromSetting.ts';

const rules = { id: 'fen-rules', attack: { unarmouredAC: 10, style: 'ascending' } };
const gifts = { id: 'hedge-gifts', name: 'Hedge gifts', entries: [{ id: 'owl-eye', name: 'Owl eye', acBonus: [{ value: 1, when: 'in the dark' }, 2] }] };
const base = { campaignId: 'c', choices: [], order: 0, showOnCard: false, hidden: false, required: false };
const FIELDS: FieldDefinition[] = [
  { ...base, id: 'field-ac', key: 'ac', label: 'AC', type: 'number', group: 'Combat', fill: 'ac', from: null },
  { ...base, id: 'field-gift', key: 'gift', label: 'Gift', type: 'list', group: 'Details', fill: null, from: 'hedge-gifts' },
];
const acOf = (race: unknown, klass: unknown = undefined, gift = '') =>
  characterFigures(
    settingOfEntries([
      entryOf('rulesSet', rules),
      entryOf('race', { id: 'mole-kin', name: 'Mole kin', acBonus: race }),
      entryOf('class', { id: 'lantern-warden', name: 'Lantern Warden', acBonus: klass }),
      entryOf('traitList', gifts),
    ]),
    { level: 1, fields: gift ? { gift } : {}, creation: { scores: {} }, classRef: 'lantern-warden', raceRef: 'mole-kin' },
    FIELDS,
  ).ac([]);

const TWO = [{ value: 3, when: 'against bog lurkers' }, { value: -2, when: 'in deep water' }];

describe('an armour class bonus written as a list (#2583)', () => {
  // Purpose 1.
  it('gives two situations a line each, and leaves the figure', () => {
    const worked = acOf(TWO);
    expect(worked.value).toBe(10);
    expect(worked.lines).toEqual(['Unarmoured: 10', 'Mole kin: +3 against bog lurkers, counted at the table', 'Mole kin: −2 in deep water, counted at the table']);
    expect(acAtTimesLines(null, worked)).toEqual([
      { number: '13', words: 'against bog lurkers' },
      { number: '8', words: 'in deep water' },
    ]);
  });

  // Purpose 2.
  it('counts the part that always holds', () => {
    const worked = acOf([1, { value: -2, when: 'in deep water' }]);
    expect(worked.value).toBe(11);
    expect(worked.lines).toContain('Mole kin: +1');
    expect(acAtTimesLines(null, worked)).toEqual([{ number: '9', words: 'in deep water' }]);
  });

  // Purpose 3.
  it('adds up one situation from the class and from a trait', () => {
    const worked = acOf(undefined, [{ value: 1, when: 'in the dark' }, { value: 4, when: 'against bog lurkers' }], 'owl-eye');
    expect(worked.value).toBe(12);
    expect(acAtTimesLines(null, worked)).toEqual([
      { number: '14', words: 'in the dark' },
      { number: '16', words: 'against bog lurkers' },
    ]);
  });

  // Purpose 4.
  it('passes over a part it cannot read or that gives nothing', () => {
    const worked = acOf(['two', 0, null, { when: 'in the dark' }, 1]);
    expect(worked.value).toBe(11);
    expect(worked.lines).toEqual(['Unarmoured: 10', 'Mole kin: +1']);
    expect(acOf([]).value).toBe(10);
  });
});
