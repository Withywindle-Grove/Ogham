// A row of a trait list that says to roll again ("Roll for two skills", 07 `instruction: true`; #2571). Invented content only.
//   Purpose: such a row is no result. Tapped, the list asks for its rolls in its place; what the field keeps in the end
//   is the results alone, and until they are made it keeps the row too, so "Decide later" loses nothing.
import { describe, expect, it } from 'vitest';
import type { FieldDefinition } from './fields.ts';
import { holdsSeveral, laterKeepsPicks, nothingLeftToPick, overPicked, pickedTraitEntries, picksToKeep, picksToOpen, rolledAgain, tapRollAgain, traitListsOf, traitPicksDue, traitPicksOf, type TraitPick, type TraitStep } from './traitLists.ts';

const crafts = (again: Record<string, unknown> = {}, data: Record<string, unknown> = {}) =>
  traitListsOf([
    {
      kind: 'traitList',
      packEntryId: 'mire-crafts',
      name: 'Mire crafts',
      data: {
        die: 'd4',
        entries: [
          { id: 'bell-founder', name: 'Bell founder', min: 1, max: 1 },
          { id: 'salt-boiler', name: 'Salt boiler', min: 2, max: 3 },
          { id: 'two-crafts', name: 'Roll for two crafts', min: 4, max: 4, instruction: true, ...again },
        ],
        ...data,
      },
    },
  ])[0]!;

const field: FieldDefinition = { id: 'craft', campaignId: 'c1', key: 'craft', label: 'Craft', type: 'list', choices: [], group: '', order: 0, showOnCard: false, hidden: false, fill: null, required: false, from: 'mire-crafts' };
const step = (list: ReturnType<typeof crafts>): TraitStep => ({ id: list.id, list, field, keeps: 'id' });

const bell: TraitPick = { entryId: 'bell-founder' };
const salt: TraitPick = { entryId: 'salt-boiler' };
const two: TraitPick = { entryId: 'two-crafts' };

describe('a row that says to roll again', () => {
  // Purpose: only `instruction: true` makes such a row.
  it('is read from the pack’s mark', () => {
    const asks = (again: Record<string, unknown>) => crafts(again).entries.map((e) => e.again);
    expect(asks({})).toEqual([undefined, undefined, true]);
    expect(asks({ instruction: 'yes' })).toEqual([undefined, undefined, undefined]);
  });

  // Purpose: tapped, it takes the place of the one result, and the list then asks for two.
  it('tapped, asks for its rolls in place of the result', () => {
    expect(tapRollAgain(crafts(), [bell], 'two-crafts')).toEqual({ picks: [two] });
    const now = rolledAgain(crafts(), [two]);
    expect(now.list.rolls).toBe(2);
    expect(now.made).toEqual([]);
  });

  // Purpose: on a list already rolled twice, the row stands for one of the two rolls, so three results are asked for;
  // with both rolls made it is refused as any third pick is, so no result is dropped without a word.
  it('on a list rolled twice, stands for one of the rolls', () => {
    const list = crafts({}, { rolls: 2 });
    expect(tapRollAgain(list, [bell], 'two-crafts')).toEqual({ picks: [two, bell] });
    expect(rolledAgain(list, [two, bell]).list.rolls).toBe(3);
    expect(tapRollAgain(list, [bell, salt], 'two-crafts')).toEqual({ problem: '2 of 2 picked: take one off to pick another.' });
  });

  // Purpose: where the results must differ, no more are asked than the list has, or the step could never be left.
  it('never asks for more than a list of different results has', () => {
    const list = crafts({}, { rolls: 2, distinct: true });
    expect(rolledAgain(list, [two, bell]).list.rolls).toBe(2);
  });

  // Purpose: tapped a second time, it asks no longer, and the first result stays.
  it('tapped again, asks no longer', () => {
    expect(tapRollAgain(crafts(), [two, salt, bell], 'two-crafts')).toEqual({ picks: [salt] });
  });

  // Purpose: the field never ends with the row as if it were a skill; half made, the row is kept so the rest is asked.
  it('is kept only until its rolls are made', () => {
    expect(picksToKeep(crafts(), [two, bell])).toEqual([two, bell]);
    expect(picksToKeep(crafts(), [two, bell, salt])).toEqual([bell, salt]);
    expect(laterKeepsPicks(crafts(), [two])).toBe(true);
  });

  // Purpose: two results saved that way open again with the row beside them, so with one taken off two are still asked.
  it('two results saved open again as two of two', () => {
    expect(picksToOpen(crafts(), [bell, salt])).toEqual([two, bell, salt]);
    expect(rolledAgain(crafts(), [two, bell]).list.rolls).toBe(2);
    expect(picksToOpen(crafts(), [bell])).toEqual([bell]);
    expect(picksToOpen(crafts(), [two, bell])).toEqual([two, bell]);
  });

  // Purpose: Edit offers a second pick only where the list can give one, and two typed names there read back as two.
  it('lets the field hold several', () => {
    expect(holdsSeveral(crafts())).toBe(true);
    expect(holdsSeveral(crafts({ instruction: false }))).toBe(false);
    expect(holdsSeveral(crafts({ instruction: false }, { rolls: 2 }))).toBe(true);
    expect(traitPicksOf(step(crafts()), 'Owl keeper; Frog caller')).toHaveLength(2);
  });

  // Purpose: the row, kept while its rolls are put off, grants nothing.
  it('is no entry whose powers count', () => {
    expect(pickedTraitEntries([step(crafts({ xpBonus: 5 }))], { craft: 'two-crafts; bell-founder' }).map((e) => e.entry.id)).toEqual(['bell-founder']);
  });

  // Purpose: on a list with set levels, the row put off stays on To finish until both rolls are made, and the two results
  // it gave are not too many when the level changes; a third is.
  it('on a list with set levels, is still to finish, and its two results are not too many', () => {
    const list = crafts({}, { levels: [{ level: 1, rolls: 1 }] });
    const steps = [step({ ...list, levels: list.levels ?? ([] as never) })];
    expect(nothingLeftToPick('mire-crafts', [steps[0]!.list], steps, { craft: 'two-crafts' })).toBe(false);
    expect(nothingLeftToPick('mire-crafts', [steps[0]!.list], steps, { craft: 'bell-founder; salt-boiler' })).toBe(true);
    expect(overPicked(steps, steps, { craft: 'bell-founder; salt-boiler' })).toEqual([]);
    expect(overPicked(steps, steps, { craft: 'bell-founder; salt-boiler; bell-founder' })).toHaveLength(1);
  });

  // Purpose: To finish counts the picks still owed: the row put off asks for its two, or for the one left of them.
  it('on a list with set levels, counts the two it asks for among the picks still owed', () => {
    const list = crafts();
    const steps = [step({ ...list, levels: { atLevels: [1], forClasses: [] } })];
    const owed = (craft: string) => traitPicksDue(steps, { craft }).map((due) => due.count);
    expect(owed('')).toEqual([1]);
    expect(owed('two-crafts')).toEqual([2]);
    expect(owed('two-crafts; bell-founder')).toEqual([1]);
    expect(owed('bell-founder; salt-boiler')).toEqual([]);
  });
});
