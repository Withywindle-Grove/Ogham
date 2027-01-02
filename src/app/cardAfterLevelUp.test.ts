// The card on Your characters after a level up (#2801): a sheet field that the GM put on the cards shows what the sheet
// shows. Creation saves the rules' figures in the fields, so a saved save, skill or title must not stand still. Purposes:
//   1. A save, a skill and the title that creation saved follow the level, with the bonuses and the words of the sheet.
//   2. One that a person typed, with its mark, stays.
//   3. The card and Edit, which shows the sheet's figure, say the same.
//   4. A character with no class keeps its figures, and a field that is not on the card, or is hidden, is never said.
// Every name and number is invented (hard rule 2).
import { describe, expect, it } from 'vitest';
import type { SheetCharacter } from '../core/characterSheet.ts';
import { fieldSummary, type FieldDefinition } from '../modules/characters/fields.ts';
import { entryOf, settingOfEntries } from '../testing/settingFixture.ts';
import { cardValues, sheetDetailRows } from './sheetDetails.ts';

const warden = {
  id: 'lantern-warden',
  name: 'Lantern Warden',
  levelTitles: ['Wick', 'Lamp', 'Beacon'],
  saveBonus: { bonus: 1, saves: ['M'] },
  skills: { names: { hark: 'Hark' }, byLevel: [{ level: 1, hark: 2 }, { level: 3, hark: 3 }] },
  progression: [
    { level: 1, saves: { M: 14, R: 13 } },
    { level: 3, saves: { M: 12, R: 11 } },
  ],
};
const setting = settingOfEntries([
  entryOf('rulesSet', { id: 'fen-rules', rolls: { save: { die: 'd20', pass: 'atOrOver' } }, saveCategories: [{ key: 'M', name: 'Mire' }, { key: 'R', name: 'Rot' }] }),
  entryOf('hook', { id: 'fen-level', kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['saves', 'skills', 'title'] }),
  entryOf('class', warden),
]);

const field = (key: string, label: string, fill: string, type: 'text' | 'number', over: Partial<FieldDefinition> = {}): FieldDefinition => ({ id: key, campaignId: 'c', key, label, type, choices: [], group: 'Figures', order: 0, showOnCard: true, hidden: false, fill, required: false, from: null, ...over });
const RANK = field('rank', 'Title', 'title', 'text');
const DEFS = [field('mire', 'Mire', 'saves.M', 'number'), field('rot', 'Rot', 'saves.R', 'number'), RANK, field('hark', 'Hark', 'skills.hark', 'number')];
/** What creation saved at level 1. */
const MADE = { mire: 14, rot: 13, rank: 'Wick', hark: 2 };

const character = (over: Partial<SheetCharacter> = {}) =>
  ({ id: 'a', name: 'Wren', backstory: '', level: 3, fields: MADE, creation: null, classRef: 'lantern-warden', raceRef: null, editedFields: [], ...over }) as unknown as SheetCharacter;
const card = (who: SheetCharacter, defs = DEFS) => fieldSummary(defs, cardValues(setting, who, defs), { onlyCard: true });
/** The sheet's words for the same fields, as Edit's rows have them. */
const sheet = (who: SheetCharacter) => {
  const rows = sheetDetailRows({ character: who, fieldDefs: DEFS, setting, worn: [], acOverride: null, seesHidden: false, speedLoad: null }, null);
  return DEFS.map((f) => `${f.label} ${rows.find((r) => r.id === f.key)!.value}`).join(', ');
};

describe('the card after a level up (#2801)', () => {
  // Purposes 1 and 3: each field is its level-3 figure, not creation's.
  it('shows the save, the title and the skill of the level, as the sheet does', () => {
    // Mire: 12 at level 3, less the class's bonus of 1.
    expect(card(character())).toBe('Mire 11, Rot 11, Title Beacon, Hark 3');
    expect(card(character())).toBe(sheet(character()));
  });

  // Purposes 2 and 3: a typed value has its mark, and stays at every level; the field beside it follows.
  it.each([
    ['a save', 'rot', 7, /Rot 7/, /Title Beacon/],
    ['the title', 'rank', 'Marsh-born', /Title Marsh-born/, /Rot 11/],
  ])('keeps %s that a person typed', (_name, key, value, kept, follows) => {
    const who = character({ fields: { ...MADE, [key]: value }, editedFields: [key] });
    expect(card(who)).toMatch(kept);
    expect(card(who)).toMatch(follows);
    expect(card(who)).toBe(sheet(who));
  });

  // Purpose 4.
  it('leaves a character with no class as saved, and says no field that is hidden or not on the card', () => {
    expect(card(character({ classRef: null }))).toBe('Mire 14, Rot 13, Title Wick, Hark 2');
    const defs = [field('mire', 'Mire', 'saves.M', 'number', { hidden: true }), field('rot', 'Rot', 'saves.R', 'number', { showOnCard: false }), RANK];
    expect(card(character(), defs)).toBe('Title Beacon');
  });
});
