// A pick's second choice (07 `entries[].choose`, 11 G-207; #2107) in the sheet's field: how it is kept beside the pick,
// read back, named, and checked. Invented content only.
import { describe, expect, it } from 'vitest';
import type { FieldDefinition } from './fields.ts';
import {
  chooseLabel,
  nothingLeftToPick,
  pickedTraitEntries,
  tapTraitPick,
  traitChoicesProblem,
  traitListsOf,
  traitLookup,
  traitPicksOf,
  traitSteps,
  traitValues,
  withoutTake,
  type TraitPick,
} from './traitLists.ts';
import { typedEntries } from './typedEntries.ts';

const field = (more: Partial<FieldDefinition> = {}): FieldDefinition => ({ id: 'tricks', campaignId: 'c1', key: 'tricks', label: 'Tricks', type: 'list', choices: [], group: '', order: 0, showOnCard: false, hidden: false, fill: null, required: false, from: 'lamp-tricks', ...more });
const foe = { label: 'Kind of foe', free: true };
const lists = (more: Record<string, unknown> = {}) =>
  traitListsOf([
    {
      kind: 'traitList',
      packEntryId: 'lamp-tricks',
      name: 'Lamp tricks',
      data: {
        rolls: 3,
        entries: [
          { id: 'bane', name: 'Bane', choose: foe },
          { id: 'old-bane', name: 'Bane (old)', choose: foe },
          { id: 'heron', name: 'Grey heron' },
          { id: 'blade', name: 'Favoured blade', choose: { label: 'Weapon type', from: 'weaponTypes' } },
        ],
        ...more,
      },
    },
  ]);
const step = (more?: Record<string, unknown>) => traitSteps([field()], lists(more))[0]!;
/** The same list on a per-race text field, which keeps the entries' names. */
const byName = () => traitSteps([field({ type: 'text', from: null })], lists(), { layout: new Map([['tricks', { from: 'lamp-{race}', option: '' }]]), raceId: 'tricks' })[0]!;
const bane = (choice?: string): TraitPick => ({ entryId: 'bane', ...(choice === undefined ? {} : { choice }) });

describe('a second choice in the field', () => {
  // Purpose: what is saved reads back as the same picks, by id and by name: with brackets and a dash in the choice, and
  // for a pick with no choice yet.
  it('reads back as it was picked', () => {
    const picks: TraitPick[] = [bane('bog lurkers (grey) — all'), bane('marsh wights'), { entryId: 'heron' }, bane()];
    expect(traitValues(step(), picks)).toBe('bane (bog lurkers (grey) — all); bane (marsh wights); heron; bane');
    expect(traitPicksOf(step(), traitValues(step(), picks))).toEqual(picks);
    expect(byName().keeps).toBe('name');
    expect(traitPicksOf(byName(), traitValues(byName(), picks))).toEqual(picks);
  });

  // Purpose: spaces round a typed choice are not kept, and one of spaces alone is none.
  it('keeps no spaces round a choice', () => {
    expect(traitValues(step(), [bane('  eels '), bane('   ')])).toBe('bane (eels); bane');
  });

  // Purpose: of two entries whose names start alike, the longer one that fits is meant.
  it('reads the longest name that fits', () => {
    expect(traitPicksOf(byName(), 'Bane (old) (eels)')).toEqual([{ entryId: 'old-bane', choice: 'eels' }]);
    expect(traitPicksOf(byName(), 'Bane (old)')).toEqual([{ entryId: 'old-bane' }]);
  });

  // Purpose: a typed Other… with brackets stays typed when the entry of that name asks no second choice.
  it('leaves a typed Other… with brackets alone', () => {
    const typed: TraitPick[] = [{ other: 'Grey heron (one leg)', note: '' }];
    expect(traitPicksOf(step(), 'Grey heron (one leg)')).toEqual(typed);
  });

  // Purpose: a pick saved with its choice is still the entry after the pack stops asking the choice.
  it('finds the entry when the pack no longer asks', () => {
    const now = step({ entries: [{ id: 'bane', name: 'Bane' }] });
    expect(traitPicksOf(now, 'bane (eels); bane (toads)')).toEqual([bane('eels'), bane('toads')]);
  });

  // Purpose: every reader finds the entry: its effects count once, and the GM is offered no "typed" entry for it.
  it('is the same entry to the readers of the field', () => {
    const values = { tricks: 'bane (eels); bane (toads)' };
    expect(pickedTraitEntries([step()], values).map((p) => p.entry.id)).toEqual(['bane']);
    expect(typedEntries({ fields: values, languagesField: null, languagePlan: null, traitSteps: [step()] })).toEqual([]);
  });

  // Purpose: the sheet's words, for one pick and for several.
  it('is named with its choice', () => {
    const words = traitLookup(lists());
    expect(words(field(), 'bane (bog lurkers)')).toBe('Bane (bog lurkers)');
    expect(words(field(), 'bane (bog lurkers); heron; bane (marsh wights)')).toBe('Bane (bog lurkers), Grey heron, Bane (marsh wights)');
  });
});

describe('picking', () => {
  // Purpose: a second take keeps the first one's choice, and taking one off takes the last.
  it('keeps the first choice as takes come and go', () => {
    const list = step().list;
    const two = tapTraitPick(list, [bane('eels')], 'bane');
    expect(two).toEqual({ picks: [bane('eels'), bane()] });
    expect(withoutTake([bane('eels'), bane('toads')], 'bane')).toEqual([bane('eels')]);
  });

  // Purpose: each take's box has its own label; a single take has the pack's.
  it('labels the boxes', () => {
    const choose = { label: 'Kind of foe' };
    expect([chooseLabel(choose, 0, 1), chooseLabel(choose, 0, 2), chooseLabel(choose, 1, 2), chooseLabel(choose, 10, 11)]).toEqual(['Kind of foe', 'First kind of foe', 'Second kind of foe', 'Kind of foe 11']);
    expect(chooseLabel({ ...choose, label: 'NPC ally' }, 0, 2)).toBe('First NPC ally');
  });

  // Purpose: what stops Next, and what stops Decide later too: a missing choice may wait; a semicolon or a repeat may not,
  // in any capitals, among these picks or an earlier level's. Another entry may have the same choice.
  it('says what is wrong with the choices', () => {
    const list = step().list;
    expect(traitChoicesProblem(list, [bane('eels'), bane(' ')])).toBe('Type the kind of foe for Bane.');
    expect(traitChoicesProblem(list, [bane('eels'), bane()], { later: true })).toBeNull();
    expect(traitChoicesProblem(list, [bane(), bane()], { later: true })).toBeNull();
    expect(traitChoicesProblem(list, [bane('eels; toads')], { later: true })).toBe("Kind of foe can't hold a semicolon. Use a comma instead.");
    expect(traitChoicesProblem(list, [bane('eels'), bane('Eels ')], { later: true })).toBe('You have Eels already.');
    expect(traitChoicesProblem(list, [bane('eels')], { held: [bane('Eels')] })).toBe('You have eels already.');
    expect(traitChoicesProblem(list, [bane('eels'), { entryId: 'old-bane', choice: 'eels' }, { entryId: 'heron' }])).toBeNull();
  });

  // Purpose: a choice from a list of the pack is not asked yet, so it stops nothing.
  it('asks nothing for a choice that only names a list', () => {
    expect(traitChoicesProblem(step().list, [{ entryId: 'blade' }])).toBeNull();
  });

  // Purpose: a list with set levels stays on To finish while a pick lacks its choice, and leaves it once made.
  it('keeps the list on To finish until the choice is made', () => {
    const levels = { atLevels: [1, 4], forClasses: ['lantern-warden'] };
    const all = lists(levels);
    const steps = traitSteps([field()], all, { taker: { classIds: ['lantern-warden'], level: 4 } });
    const left = (tricks: string) => !nothingLeftToPick('lamp-tricks', all, steps, { tricks });
    expect([left('bane; bane (eels)'), left('bane (toads); bane (eels)')]).toEqual([true, false]);
  });
});
