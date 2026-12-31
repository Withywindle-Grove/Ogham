// A place's hazards as the pack writes them (07, Locations: `hazards`; DT5 of docs/specs/dungeon-turn.md): the reader the
// trap card and "Players still see" use. Invented places only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { readPackFile } from '../library/packMarkdown.ts';
import fixture from '../../../scripts/fixtures/pack-format-for-the-scene.fixture.json?raw';
import { readHazards } from './hazards.ts';

describe("a hazard's row (PF10 of spec pack-format-for-the-scene, #1653)", () => {
  // Purpose: the import keeps a hazard's `row` on the GM's place entry as the pack wrote it, right or wrong, and a
  // hazard with none gains none; the import says nothing about it (the Scene build reads it from there).
  it('is kept on the place entry as written, with no import note', () => {
    // The wrong rows are written here, not in the test pack: the checker refuses them (#1565), the import does not.
    const pack = JSON.parse(fixture) as { locations: { id: string; hazards?: Record<string, unknown>[] }[] };
    pack.locations.find((l) => l.id === 'sl-loft')!.hazards!.push({ name: 'Loose plank', row: 'sl-no-such-row' }, { name: 'Odd snare', row: 3 });
    const read = readPackFile('pack-format-for-the-scene.pack.json', JSON.stringify(pack));
    if (!read.ok) throw new Error(read.message);
    const hazardsOf = (id: string) => read.pack.entries.find((e) => e.kind === 'location' && e.packEntryId === id)!.data.hazards as Record<string, unknown>[];
    expect(hazardsOf('sl-arrival')).toEqual([{ name: 'Rotten rafter', trigger: 'Climbed', effect: 'It snaps', row: 'sl-arrive', kind: 'room' }]);
    expect(hazardsOf('sl-loft').map((h) => h.row)).toEqual([undefined, 'sl-beam', 'sl-no-such-row', 3]);
    expect(read.pack.warnings.filter((w) => /hazard/i.test(w))).toEqual([]);
  });
});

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
      kind: null,
      row: null,
      source: 'p. 4',
    });
  });

  // Purpose (#1795; SB24 of spec scene-build): a trap's kind is read as a room trap or a treasure trap; a hazard with
  // none, and one with a word the app doesn't know, has no kind rather than a guess.
  it('reads a trap’s kind, and none for a missing or unknown one', () => {
    const kinds = ['room', 'treasure', undefined, 'Room', 'chest', 7, null];
    const found = readHazards({ hazards: kinds.map((kind, i) => ({ name: `Snare ${i}`, ...(kind === undefined ? {} : { kind }) })) });
    expect(found.map((h) => h.kind)).toEqual(['room', 'treasure', null, null, null, null, null]);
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
