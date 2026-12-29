// The pack checker on what a night does to an effect (#2462; scripts/pack-night-lengths.mjs). Invented packs.
import { describe, expect, it } from 'vitest';
import { formatNotes } from './pack-format.mjs';
import { nightLengthNotes } from './pack-night-lengths.mjs';

const rest = (over = {}) => ({ value: 1, unit: 'rest', ...over });
const dawn = { value: 1, unit: 'dawn' };
const condition = (duration, id = 'marsh-sight') => ({ id, name: 'Marsh sight', notes: 'Sees far', duration });

describe('what a night does to an effect, in the pack checker', () => {
  // Purpose: each place the field may stand is read with no note when it is written as 07 says, and a pack of today,
  // with no such field, gets none.
  it('says nothing of a pack that writes it as 07 says, or not at all', () => {
    const file = {
      conditions: [condition(rest()), condition(rest({ night: 'ends' })), condition(rest({ night: 'stays', text: 'No sleep ends it.' })), condition(dawn), condition({ roll: '1d6', unit: 'turn' }), condition('until the bell rings'), { id: 'plain' }],
      spells: [{ id: 'fen-ward', duration: { 'mere-walker': rest({ text: 'Until the caster rests.' }), 'reed-singer': dawn }, reversed: { name: 'Fen snare', duration: rest({ night: 'ends' }) } }],
      items: [{ id: 'lamp', grantsTempHp: { dice: '1d6', duration: rest({ night: 'ends' }) } }],
      rulesSets: [{ id: 'fen', exploration: { modes: [{ id: 'crawl', rest: { every: { value: 6, unit: 'turn' }, condition: 'weary', night: 'stays', text: 'No sleep ends it.' } }, { id: 'march', rest: null }] } }],
    };
    expect(nightLengthNotes(file)).toEqual([]);
  });

  // Purpose: a value the app does not read is named with the place it stands and what the app does instead.
  it('names a night that is neither, words that are none, and a night on another length', () => {
    const file = {
      conditions: [condition(rest({ night: 'maybe' }), 'a'), condition(rest({ text: '' }), 'b'), condition({ value: 3, unit: 'turn', night: 'ends' }, 'c')],
      spells: [{ id: 'd', duration: { 'mere-walker': rest({ night: true }) }, reversed: { duration: rest({ night: 1 }) } }],
      races: [{ id: 'e', abilities: [{ name: 'Moss hide', grantsTempHp: { formula: 'level', duration: rest({ night: 'no' }) } }] }],
      rulesSets: [{ id: 'fen', exploration: { modes: [{ id: 'crawl', rest: { night: 'never' } }] } }],
    };
    expect(nightLengthNotes(file).map((note) => note.split(':').slice(0, 2).join(':'))).toEqual([
      'conditions: "a", duration', 'conditions: "b", duration', 'conditions: "c", duration', 'spells: "d", duration, mere-walker', 'spells: "d", reversed.duration', 'races: "e", "Moss hide", grantsTempHp.duration', 'rulesSets: "fen", mode "crawl" rest',
    ]);
  });

  // Purpose: "until dawn" as plain words ends nothing, so the checker says how to write it; other words are left alone.
  it('says how to write until dawn', () => {
    expect(nightLengthNotes({ conditions: [condition('until dawn'), condition('Until the next dawn.'), condition('until dawn breaks the spell')] })).toHaveLength(2);
    expect(nightLengthNotes({ conditions: [condition('until dawn')] })[0]).toContain('{ "value": 1, "unit": "dawn" }');
  });

  // Purpose: the checker runs it, and bonus hit points may have such a length in place of words, by level too; another
  // length that is no words still has no timer.
  it('is part of the format checks, and lets bonus hit points have these lengths', () => {
    const notes = (duration) => formatNotes({ meta: { id: 'fen' }, items: [{ id: 'lamp', name: 'Lamp', grantsTempHp: { byLevel: [{ level: 1, dice: '1d4' }], duration } }, { id: 'oil', name: 'Oil', grantsTempHp: { dice: '1d4', duration } }] }).filter((note) => /grantsTempHp/.test(note));
    expect(notes(rest({ night: 'ends' }))).toEqual([]);
    expect(notes(dawn)).toEqual([]);
    expect(notes(rest({ night: 'maybe' }))).toHaveLength(2);
    expect(notes({ value: 3, unit: 'turn' })).toHaveLength(2);
  });
});
