// A trait list with set levels (07 `atLevels` with `forClasses`, ZS-F5; #2102): the steps a character takes, by class and
// level. Invented content only.
import { describe, expect, it } from 'vitest';
import type { FieldDefinition } from './fields.ts';
import { redoRecord } from './redo.ts';
import { addTraitOther, traitListsOf, traitLookup, traitSteps, withoutTraitGrants, withTraitStepsOf } from './traitLists.ts';
import { typedEntries } from './typedEntries.ts';

const field: FieldDefinition = {
  id: 'tricks',
  campaignId: 'c1',
  key: 'tricks',
  label: 'Tricks',
  type: 'list',
  choices: [],
  group: '',
  order: 0,
  showOnCard: false,
  hidden: false,
  fill: null,
  required: false,
  from: 'lamp-tricks',
};
const lampTricks = (more: Record<string, unknown>) => traitListsOf([{ kind: 'traitList', packEntryId: 'lamp-tricks', name: 'Lamp tricks', data: { entries: [{ id: 'long-wick', name: 'Long wick' }], ...more } }]);

/** How many picks the list asks this character for: null when it makes no step. */
const picksAt = (more: Record<string, unknown>, taker?: { classIds: string[]; level: number }) => traitSteps([field], lampTricks(more), taker ? { taker } : {})[0]?.list.rolls ?? null;
const warden = (level: number) => ({ classIds: ['lantern-warden'], level });
const levels = { atLevels: [8, 1, 4], forClasses: ['lantern-warden'] };

describe('a trait list with set levels', () => {
  // Purpose: one pick for each listed level at or below the character's, the level itself included, in any order written.
  it('asks for a pick for each listed level reached', () => {
    expect([1, 3, 4, 7, 8, 14].map((level) => picksAt(levels, warden(level)))).toEqual([1, 1, 2, 2, 3, 3]);
  });

  // Purpose: no step below the first listed level.
  it('makes no step before its first level', () => {
    expect(picksAt({ ...levels, atLevels: [4, 8] }, warden(3))).toBeNull();
  });

  // Purpose: only the classes named take it, by any id the class goes by (a renamed class's old id); a list that names
  // none is for every class, as level-up reads it.
  it('is for the classes it names', () => {
    expect(picksAt(levels, { classIds: ['reed-smith'], level: 5 })).toBeNull();
    expect(picksAt(levels, { classIds: ['fen-warden', 'lantern-warden'], level: 5 })).toBe(2);
    expect(picksAt({ atLevels: [1, 4] }, { classIds: ['reed-smith'], level: 5 })).toBe(2);
  });

  // Purpose: `rolls` is a count at creation; on a list with set levels the levels count, not `rolls`.
  it('counts its levels, not its rolls', () => {
    expect(picksAt({ ...levels, rolls: 3 }, warden(5))).toBe(2);
  });

  // Purpose: a list without levels, or with levels the app cannot read, asks as before, whatever the class or level.
  it('leaves a list without levels as it was', () => {
    expect(picksAt({}, warden(5))).toBe(1);
    expect(picksAt({ rolls: 2, forClasses: ['reed-smith'] }, warden(5))).toBe(2);
    expect(picksAt({ atLevels: ['one'], forClasses: ['reed-smith'] }, warden(5))).toBe(1);
  });

  // Purpose: with no character given (the sheet reading what was picked) the list is there for everyone.
  it('makes its step when no class and level are given', () => {
    expect(picksAt(levels)).toBe(1);
  });

  // Purpose: two typed Other… picks read as two wherever the field is read, also with no character given: the GM is
  // offered each for the homebrew, never the two joined, and the sheet names both.
  it('reads two typed picks as two', () => {
    const list = lampTricks(levels);
    const fields = { tricks: 'Mist-walker; Bog-ear — hears the mud' };
    const typed = typedEntries({ fields, languagesField: null, languagePlan: null, traitSteps: traitSteps([field], list) });
    expect(typed.map((t) => [t.name, 'note' in t ? t.note : ''])).toEqual([['Mist-walker', ''], ['Bog-ear', 'hears the mud']]);
    expect(traitLookup(list)(field, 'Mist-walker; Bog-ear')).toBe('Mist-walker, Bog-ear');
  });

  // Purpose: the field joins its picks with a semicolon, so a typed name may not hold one, at one pick too: a later
  // level adds to it. A list without levels, picked once, still takes one.
  it('refuses a semicolon in a typed name', () => {
    expect(addTraitOther(lampTricks(levels)[0]!, [], 'Mist; walker', '')).toEqual({ problem: "A name or note can't hold a semicolon on this list. Use a comma instead." });
    expect(addTraitOther(lampTricks({})[0]!, [], 'Mist; walker', '')).toEqual({ picks: [{ other: 'Mist; walker', note: '' }] });
  });

  // Purpose: a cleared list's gear, coins and spell leave the record a later step writes whole; another list's stay.
  it('takes what a list granted off the creation record', () => {
    const record = { method: 'rolled', traitMoney: { 'lamp-tricks': 20, past: 5 }, traitGear: { 'lamp-tricks': [{ id: 'l1', qty: 1 }] }, traitSpells: { past: { entryId: 'e', spellId: 's', roll: 1 } } };
    expect(withoutTraitGrants(record, ['lamp-tricks'])).toEqual({ method: 'rolled', traitMoney: { past: 5 }, traitSpells: record.traitSpells });
    expect(withoutTraitGrants(record, [])).toEqual(record);
  });

  // Purpose: a race or class change clears the picks, so the coins they granted go too: the new class may not be asked
  // for the list at all, and could never replace them. A change of scores alone keeps them.
  it('takes the coins a list granted off on a race or class change', () => {
    const record = { traitMoney: { 'lamp-tricks': 20 }, startingMoney: 100 };
    const smith = { classRef: 'reed-smith', raceRef: null, method: null, rolled: {}, scores: {} };
    expect(redoRecord(record, smith, true).creation).toMatchObject({ startingMoney: 100 });
    expect(redoRecord(record, smith, true).creation).not.toHaveProperty('traitMoney');
    expect(redoRecord(record, smith, false).creation).toMatchObject({ traitMoney: { 'lamp-tricks': 20 } });
  });

  // Purpose: after a level changed, a list's step the level no longer gives goes, a new one comes in at its place, and
  // every other step stays, also one the level leaves empty (First spells says why, clo-17).
  it('sets the trait-list steps of a walk again', () => {
    expect(withTraitStepsOf(['gear'], ['spells', 'gear', 'trait:lamp-tricks'])).toEqual(['spells', 'gear']);
    expect(withTraitStepsOf(['gear', 'trait:lamp-tricks', 'details'], ['gear', 'details'])).toEqual(['gear', 'trait:lamp-tricks', 'details']);
    expect(withTraitStepsOf(['trait:lamp-tricks', 'trait:past'], ['trait:past'])).toEqual(['trait:lamp-tricks', 'trait:past']);
    expect(withTraitStepsOf(['trait:lamp-tricks'], [])).toEqual(['trait:lamp-tricks']);
  });

  // Purpose: the field still keeps the entry's id, as on a list without levels.
  it('keeps the id in a list field', () => {
    expect(traitSteps([field], lampTricks(levels), { taker: warden(5) })[0]?.keeps).toBe('id');
  });
});
