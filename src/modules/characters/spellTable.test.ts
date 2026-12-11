// The spell table (loop 9a, RC-4 #982; specs/magic-tab-read-and-cast.md, The readers: the spell table; page 84,
// 84-H1; seam A). Invented lists, spells and packs only (hard rule 2): the Fen Almanac setting and the Salt Zine add-on;
// Glimmer, Reed whisper, Ward of the fen, Salt circle, Murmur of moths, Mend wounds.
import { describe, expect, it } from 'vitest';
import type { SpellEntry } from './firstSpells.ts';
import { filterSpellTable, inMemoryOf, spellTable, spellTableChoices, type SpellTableInput } from './spellTable.ts';

const spell = (id: string, name: string, packId: string, data: Record<string, unknown> = {}): SpellEntry => ({ packEntryId: id, name, packId, data: { id, name, ...data } });
const list = (id: string, name: string, packId: string, levels: { level: number; spells: string[] }[]): SpellEntry => ({ packEntryId: id, name, packId, data: { id, name, levels } });

const spells = [
  spell('glimmer', 'Glimmer', 'almanac', { range: '30 ft', duration: { value: 5, unit: 'turn' } }),
  spell('reed-whisper', 'Reed whisper', 'almanac', { range: 'touch', duration: 'instant' }),
  spell('ward-of-the-fen', 'Ward of the fen', 'almanac', { range: { 'fen-list': 'the caster', 'lamp-list': '10 ft' } }),
  spell('mend-wounds', 'Mend wounds', 'almanac', { range: 'touch' }),
  // The add-on puts its spell on the setting's list by naming the list (07: a spell's `lists`).
  spell('salt-circle', 'Salt circle', 'salt-zine', { range: '10 ft', lists: { 'fen-list': 1 } }),
  spell('murmur-of-moths', 'Murmur of moths', 'almanac', { range: '60 ft' }),
];

const lists = [
  list('fen-list', 'Arcane spells', 'almanac', [
    { level: 1, spells: ['glimmer', 'reed-whisper', 'ward-of-the-fen'] },
    { level: 2, spells: ['murmur-of-moths'] },
  ]),
  // Ward of the fen is on both lists, at another level on the second.
  list('lamp-list', 'Divine spells', 'almanac', [
    { level: 1, spells: ['mend-wounds'] },
    { level: 2, spells: ['ward-of-the-fen', 'a-spell-no-pack-has'] },
  ]),
];

const input = (over: Partial<SpellTableInput> = {}): SpellTableInput => ({
  lists,
  spells,
  packs: [
    { packId: 'almanac', name: 'Fen Almanac' },
    { packId: 'salt-zine', name: 'Salt Zine' },
  ],
  book: ['ward-of-the-fen', 'glimmer'],
  inMemory: new Map([
    ['glimmer', 2],
    ['reed-whisper', 1],
  ]),
  atLevel: 5,
  ...over,
});

const names = (rows: readonly { name: string }[]) => rows.map((r) => r.name);

describe('the spell table (84-H1)', () => {
  it('gives one row a spell on a list: a spell on two lists is two rows, each at its own level on that list', () => {
    const { rows } = spellTable(input());
    const ward = rows.filter((r) => r.spell === 'ward-of-the-fen');
    expect(ward.map((r) => [r.listId, r.level])).toEqual([
      ['fen-list', 1],
      ['lamp-list', 2],
    ]);
    expect(new Set(rows.map((r) => r.key)).size).toBe(rows.length);
  });

  it('keeps each list in its own order, level by level, with a spell that names the list after the list’s own', () => {
    const { rows } = spellTable(input());
    expect(names(rows.filter((r) => r.listId === 'fen-list'))).toEqual(['Glimmer', 'Reed whisper', 'Ward of the fen', 'Salt circle', 'Murmur of moths']);
  });

  it('leaves out an id no attached pack has a spell for, since there is nothing to open', () => {
    const { rows } = spellTable(input());
    expect(rows.some((r) => r.spell === 'a-spell-no-pack-has')).toBe(false);
  });

  it('reads the range and duration for the row’s list, and names the spell’s own pack', () => {
    const { rows } = spellTable(input());
    const ward = rows.filter((r) => r.spell === 'ward-of-the-fen');
    expect(ward.map((r) => r.range)).toEqual(['the caster', '10 ft']);
    const glimmer = rows.find((r) => r.spell === 'glimmer')!;
    expect(glimmer.duration).toBe('5 turns');
    expect(rows.find((r) => r.spell === 'salt-circle')!.pack).toEqual({ id: 'salt-zine', name: 'Salt Zine' });
  });

  it('marks what is in the book and how many times a spell is in memory, on every list it is on', () => {
    const { rows } = spellTable(input());
    const mark = (spellId: string) => rows.filter((r) => r.spell === spellId).map((r) => [r.inBook, r.inMemory]);
    expect(mark('glimmer')).toEqual([[true, 2]]);
    expect(mark('reed-whisper')).toEqual([[false, 1]]);
    expect(mark('ward-of-the-fen')).toEqual([
      [true, 0],
      [true, 0],
    ]);
    expect(mark('murmur-of-moths')).toEqual([[false, 0]]);
  });

  it('counts the ready spells by id for the in-memory mark', () => {
    expect([...inMemoryOf([{ spell: 'glimmer', times: 2 }, { spell: 'reed-whisper', times: 1 }, { spell: 'glimmer', times: 1 }])]).toEqual([
      ['glimmer', 3],
      ['reed-whisper', 1],
    ]);
  });

  it('gives no rows and no lists when the packs have none', () => {
    expect(spellTable(input({ lists: [], spells }))).toEqual({ rows: [], lists: [] });
  });
});

describe('the spell table’s filters (84-H1)', () => {
  const { rows, lists: all } = spellTable(input());

  it('takes its choices from the rows: the lists, then the levels and packs on the chosen list', () => {
    expect(all.map((l) => l.name)).toEqual(['Arcane spells', 'Divine spells']);
    const choices = spellTableChoices(rows, { list: 'fen-list', level: null, pack: null, find: '' });
    expect(choices.levels).toEqual([1, 2]);
    expect(choices.packs).toEqual([
      { id: 'almanac', name: 'Fen Almanac' },
      { id: 'salt-zine', name: 'Salt Zine' },
    ]);
    const divine = spellTableChoices(rows, { list: 'lamp-list', level: null, pack: null, find: '' });
    expect(divine.packs).toEqual([{ id: 'almanac', name: 'Fen Almanac' }]);
  });

  it('offers only the levels the chosen pack has on the list', () => {
    expect(spellTableChoices(rows, { list: 'fen-list', level: null, pack: 'salt-zine', find: '' }).levels).toEqual([1]);
  });

  it('narrows the rows by list, level, pack and a name typed in part', () => {
    const at = (filter: Partial<Parameters<typeof filterSpellTable>[1]>) => names(filterSpellTable(rows, { list: 'fen-list', level: null, pack: null, find: '', ...filter }));
    expect(at({})).toEqual(['Glimmer', 'Reed whisper', 'Ward of the fen', 'Salt circle', 'Murmur of moths']);
    expect(at({ level: 2 })).toEqual(['Murmur of moths']);
    expect(at({ pack: 'salt-zine' })).toEqual(['Salt circle']);
    expect(at({ find: '  WARD ' })).toEqual(['Ward of the fen']);
    expect(at({ list: 'lamp-list' })).toEqual(['Mend wounds', 'Ward of the fen']);
    expect(at({ level: 3 })).toEqual([]);
  });
});
