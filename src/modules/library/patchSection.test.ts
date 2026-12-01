// F3 (sp-16, design/rulings/loop7-supplement-packs-2026-11-30.md; spec supplement-format, ticket #305): a patch may
// set a whole section another pack's entry lacks, objects only; pf-19's "set creates keys" widens from a key to a
// section. A list is never made or padded, so a set that would make one (a list as the value, or inside the section)
// changes nothing. Invented names and figures.
import { describe, expect, it } from 'vitest';
import { applyPatches, readPatches } from './patches.ts';
import { planSet, withSet } from './patchPath.ts';

const packs = [{ packId: 'zine', name: 'Mire zine', shortName: 'Mire zine' }];
const read = (change: Record<string, unknown>) =>
  readPatches([{ kind: 'patch', packId: 'zine', packEntryId: 'patch-1', data: { byOption: 'metals=bone', match: { kind: 'race' }, change } }], packs);
// Another pack's kindred: a base height, no age and no `usual` section (G-218's patch half).
const ashBorn = () => ({ kind: 'race', packEntryId: 'ash-born', data: { name: 'Ash-born', height: 50, titles: ['Ember'] } as Record<string, unknown> });

describe('a patch adds a section the entry lacks (F3)', () => {
  // Purpose: a set whose value is a group of fields, on a path the entry lacks, adds the whole section.
  it('adds a missing section, its fields and all', () => {
    const done = applyPatches(ashBorn(), read({ usual: { age: { base: 20, dice: '2d6' }, weight: { base: 90 } } }));
    expect(done.data.usual).toEqual({ age: { base: 20, dice: '2d6' }, weight: { base: 90 } });
    expect(done.data.height).toBe(50);
    expect(done.lines).toHaveLength(1);
  });

  // Purpose: a section added under another missing section makes every group of fields on its way.
  it('adds a section under a missing one', () => {
    const done = applyPatches(ashBorn(), read({ 'creation.usual': { age: { base: 20 } } }));
    expect(done.data.creation).toEqual({ usual: { age: { base: 20 } } });
  });

  // Purpose: the path reader says a missing section is made, objects only.
  it('plans a missing section as made', () => {
    expect(planSet(ashBorn().data, 'usual', 'race', { age: { base: 20 } })).toEqual({ kind: 'create', from: 'usual' });
    expect(withSet(ashBorn().data, 'usual', { age: { base: 20 } }, 'race')).toMatchObject({ usual: { age: { base: 20 } } });
  });
});

describe('a patch never makes or pads a list (pf-19c, F3)', () => {
  // Purpose: a set whose value is a list, on a path the entry lacks, would make a list: refused, nothing changes.
  it('refuses a list as a new value', () => {
    const entry = ashBorn();
    const done = applyPatches(entry, read({ ranks: ['Cinder', 'Flame'] }));
    expect(done.data).toBe(entry.data);
    expect(done.lines).toEqual([]);
    expect(planSet(entry.data, 'ranks', 'race', ['Cinder'])).toMatchObject({ kind: 'refused', reason: 'list', at: 'ranks' });
    expect(withSet(entry.data, 'ranks', ['Cinder'], 'race')).toBeNull();
  });

  // Purpose: a new section holding a list anywhere inside would make a list: refused, nothing changes.
  it('refuses a new section that holds a list', () => {
    const entry = ashBorn();
    const done = applyPatches(entry, read({ usual: { age: { base: 20, rolls: [1, 2] } } }));
    expect(done.data).toBe(entry.data);
    expect(planSet(entry.data, 'usual', 'race', { age: { rolls: [1] } })).toMatchObject({
      kind: 'refused',
      reason: 'list',
      at: 'usual',
      text: 'the value set at "usual" holds a list, and a patch never makes a list; set the list in the pack that owns the entry',
    });
  });

  // Purpose: a list that is there is never padded, whatever the value (as pf-19c).
  it('never pads a list that is there', () => {
    const entry = ashBorn();
    const done = applyPatches(entry, read({ 'titles.1': 'Flame' }));
    expect(done.data).toBe(entry.data);
    expect(entry.data.titles).toEqual(['Ember']);
  });

  // Purpose: replacing a list the entry already has is not making one, so it works as before pf-19.
  it('still replaces a whole list the entry has', () => {
    const done = applyPatches(ashBorn(), read({ titles: ['Ember', 'Flame'] }));
    expect(done.data.titles).toEqual(['Ember', 'Flame']);
  });
});
