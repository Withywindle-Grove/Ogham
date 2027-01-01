// The attack figure and the hit dice after a level up (#2629): creation saves the class's figure in the sheet's field, and
// that saved figure must not stand still, nor read as set by hand. Purposes, in plain words:
//   1. A figure that creation saved follows the class at the next level, and after several, with AC going up or down; the
//      pop-up never says "Set by hand" of it.
//   2. A figure that a person typed stays: one with its mark, one without a mark that the class gives neither at this level
//      nor at a lower one (typed before the mark was kept), and each of a Freeform character's.
//   3. Edit marks a typed one, and one left as the class gave it is not marked.
//   4. Edit and the printed sheet show the same figure as the sheet.
//   5. A hidden field, and one with no class behind it, keep their value.
// Every name and number is invented (hard rule 2).
import { describe, expect, it } from 'vitest';
import type { SheetCharacter } from '../core/characterSheet.ts';
import type { FieldDefinition } from '../modules/characters/fields.ts';
import { handEditMarks, handMarks } from '../modules/characters/movement.ts';
import { typedFigureOf } from '../modules/characters/savedFigures.ts';
import { attackFigures } from '../modules/characters/sheetCombat.ts';
import { entryOf, settingOfEntries } from '../testing/settingFixture.ts';
import { characterFigures } from './fromSetting.ts';
import { printedCharacter } from './printedCharacter.ts';
import { fieldChange, sheetDetailRows } from './sheetDetails.ts';

const style = { id: 'fen-armour-style', name: 'Armour and attacks', ruleKey: 'ac-style', default: 'ascending', choices: [{ id: 'descending-sum', name: 'Going down' }, { id: 'ascending', name: 'Going up' }] };
const warden = {
  id: 'lantern-warden',
  name: 'Lantern Warden',
  progression: [
    { level: 1, hitDice: '1d8', attackBonus: 1, thac0: 19 },
    { level: 2, hitDice: '2d8', attackBonus: 2, thac0: 18 },
    { level: 5, hitDice: '5d8', attackBonus: 4, thac0: 16 },
    // A row with no attack: the class gives no figure from here.
    { level: 9, hitDice: '9d8' },
  ],
};
const hook = { id: 'fen-level', kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['attack', 'hitDice'] };
type Style = 'ascending' | 'descending-sum';
const settingWith = (way: Style) =>
  settingOfEntries([entryOf('rulesSet', { id: 'fen-rules', attack: { unarmouredAC: { descending: 9, ascending: 10 } } }), entryOf('option', style), entryOf('hook', hook), entryOf('class', warden)], { choices: { 'fen-armour-style': way } });

const field = (key: string, fill: string, type: 'text' | 'number'): FieldDefinition => ({ id: key, campaignId: 'c', key, label: key === 'strike' ? 'Attack' : 'Hit dice', type, choices: [], group: 'Fight', order: 0, showOnCard: false, hidden: false, fill, required: false, from: null });
const strike = field('strike', 'attack', 'number');
const dice = field('dice', 'hitDice', 'text');
const DEFS = [strike, dice];

interface Who {
  level: number;
  fields?: Record<string, unknown>;
  edited?: string[];
  way?: Style;
  creation?: unknown;
  classRef?: string | null;
  defs?: FieldDefinition[];
}
const characterOf = (who: Who) =>
  ({ id: 'a', name: 'Wren', backstory: '', notes: '', level: who.level, hpCurrent: 5, hpMax: 5, expertise: null, xp: null, spellBook: [], portraitAssetId: null, fields: who.fields ?? {}, creation: who.creation ?? null, classRef: who.classRef === undefined ? 'lantern-warden' : who.classRef, raceRef: null, editedFields: who.edited ?? [] }) as unknown as SheetCharacter & { fields: Record<string, unknown> };

/** The sheet's Attack figure, its pop-up's first row, and the Hit dice. */
function sheet(who: Who) {
  const setting = settingWith(who.way ?? 'ascending');
  const character = characterOf(who);
  const figures = characterFigures(setting, character, who.defs ?? DEFS);
  const attack = attackFigures({ filled: figures.filled, direction: figures.acDirectionStated, rulesSets: setting.rulesSets, chosenStyle: who.way ?? 'ascending', typed: typedFigureOf(strike, character.fields, figures.byRules), shortName: (k) => k, klassName: figures.className, level: who.level });
  return { attack: attack.value, first: attack.working[0]?.words, dice: figures.values.dice };
}

describe('the figures that creation saved (#2629)', () => {
  // Purpose 1.
  it.each<[string, Who, string, string]>([
    ['at the level it was made', { level: 1, fields: { strike: 1, dice: '1d8' } }, '+1', '1d8'],
    ['one level on', { level: 2, fields: { strike: 1, dice: '1d8' } }, '+2', '2d8'],
    ['several levels on', { level: 5, fields: { strike: 1, dice: '1d8' } }, '+4', '5d8'],
    ['saved as words', { level: 2, fields: { strike: '+1', dice: ' 1d8 ' } }, '+2', '2d8'],
    ['with armour class going down', { level: 5, way: 'descending-sum', fields: { strike: 19, dice: '1d8' } }, '16', '5d8'],
    ['saved before the campaign turned the armour class round', { level: 2, fields: { strike: 19 } }, '+2', '2d8'],
  ])('follow the class: %s', (_name, who, attack, hitDice) => {
    expect(sheet(who)).toEqual({ attack, first: `Lantern Warden at level ${who.level}`, dice: hitDice });
  });

  // Purpose 2.
  it.each<[string, Who, string, string]>([
    ['with its mark, though the class gives it at a lower level', { level: 5, fields: { strike: 2, dice: '2d8' }, edited: ['strike', 'dice'] }, '2', '2d8'],
    ['with no mark, a figure the class never gives', { level: 2, fields: { strike: 7, dice: '2d8+3' } }, '7', '2d8+3'],
    ['with no mark, a figure the class gives only at a higher level', { level: 2, fields: { strike: 4, dice: '5d8' } }, '4', '5d8'],
    ['of a Freeform character', { level: 2, fields: { strike: 1, dice: '1d8' }, creation: { freeform: true } }, '1', '1d8'],
  ])('stay when a person typed them: %s', (_name, who, attack, hitDice) => {
    expect(sheet(who)).toEqual({ attack, first: 'Set by hand', dice: hitDice });
  });

  // Purpose 2: 0 is a figure, and an emptied box is none.
  it('keep a typed 0, and fill an emptied box again', () => {
    expect(sheet({ level: 2, fields: { strike: 0 }, edited: ['strike'] }).attack).toBe('0');
    expect(sheet({ level: 2, fields: { strike: '', dice: '' }, edited: ['strike', 'dice'] })).toEqual({ attack: '+2', first: 'Lantern Warden at level 2', dice: '2d8' });
  });
});

describe('the mark of a typed attack or hit dice', () => {
  // Purpose 3.
  it('is set by Edit and by creation, and not for the figure the class gave', () => {
    for (const { fill } of DEFS) expect(handEditMarks(fill, false)).toEqual({ save: true, undo: false });
    expect(handMarks(DEFS, [], { strike: 3, dice: '1d8' }, { strike: 1, dice: '1d8' })).toEqual(['strike']);
    expect(handMarks(DEFS, [], { strike: '1', dice: '1d8' }, { strike: 1, dice: '1d8' })).toEqual([]);
    expect(handMarks(DEFS, ['strike'], { strike: '', dice: '1d8' }, { strike: 1, dice: '1d8' })).toEqual([]);
  });
});

describe('the other places that read it', () => {
  // Purpose 4.
  it.each<[string, Who, string, string]>([
    ['the class’s', { level: 2, fields: { strike: 1, dice: '1d8' } }, '+2', ''],
    ['a typed one', { level: 2, fields: { strike: 7, dice: '2d8+3' }, edited: ['strike', 'dice'] }, '7', '7'],
  ])('Edit and the paper show %s', (_name, who, shown, typed) => {
    const setting = settingWith('ascending');
    const character = characterOf(who);
    const row = sheetDetailRows({ character, fieldDefs: DEFS, setting, worn: [], acOverride: null, seesHidden: false, speedLoad: null }, null).find((r) => r.id === 'strike')!;
    expect([row.value, row.typed, row.given]).toEqual([shown, typed, 2]);
    const { figures } = printedCharacter({ character, fieldDefs: DEFS, company: '', setting, play: { prepared: [], spellsCast: {}, acOverride: null }, lines: [], mode: 'none', treasureSwitch: null, purse: null, litLineId: null, notes: [] });
    expect([figures.attack, figures.dice]).toEqual([shown, sheet(who).dice]);
  });

  // Purpose 3: Edit's box for a figure nobody typed is empty: saved as it stands, it gets no mark; a new figure gets one.
  it('Edit marks only what is changed', () => {
    const character = characterOf({ level: 2, fields: { strike: 1 } });
    const row = sheetDetailRows({ character, fieldDefs: DEFS, setting: settingWith('ascending'), worn: [], acOverride: null, seesHidden: false, speedLoad: null }, null).find((r) => r.id === 'strike')!;
    expect(fieldChange(character, row, '')).toEqual({ field: { key: 'strike', value: '' } });
    expect(fieldChange(character, row, '3')).toEqual({ field: { key: 'strike', value: '3', mark: true } });
  });

  // Purpose 5: with no figure from the class at this level, the saved one is all there is, and it stays.
  it('keep the saved figure where the class gives none', () => {
    expect(sheet({ level: 9, fields: { strike: 1, dice: '1d8' } })).toEqual({ attack: '1', first: 'Set by hand', dice: '9d8' });
  });

  // Purpose 5.
  it('leave a hidden field and a character with no class as saved', () => {
    const values = (who: Who) => characterFigures(settingWith('ascending'), characterOf(who), who.defs ?? DEFS).values.strike;
    expect(values({ level: 2, fields: { strike: 1 }, defs: [{ ...strike, hidden: true }] })).toBe(1);
    expect(values({ level: 2, fields: { strike: 1 }, classRef: null })).toBe(1);
  });
});
