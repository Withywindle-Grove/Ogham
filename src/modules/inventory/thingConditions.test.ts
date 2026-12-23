// Conditions for things (PKT3 of docs/specs/pack-tab.md, #1868). Invented conditions only.
import { describe, expect, it } from 'vitest';
import { thingConditionsOf } from './thingConditions.ts';

const condition = (packEntryId: string, data: Record<string, unknown>, optionOff?: string) => ({ kind: 'condition', packEntryId, data, ...(optionOff ? { optionOff } : {}) });
const effectsOf = (effects: unknown) => thingConditionsOf([condition('bent', { name: 'Bent', appliesTo: 'item', effects })])[0]?.effects;

describe('the setting’s conditions for things', () => {
  // Purpose: only a condition marked for things is listed, by name; a character's, another kind and a nameless one are not.
  it('lists the ones for things, by name', () => {
    const all = thingConditionsOf([
      condition('rusty', { name: 'rusty', appliesTo: 'item' }),
      condition('weary', { name: 'Weary' }),
      condition('soaked', { name: 'Soaked', appliesTo: 'character' }),
      condition('blank', { appliesTo: 'item' }),
      { kind: 'item', packEntryId: 'rope', data: { name: 'Rope', appliesTo: 'item' } },
      condition('bent', { name: 'Bent', appliesTo: 'item' }),
    ]);
    expect(all.map((c) => c.id)).toEqual(['bent', 'rusty']);
  });

  // Purpose: each optional field is read as the pack writes it.
  it('reads its words, its way back, what follows it and what it does', () => {
    const data = { name: 'Bent', appliesTo: 'item', notes: 'Hits less.', endsWith: 'Straighten it', next: 'broken', stopsWorking: true, effects: { attack: -2, damage: -1, ac: 1, halfDamage: true, minDamage: 1 } };
    expect(thingConditionsOf([condition('bent', data)])).toEqual([
      { id: 'bent', name: 'Bent', note: 'Hits less.', endsWith: 'Straighten it', next: 'broken', stopsWorking: true, effects: { attack: -2, damage: -1, ac: 1, halfDamage: true, minDamage: 1 }, off: false },
    ]);
  });

  // Purpose: without the optional fields, or with ones of another shape, it changes nothing and stops nothing.
  it('reads a bare or badly written one as doing nothing', () => {
    const nothing = { note: null, endsWith: null, next: null, effects: null, stopsWorking: false, off: false };
    expect(thingConditionsOf([condition('dull', { name: 'Dull', appliesTo: 'item' })])).toEqual([{ id: 'dull', name: 'Dull', ...nothing }]);
    expect(thingConditionsOf([condition('dull', { name: 'Dull', appliesTo: 'item', endsWith: ' ', next: 3, effects: 'worse', stopsWorking: 'yes' })])).toEqual([{ id: 'dull', name: 'Dull', ...nothing }]);
  });

  // Purpose: one effect alone counts, a fraction or a word is left out, and a least damage of 0 is a figure.
  it('reads each effect by itself, in whole numbers', () => {
    expect(effectsOf({ damage: -1, attack: 1.5, ac: '2' })).toEqual({ attack: 0, damage: -1, ac: 0, halfDamage: false, minDamage: null });
    expect(effectsOf({ minDamage: 0 })).toEqual({ attack: 0, damage: 0, ac: 0, halfDamage: false, minDamage: 0 });
    expect(effectsOf({ minDamage: -1, halfDamage: 'yes' })).toBeNull();
    expect(effectsOf({})).toBeNull();
  });

  // Purpose: one whose option is switched off is marked, so a thing that has it keeps it and no list offers it.
  it('marks one whose option is off', () => {
    expect(thingConditionsOf([condition('bent', { name: 'Bent', appliesTo: 'item' }, 'wear=none')])[0]?.off).toBe(true);
  });
});
