// A place's hazards as the pack writes them (07, Locations: `hazards`; DT5 of docs/specs/dungeon-turn.md): the reader the
// trap card and "Hidden here" use. Invented places only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { readHazards } from './hazards.ts';

describe('readHazards', () => {
  // Purpose: a hazard keeps its name, look, trigger, effect and page, and gains its chance (the checks' chance format)
  // and whom it falls on ("first", the front of the marching order) when the pack gives them.
  it('reads a trap with a chance and "on"', () => {
    const [hazard] = readHazards({
      hazards: [{ name: 'Sinking flagstone', appearance: 'One flagstone sits low', trigger: 'Stepped on', effect: 'Mud floods in', chance: { die: 'd6', on: [1, 2] }, on: 'first', source: 'p. 4' }],
    });
    expect(hazard).toEqual({
      name: 'Sinking flagstone',
      appearance: 'One flagstone sits low',
      trigger: 'Stepped on',
      effect: 'Mud floods in',
      chance: { die: 'd6', on: [1, 2] },
      on: 'first',
      source: 'p. 4',
    });
  });

  // Purpose: a hazard with no chance or "on" reads as before (none of either); a chance in bare faces keeps no die;
  // an "on" the app doesn't know, or a chance it can't read, is none rather than a guess.
  it('reads none for a missing or unreadable chance and "on"', () => {
    const found = readHazards({
      hazards: [
        { name: 'Loose beam', trigger: 'Touched' },
        { name: 'Reed snare', chance: [1], on: 'last' },
        { name: 'Odd pit', chance: { die: 'd6', on: 'one' }, on: 7 },
        { name: 'Bare pit', chance: [] },
      ],
    });
    expect(found.map((h) => [h.name, h.chance, h.on])).toEqual([
      ['Loose beam', null, null],
      ['Reed snare', { die: null, on: [1] }, null],
      ['Odd pit', null, null],
      ['Bare pit', null, null],
    ]);
  });

  // Purpose: nothing a pack writes makes the reader fail: no list, entries that aren't objects, and an entry with
  // nothing to name it are left out; a nameless hazard with words is named by its trigger.
  it('is forgiving of what it cannot read', () => {
    expect(readHazards({})).toEqual([]);
    expect(readHazards({ hazards: 'a pit' })).toEqual([]);
    const found = readHazards({ hazards: [7, null, {}, { trigger: 'Opened', effect: 'Gas' }] });
    expect(found.map((h) => h.name)).toEqual(['Opened']);
  });
});
