// #1912 (G-321): the pack checker's notes on a place's rule's `hits`. Every name is invented.
import { describe, expect, it } from 'vitest';
import { ruleHitNotes, ruleHitStackNotes } from './pack-rule-hits.mjs';
import { sceneFormatNotes } from './pack-scene-format.mjs';

const SOAKED = { id: 'soaked', name: 'Soaked', replaces: ['wet'] };
const pack = (hits, more = {}) => ({ meta: { id: 'reed-jetty' }, conditions: [SOAKED, { id: 'cracked', name: 'Cracked', appliesTo: 'item' }], locations: [{ id: 'jetty', rules: [{ id: 'slick-planks', name: 'Slick planks', hits }] }], ...more });
const AT = 'locations: "jetty": rule "slick-planks": hits';

describe('the checker on what a rule does', () => {
  // Purpose: a whole `hits`, one with parts left out, a renamed condition's old id and a rule with none get no note.
  it('says nothing about a hits the app reads whole', () => {
    for (const hits of [{ ask: 'Who slipped?', done: 'in the water', condition: 'soaked', damage: true }, { ask: 'Who slipped?' }, { condition: 'wet' }, { damage: false, ask: 'Who?' }, undefined, null])
      expect(ruleHitNotes(pack(hits))).toEqual([]);
  });

  // Purpose: each part the app can't read has a note of its own, which says what the app does without it.
  it('notes each part it can’t read, and a key it doesn’t know', () => {
    expect(ruleHitNotes(pack({ ask: 5, done: ' ', condition: ['soaked'], damage: '1d4', save: 'breath' }))).toEqual([
      `${AT}: ask should be words; the title is the rule’s name.`,
      `${AT}: done should be words; the button says the condition, or that they are hit.`,
      `${AT}: condition should be the id of a condition; none is put on.`,
      `${AT}: damage should be true or false; no hit points are asked for.`,
      `${AT}: "save" isn't one of its parts (ask, done, condition, damage); it is not read.`,
    ]);
  });

  // Purpose: a hits that is no object, an empty one, and a `done` with nothing to do are each named.
  it('notes a hits that does nothing', () => {
    expect(ruleHitNotes(pack('Who slipped?'))).toEqual([`${AT} should be { ask?, done?, condition?, damage? }; it is not read.`]);
    expect(ruleHitNotes(pack({}))).toEqual([`${AT} says nothing; leave it out.`]);
    expect(ruleHitNotes(pack({ done: 'in the water' }))).toEqual([`${AT}: done is not read without a condition or damage: the rule only logs who it caught, and the button says so.`]);
  });

  // Purpose: a condition the pack lacks is named, and so is one for things; a pack that requires another is told it may be there.
  it('notes a condition the pack does not have', () => {
    expect(ruleHitNotes(pack({ condition: 'frozen' }))).toEqual([`${AT}: condition names "frozen", which isn't a condition for characters in this pack; none is put on.`]);
    expect(ruleHitNotes(pack({ condition: 'cracked' }))).toHaveLength(1);
    expect(ruleHitNotes(pack({ condition: 'frozen' }, { meta: { requires: ['the-fen'] } }))[0]).toContain('(fine if a pack it requires has it)');
  });

  // Purpose: with a stack, the file's own check leaves the condition to the stack's, which looks in every pack of it.
  it('looks for the condition in every pack of a stack', () => {
    const jetty = pack({ condition: 'frozen' });
    expect(ruleHitNotes(jetty, { stacked: true })).toEqual([]);
    expect(ruleHitStackNotes([jetty, { conditions: [{ id: 'frozen', name: 'Frozen' }] }])).toEqual([]);
    expect(ruleHitStackNotes([jetty])).toEqual([`reed-jetty: ${AT}: condition names "frozen", which isn't a condition for characters in this stack; none is put on.`]);
  });

  // Purpose: pack:check prints these notes: they are in the list the checker reads.
  it('is among the new Scene’s notes', () => {
    expect(sceneFormatNotes(pack({ condition: 'frozen' }))).toContain(`${AT}: condition names "frozen", which isn't a condition for characters in this pack; none is put on.`);
  });
});
