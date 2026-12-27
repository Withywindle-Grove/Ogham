// Conditions for things (PKT3 of docs/specs/pack-tab.md, #1868). Invented conditions only.
import { describe, expect, it } from 'vitest';
import { effectLines, effectsOnThing, offeredThingConditions, readThingMarks, thingConditionsOf, valueFactor } from './thingConditions.ts';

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

  // Purpose: the list offers neither one switched off nor one with a part kept for the GM, however the pack says it; an
  // empty `gmOnly` keeps nothing.
  it('offers the ones switched on that keep nothing for the GM', () => {
    const item = { appliesTo: 'item' };
    const all = [
      condition('bent', { ...item, name: 'Bent' }),
      condition('dull', { ...item, name: 'Dull', gmOnly: [] }),
      condition('hexed', { ...item, name: 'Hexed', gmOnly: ['notes'] }),
      condition('sworn', { ...item, name: 'Sworn', gmOnly: true }),
      condition('rusty', { ...item, name: 'Rusty' }, 'wear=on'),
    ];
    expect(offeredThingConditions(all).map((c) => c.id)).toEqual(['bent', 'dull']);
  });

  // Purpose: the conditions stored on a thing are read in their order, each as the pack's or a person's; anything else
  // (a line read before the column was there, a mark of another shape) is none.
  it('reads the conditions stored on a thing', () => {
    expect(readThingMarks([{ id: 'bent', name: 'Bent' }, { id: 'x1', custom: true, name: 'Damp', words: 'Drips.' }, { id: 'x2', custom: true, name: 'Torn' }, { id: 7, name: 'No' }, 'Bent', null])).toEqual([
      { kind: 'pack', id: 'bent', name: 'Bent' },
      { kind: 'custom', id: 'x1', name: 'Damp', words: 'Drips.' },
      { kind: 'custom', id: 'x2', name: 'Torn', words: '' },
    ]);
    expect([undefined, null, {}, 'Bent'].map(readThingMarks)).toEqual([[], [], [], []]);
  });

  // Purpose: a thing's conditions change its figures in the order they were put on, one switched off too, by the pack's
  // name of today; a person's own without effects (one with a pack condition's id too), one with no effects and one whose pack was taken
  // off change nothing.
  it('gives what the conditions on a thing do', () => {
    const all = thingConditionsOf([
      condition('bent', { name: 'Bent', appliesTo: 'item', effects: { attack: -1 } }),
      condition('wet', { name: 'Waterlogged', appliesTo: 'item', effects: { halfDamage: true } }, 'wear=none'),
      condition('scuffed', { name: 'Scuffed', appliesTo: 'item' }),
    ]);
    const marks = readThingMarks([{ id: 'wet', name: 'Wet' }, { id: 'scuffed', name: 'Scuffed' }, { id: 'gone', name: 'Gone' }, { id: 'bent', custom: true, name: 'Bent', words: '' }, { id: 'bent', name: 'Bent' }]);
    expect(effectsOnThing(marks, all)).toEqual([
      { name: 'Waterlogged', attack: 0, damage: 0, ac: 0, halfDamage: true, minDamage: null },
      { name: 'Bent', attack: -1, damage: 0, ac: 0, halfDamage: false, minDamage: null },
    ]);
    expect(effectsOnThing(undefined, all)).toEqual([]);
  });

  // Purpose (#2229): a person's own does what it was given; an effect of another shape or past its limit does nothing by
  // itself and takes no other with it; one with none reads as one stored before there were effects.
  it('reads the effects a person gave, each by itself', () => {
    const own = (effects: unknown) => readThingMarks([{ id: 'x1', custom: true, name: 'Keen', words: '', effects }]);
    const bare = [{ kind: 'custom', id: 'x1', name: 'Keen', words: '' }];
    expect(own({ attack: 2, value: 3 })).toEqual([{ ...bare[0], effects: { attack: 2, damage: 0, ac: 0, weight: 0, value: 3 } }]);
    expect(own({ attack: 2.5, damage: 100, ac: '1', weight: 4, value: 0 })).toEqual([{ ...bare[0], effects: { attack: 0, damage: 0, ac: 0, weight: 4, value: 1 } }]);
    for (const nothing of [undefined, null, {}, 'much', { attack: 0, value: 1 }]) expect(own(nothing)).toEqual(bare);
    expect(effectsOnThing(own({ attack: 2, value: 3 }), [])).toEqual([{ name: 'Keen', attack: 2, damage: 0, ac: 0, halfDamage: false, minDamage: null }]);
    expect(effectsOnThing(own({ weight: 4 }), [])).toEqual([]);
  });

  // Purpose (#2229): the lines that name what changes a weight or a value, and the factors of two multiplied.
  it('names what changes the weight and the value', () => {
    const marks = readThingMarks([{ id: 'a', custom: true, name: 'Gilt', words: '', effects: { value: 2, weight: -3 } }, { id: 'b', custom: true, name: 'Rare', words: '', effects: { value: 5 } }, { id: 'bent', name: 'Bent' }]);
    expect(effectLines(marks, 'weight')).toEqual([{ label: 'Gilt', value: '−3' }]);
    expect(effectLines(marks, 'value')).toEqual([{ label: 'Gilt', value: '×2' }, { label: 'Rare', value: '×5' }]);
    expect([valueFactor(marks), valueFactor(undefined)]).toEqual([10, 1]);
  });

  // Purpose: one whose option is switched off is marked, so a thing that has it keeps it and no list offers it.
  it('marks one whose option is off', () => {
    expect(thingConditionsOf([condition('bent', { name: 'Bent', appliesTo: 'item' }, 'wear=none')])[0]?.off).toBe(true);
  });
});
