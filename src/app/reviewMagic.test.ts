// What the GM's approval card says of a new character's armour class and first spells (#2644; page 124, frames 5a, 5S;
// clw-9). Invented names only (hard rule 2). In plain words:
//   1. A spell reads as given, picked or rolled, and the kindred's powers stand under their own list's name.
//   2. What is not done says so, and that it waits under To finish; once some are picked, "Not all picked yet".
//   3. A spell that no part of the step gives is still named.
//   4. The armour class is the one with nothing worn; a character with no class has none.
//   5. These sections are for reading: the GM can't tick one (and the player has no Change: sentBackPart.test.tsx).
import { describe, expect, it } from 'vitest';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { creationAcOf, creationMagicOf } from './reviewMagic.ts';
import { reviewSections } from './reviewSections.ts';

const entry = (kind: string, data: Record<string, unknown>) => ({ kind, packId: 'fen', packEntryId: String(data.id), name: String(data.name ?? data.id), data });
const SPELLS = { 'lamp-a': 'Lamp of reeds', 'lamp-b': 'Lamp of rain', 'lamp-c': 'Lamp of salt', 'stone-a': 'Warm stone', 'stone-b': 'Deaf stone' };
const klass = (firstSpells: Record<string, unknown>) =>
  entry('class', { id: 'reed-witch', name: 'Reed witch', progression: [{ level: 1, spellSlots: [1] }], spellcasting: { listId: 'witch-list', type: 'book', fromLevel: 1, firstSpells } });
const settingOf = (firstSpells: Record<string, unknown>, kindred: Record<string, unknown> = {}) =>
  ({
    all: [
      klass(firstSpells),
      entry('race', { id: 'stone-kin', name: 'Stone kin', ...kindred }),
      entry('spellList', { id: 'witch-list', name: 'Witch spells', levels: [{ level: 1, spells: ['lamp-a', 'lamp-b', 'lamp-c'] }] }),
      entry('spellList', { id: 'stone-list', name: 'Stone gifts', levels: [{ level: 1, spells: ['stone-a', 'stone-b'] }] }),
      entry('table', { id: 'stone-roll', name: 'Stone gift', die: 'd2', gmOnly: false, rows: [{ min: 1, max: 1, result: 'Warm stone', spells: ['stone-a'] }, { min: 2, max: 2, result: 'Deaf stone', spells: ['stone-b'] }] }),
      ...Object.entries(SPELLS).map(([id, name]) => entry('spell', { id, name })),
    ],
    rulesSets: [], packs: [], items: [], ruleGroups: [], patches: [], choices: {},
  }) as unknown as CampaignSetting;
const tam = (spellBook: unknown, raceRef: string | null = null) => ({ level: 1, classRef: 'reed-witch', raceRef, creation: {}, fields: {}, spellBook });

describe('the spells on the approval card (124-5a, 5S)', () => {
  // Purpose: what the class gave and what the player picked read apart, in this order.
  it('says what the class gave and what was picked', () => {
    expect(creationMagicOf(settingOf({ given: ['lamp-a'], choose: 1 }), tam(['lamp-a', 'lamp-c']))).toEqual([
      { id: 'spells', title: 'First spells', lines: [{ lead: 'From the class', text: 'Lamp of reeds' }, { lead: 'Picked', text: 'Lamp of salt' }] },
    ]);
  });

  // Purpose: a pick put off is told to the GM before Approve, and where it waits.
  it('says that a pick is not made yet, and that it waits under To finish', () => {
    const lines = (book: string[], choose: number) => creationMagicOf(settingOf({ choose }), tam(book))[0]!.lines;
    expect(lines([], 1)).toEqual([{ text: 'Not picked yet', why: 'to finish' }]);
    expect(lines(['lamp-b'], 2)).toEqual([{ lead: 'Picked', text: 'Lamp of rain' }, { text: 'Not all picked yet', why: 'to finish' }]);
  });

  // Purpose: the kindred's power is under its own list's name, rolled or still to roll.
  it('puts the kindred’s roll under its own list’s name', () => {
    const setting = settingOf({ choose: 1 }, { firstSpells: { rollTable: 'stone-roll' } });
    expect(creationMagicOf(setting, tam(['lamp-a', 'stone-b'], 'stone-kin'))).toEqual([
      { id: 'spells', title: 'First spells', lines: [{ lead: 'Picked', text: 'Lamp of reeds' }] },
      { id: 'kindred', title: 'Stone gifts', lines: [{ lead: 'Rolled', text: 'Deaf stone' }] },
    ]);
    expect(creationMagicOf(setting, tam(['lamp-a'], 'stone-kin'))[1]).toEqual({ id: 'kindred', title: 'Stone gifts', lines: [{ text: 'Not rolled yet', why: 'to finish' }] });
  });

  // Purpose: a spell in the book that the step does not give (the pack changed since) is not left out of the GM's card.
  it('names a spell that no part of the step gives', () => {
    expect(creationMagicOf(settingOf({ choose: 1 }), tam(['lamp-a', 'stone-a']))[0]!.lines).toContainEqual({ lead: 'In the book', text: 'Warm stone' });
  });

  // Purpose: a class with no first spells has no such part, and neither has a card whose setting is not read yet.
  it('has no part without first spells', () => {
    expect(creationMagicOf(null, tam([]))).toEqual([]);
    expect(creationMagicOf(settingOf({}), { ...tam([]), classRef: 'no-such-class' })).toEqual([]);
  });
});

describe('the armour class and the reading sections', () => {
  const armoured = { ...settingOf({ choose: 1 }), rulesSets: [{ id: 'fen', attack: { style: 'ascending', unarmouredAC: { ascending: 10 } } }] } as unknown as CampaignSetting;
  const base = { name: 'Tam', level: 1, hpMax: 4, backstory: '', fields: {}, fieldDefs: [], editedFields: [], creation: {}, made: { way: 'guided' as const, kinds: [], scores: null, gear: null, over: null }, flagged: [], patronTile: 'Patron' };

  // Purpose: the figure is with nothing worn, in the setting's style; no class, no figure.
  it('reads the armour class with nothing worn', () => {
    expect(creationAcOf(armoured, tam([]), [])).toBe(10);
    expect(creationAcOf(armoured, { ...tam([]), classRef: null }, [])).toBeNull();
    expect(creationAcOf(null, tam([]), [])).toBeNull();
  });

  // Purpose: after the hit points come the armour class and the spells, to read only.
  it('stand after the hit points, to read only', () => {
    const sections = reviewSections({ ...base, armourClass: 10, magic: creationMagicOf(armoured, tam(['lamp-a'])) });
    expect(sections.map((s) => s.id).slice(0, 4)).toEqual(['who', 'hp', 'ac', 'spells']);
    expect(sections.filter((s) => s.readOnly).map((s) => s.title)).toEqual(['Armour class', 'First spells']);
    expect(reviewSections({ ...base, armourClass: null }).some((s) => s.id === 'ac')).toBe(false);
  });
});
