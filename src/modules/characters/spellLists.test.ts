// The spell lists a character may use (specs/magic-tab.md, MGT13; mgt-45; page 104, 104-G3; seam A). Invented lists,
// spells and packs only (hard rule 2): the Fen Almanac setting and the Salt Zine add-on; Glimmer, Reed whisper, Ward of
// the fen, Salt circle, Murmur of moths, Mend wounds.
import { describe, expect, it } from 'vitest';
import type { SpellEntry } from './firstSpells.ts';
import { ownSpellLists, spellListsByLevel } from './spellLists.ts';

const spell = (id: string, packId: string, data: Record<string, unknown> = {}): SpellEntry => ({ packEntryId: id, name: id, packId, data: { id, name: id, ...data } });
const list = (id: string, name: string, levels: { level: number; spells: string[] }[]): SpellEntry => ({ packEntryId: id, name, packId: 'almanac', data: { id, name, levels } });

const spells = [
  spell('glimmer', 'almanac'),
  spell('reed-whisper', 'almanac'),
  spell('ward-of-the-fen', 'almanac'),
  spell('mend-wounds', 'almanac'),
  // The add-on puts its spell on the setting's list by naming the list (07: a spell's `lists`).
  spell('salt-circle', 'salt-zine', { lists: { 'fen-list': 1 } }),
  spell('murmur-of-moths', 'almanac'),
];

const lists = [
  list('fen-list', 'Arcane spells', [
    { level: 2, spells: ['murmur-of-moths'] },
    { level: 1, spells: ['glimmer', 'reed-whisper', 'ward-of-the-fen'] },
  ]),
  list('lamp-list', 'Divine spells', [
    { level: 1, spells: ['mend-wounds'] },
    { level: 2, spells: ['ward-of-the-fen', 'a-spell-no-pack-has'] },
  ]),
  list('lost-list', 'Lost spells', [{ level: 1, spells: ['a-spell-no-pack-has'] }]),
];

const byLevel = spellListsByLevel(lists, spells);
const own = (castsFrom: string[], held: string[]) => ownSpellLists(byLevel, castsFrom, held).map((l) => l.id);

describe('a list’s spells by level (104-G3)', () => {
  // Purpose: the levels go up whatever the pack's order, each in the list's own order, with a spell that names the list
  // itself after the list's own.
  it('gives each list its levels, lowest first, in the list’s own order', () => {
    expect(byLevel[0]!.levels).toEqual([
      { level: 1, spells: ['glimmer', 'reed-whisper', 'ward-of-the-fen', 'salt-circle'] },
      { level: 2, spells: ['murmur-of-moths'] },
    ]);
  });

  // Purpose: a name that opens nothing is not shown, and a list left with no spell is no list.
  it('leaves out a spell no pack has, and a list left empty', () => {
    expect(byLevel.map((l) => l.id)).toEqual(['fen-list', 'lamp-list']);
    expect(byLevel[1]!.levels[1]).toEqual({ level: 2, spells: ['ward-of-the-fen'] });
  });

  // Purpose: packs with no lists give none, not an error.
  it('gives nothing with no lists', () => {
    expect(spellListsByLevel([], spells)).toEqual([]);
  });
});

describe('the lists a character may use (mgt-45)', () => {
  // Purpose: the class's own list, and no other, for a caster whose spells are all on it.
  it('is the class’s list', () => {
    expect(own(['fen-list'], ['glimmer'])).toEqual(['fen-list']);
  });

  // Purpose: a held spell that is also on the own list does not bring another kind of caster's list.
  it('leaves out another list that only shares a spell with the own one', () => {
    expect(own(['fen-list'], ['ward-of-the-fen'])).toEqual(['fen-list']);
  });

  // Purpose: a held spell that only another list has brings that list, after the own one.
  it('takes another list that alone explains a held spell', () => {
    expect(own(['fen-list'], ['mend-wounds'])).toEqual(['fen-list', 'lamp-list']);
  });

  // Purpose: with no list of its class and no spell there is nothing it may use; every list its class offers shows.
  it('is none for a class with no list, and every list the class offers', () => {
    expect(own([], [])).toEqual([]);
    expect(own(['lamp-list', 'fen-list'], [])).toEqual(['lamp-list', 'fen-list']);
    expect(own(['a-list-no-pack-has'], [])).toEqual([]);
  });
});
