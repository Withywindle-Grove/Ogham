// What a sent-back character's review marks and still asks for (#672; rulings creation-672 sb-1, sb-3, sb-5). Every name
// is invented.
import { describe, expect, it } from 'vitest';
import type { FieldDefinition } from '../modules/characters/fields.ts';
import { changedSections, MARKED_HERE, sentBackReview } from './sentBackReview.ts';

const field = (key: string, fill: string | null = null): FieldDefinition => ({ id: key, campaignId: 'c', key, label: key, type: 'text', choices: [], group: '', order: 0, showOnCard: false, hidden: false, fill, required: false, from: null }) as FieldDefinition;
const FIELDS = [field('motto'), field('saveMire', 'saves.mire'), field('LORE')];

describe('changedSections: what changed since the GM sent it back', () => {
  const changed = (was: Record<string, unknown>, now: Record<string, unknown>) => [...changedSections({ was, now }, FIELDS)].sort();

  // Purpose: each thing of the row and of the creation record belongs to the GM's section that shows it.
  it('names the section of each column and of each part of the creation record', () => {
    expect(changed({ name: 'Tam' }, { name: 'Tamsin' })).toEqual(['who']);
    expect(changed({ hp_max: null }, { hp_max: 4 })).toEqual(['hp']);
    expect(changed({ backstory: '' }, { backstory: 'A ferry.' })).toEqual(['story']);
    expect(changed({ creation: { scores: { LORE: 9 } } }, { creation: { scores: { LORE: 12 } } })).toEqual(['scores']);
    expect(changed({ creation: { startingMoney: 10 } }, { creation: { startingMoney: 20 } })).toEqual(['money']);
    expect(changed({ creation: {} }, { creation: { bought: [{ id: 'lamp' }] } })).toEqual(['gear', 'money']);
    expect(changed({ fields: { motto: 'a' } }, { fields: { motto: 'b' } })).toEqual(['details']);
  });

  // Purpose: a figure that the rules fill, and a score's own field, follow another change: they do not answer "Details".
  it('a figure the rules fill, and a score, is no change of Details', () => {
    const creation = { scores: { LORE: 9 } };
    expect(changed({ creation, fields: { saveMire: 11, LORE: 9 } }, { creation, fields: { saveMire: 10, LORE: 12 } })).toEqual([]);
  });

  // Purpose: what holds the same value is no change, and nothing in the log is none.
  it('the same value again, or nothing at all, is no change', () => {
    expect(changed({ name: 'Tam', creation: { scores: { LORE: 9 } } }, { name: 'Tam', creation: { scores: { LORE: 9 } } })).toEqual([]);
    expect(changed({}, {})).toEqual([]);
  });
});

describe('sentBackReview: the marks and what is still to do', () => {
  const PARTS = [
    { id: 'class', title: 'Class' },
    { id: 'who', title: 'Who they are' },
    { id: 'languages', title: 'Languages' },
    { id: 'trait:omens', title: 'Birth omens' },
    { id: 'gear', title: 'Gear' },
  ];
  const review = (over: Partial<Parameters<typeof sentBackReview>[0]> = {}) => sentBackReview({ parts: PARTS, checks: [], ticked: [], changed: new Set(), hpAsked: false, whoHoldsFields: false, ...over });
  const marks = (ticked: string[], whoHoldsFields = false) => review({ ticked, whoHoldsFields }).parts.filter((p) => 'flagged' in p).map((p) => p.id);

  // Purpose: the GM's sections are fewer than creation's cards; each marks the cards that hold it.
  it('marks the cards that hold each ticked section', () => {
    expect(marks(['story'])).toEqual(['who']);
    expect(marks(['hp'])).toEqual(['who']);
    expect(marks(['who'])).toEqual(['class', 'who']);
    expect(marks(['money'])).toEqual(['gear']);
    expect(marks(['details'])).toEqual(['languages', 'trait:omens']);
    expect(marks(['details'], true)).toEqual(['who', 'languages', 'trait:omens']);
    expect(review({ ticked: ['story', 'hp'] }).marked).toBe(1);
    expect(review({ ticked: ['story'] }).parts[1]).toEqual({ id: 'who', title: 'Who they are', flagged: MARKED_HERE });
  });

  // Purpose (sb-3): a change takes the line out of the pop-up, and leaves the mark.
  it('a changed part keeps its mark and is no longer to do', () => {
    expect(review({ ticked: ['story'] }).todo).toEqual([{ text: 'Backstory: your GM asks for a change.', fix: { step: 'who', title: 'Who they are' } }]);
    const done = review({ ticked: ['story'], changed: new Set(['story']) });
    expect(done.todo).toEqual([]);
    expect(done.marked).toBe(1);
  });

  // Purpose: a name, a required field and a patron hold the send back, as today; another step's check is only named, with
  // its step to open; the hit points are asked for once, in the GM's words.
  it('only Who they are and the patron hold it back; the rest can be resent', () => {
    const built = review({ hpAsked: true, checks: [{ step: 'omens', problem: 'Pick 1 more.' }, { step: 'who', problem: 'Type the hit points you rolled.', hitPoints: true }] });
    expect(built.problem).toBeNull();
    expect(built.todo).toEqual([
      { text: 'Hit points: the GM asked you to roll again.', fix: { step: 'who', title: 'Who they are' } },
      { text: 'Birth omens: Pick 1 more.', fix: { step: 'omens', title: 'Birth omens' } },
    ]);
    expect(review({ checks: [{ step: 'who', problem: 'Give your character a name.' }] }).problem).toEqual({ step: 'who', message: 'Give your character a name.' });
    expect(review({ checks: [{ step: 'patron', problem: 'Pick a patron.' }] }).problem).toEqual({ step: 'patron', message: 'Pick a patron.' });
  });

  // Purpose: a ticked section with no card of its own is still named, without a Fix that opens nothing.
  it('a section with no card is named without a Fix', () => {
    expect(review({ ticked: ['scores'] }).todo).toEqual([{ text: 'Scores: your GM asks for a change.', fix: null }]);
  });
});
