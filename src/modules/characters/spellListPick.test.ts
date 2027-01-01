// The spell list picked at creation (cl-4, cl-12, cl-13; a5-6): which lists a class offers, the one reader of a
// character's list, and what a change of list puts back. Every class, list and spell is invented.
import { describe, expect, it } from 'vitest';
import { classAsCast, characterListId, listChangeWords, listChoicesOf, listTapped, pickedListOf, withSpellList } from './spellListPick.ts';
import { classSpellList, firstSpellsPlan, firstSpellsProblem, firstSpellsHint, cleanPicks, picksFromBook, NO_PICKS, type SpellEntry } from './firstSpells.ts';
import { magicOf } from './magic.ts';

const spell = (id: string, name: string, lists: Record<string, number>): SpellEntry => ({ packEntryId: id, name, data: { lists } });
const SPELLS = [
  spell('still-water', 'Still Water', { 'marsh-rites': 1 }),
  spell('mend-net', 'Mend the Net', { 'marsh-rites': 1 }),
  spell('heron', 'Heron’s Patience', { 'marsh-rites': 1 }),
  spell('fog-hand', 'Fog Hand', { 'marsh-rites': 1 }),
  spell('glimmer', 'Glimmer', { 'lamp-lore': 1 }),
  spell('smoke', 'Smoke Reading', { 'lamp-lore': 1 }),
  spell('ember', 'Ember Ward', { 'lamp-lore': 2 }),
];
const LISTS: SpellEntry[] = [
  { packEntryId: 'marsh-rites', name: 'Marsh rites', data: { blurb: 'Old prayers of the fen.' } },
  { packEntryId: 'lamp-lore', name: 'Lamp lore', data: { blurb: 'Lights, signs and the reading of smoke.' } },
];
const caller = (casting: Record<string, unknown> = {}): SpellEntry => ({
  packEntryId: 'fen-caller',
  name: 'Fen Caller',
  data: { spellcasting: { type: 'book', listId: ['marsh-rites', 'lamp-lore'], firstSpells: { choose: 2 }, ...casting } },
});
const setting = { spells: SPELLS, lists: LISTS, tables: [], choices: {} };
const plan = (klass: SpellEntry, list: string | null, level = 1) => firstSpellsPlan(klass, level, setting, null, null, () => undefined, list);

describe('which lists a class offers (cl-4)', () => {
  it('a list of two or more ids is a choice; one id, a list of one, or none is not', () => {
    expect(listChoicesOf(caller().data)).toEqual(['marsh-rites', 'lamp-lore']);
    expect(listChoicesOf(caller({ listId: 'marsh-rites' }).data)).toEqual([]);
    expect(listChoicesOf(caller({ listId: ['marsh-rites'] }).data)).toEqual([]);
    expect(listChoicesOf({})).toEqual([]);
  });
});

describe("the one reader of a character's list (cl-4)", () => {
  it('reads the picked list when the class offers a choice, else the class’s own list', () => {
    const creation = withSpellList({ method: 'roll' }, 'lamp-lore');
    expect(pickedListOf(creation)).toBe('lamp-lore');
    expect(characterListId(caller().data, creation)).toBe('lamp-lore');
    // A pick the class doesn't offer (a stale one after a class change) is not read.
    expect(characterListId(caller().data, withSpellList({}, 'somewhere-else'))).toBe('');
    expect(characterListId(caller({ listId: 'marsh-rites' }).data, creation)).toBe('marsh-rites');
    expect(characterListId(caller({ listId: ['marsh-rites'] }).data, {})).toBe('marsh-rites');
    expect(withSpellList(creation, null)).toEqual({ method: 'roll' });
  });

  it('the Magic tab files the book under the picked list, as the class casts from it', () => {
    const creation = withSpellList({}, 'lamp-lore');
    const magic = magicOf({ klass: classAsCast(caller(), creation), race: null, level: 1, book: ['glimmer'], prepared: [], slots: [1], spells: SPELLS, lists: LISTS })!;
    // A book caster's own list is the Spell book tab: the picked list's spell is there, not on a tab of its own.
    expect(magic.tabs.map((t) => t.id)).toContain('book');
    expect(magic.tabs.map((t) => t.id)).not.toContain('list:lamp-lore');
  });

  it('Prepare’s reader gives the picked list’s spells by level, whichever way the pack names them', () => {
    const read = (creation: Record<string, unknown>, lists: SpellEntry[]) => classSpellList('fen-caller', (classAsCast(caller(), creation)!.data.spellcasting as { listId: string }).listId, lists, SPELLS);
    const picked = withSpellList({}, 'lamp-lore');
    expect([...read(picked, LISTS)]).toEqual([[1, ['glimmer', 'smoke']], [2, ['ember']]]); // the lists here keep their spells on each spell
    const withLevels = LISTS.map((l) => ({ ...l, data: { ...l.data, levels: l.packEntryId === 'lamp-lore' ? [{ level: 1, spells: ['glimmer', 'smoke'] }] : [{ level: 1, spells: ['mend-net'] }] } }));
    expect(read(picked, withLevels).get(1)).toEqual(['glimmer', 'smoke']);
    // Nothing picked: no list to read.
    expect(read({}, withLevels).size).toBe(0);
  });
});

describe('the first spells plan with a choice of lists (cl-4, cl-13)', () => {
  it('until a list is picked: the lists to pick (blurb and count), no spells, and "Pick a spell list first"', () => {
    const none = plan(caller({ firstSpells: { choose: 2, given: ['still-water'] } }), null)!;
    expect(none.lists.map((l) => [l.name, l.blurb, l.countWords])).toEqual([
      ['Marsh rites', 'Old prayers of the fen.', '4 spells at level 1'],
      ['Lamp lore', 'Lights, signs and the reading of smoke.', '2 spells at level 1'],
    ]);
    expect(none.listPicked).toBeNull();
    expect(none.given).toEqual([]);
    expect(none.choose).toBeNull();
    expect(firstSpellsProblem(none, NO_PICKS)).toBe('Pick a spell list first');
    expect(firstSpellsHint(none, NO_PICKS)).toBe('Pick a spell list first');
  });

  // Purpose: a caster made above level 1 sees each list's count over the spell levels the step offers at that level
  // (its slots: levels 1 and 2 at level 3), so the number matches the spells offered; a level-1 caster's is unchanged
  // (review of the creation loop, fix line 1).
  it('a level-3 caster counts each list over the spell levels it casts at that level', () => {
    const slotted = caller({ firstSpells: { choose: 2 }, learnByLevel: [{ level: 3, count: 1 }] });
    const klass = { ...slotted, data: { ...slotted.data, progression: [{ level: 1, spellSlots: [1] }, { level: 3, spellSlots: [2, 1] }] } };
    expect(plan(klass, null, 3)!.lists.map((l) => l.countWords)).toEqual(['4 spells at levels 1 and 2', '3 spells at levels 1 and 2']);
    expect(plan(klass, null, 1)!.lists.map((l) => l.countWords)).toEqual(['4 spells at level 1', '2 spells at level 1']);
  });

  it('a list picked: its spells follow, and the pick is kept with the picks', () => {
    const marsh = plan(caller({ firstSpells: { choose: 2, given: ['still-water'] } }), 'marsh-rites')!;
    expect(marsh.listPicked).toBe('marsh-rites');
    expect(marsh.given.map((s) => s.name)).toEqual(['Still Water']);
    expect(marsh.choose!.options.map((s) => s.name)).toEqual(['Mend the Net', 'Heron’s Patience', 'Fog Hand']);
    expect(firstSpellsProblem(marsh, { ...NO_PICKS, list: 'marsh-rites' })).toBe('2 spells to go');
    expect(cleanPicks(marsh, { ...NO_PICKS, chosen: ['mend-net'] }).list).toBe('marsh-rites');
    expect(picksFromBook(marsh, ['still-water', 'mend-net'])).toMatchObject({ list: 'marsh-rites', chosen: ['mend-net'] });
    const lamp = plan(caller(), 'lamp-lore')!;
    expect(lamp.choose!.options.map((s) => s.name)).toEqual(['Glimmer', 'Smoke Reading']);
  });

  it('a pick the class does not offer reads as none', () => {
    expect(plan(caller(), 'elsewhere')!.listPicked).toBeNull();
  });

  it('a caster whose first spells come later (fromLevel 2) gets the step with the list pick alone (cl-13)', () => {
    const later = plan(caller({ fromLevel: 2 }), null)!;
    expect(later.lists).toHaveLength(2);
    expect(firstSpellsProblem(later, NO_PICKS)).toBe('Pick a spell list first');
    const picked = plan(caller({ fromLevel: 2 }), 'lamp-lore')!;
    expect(picked.choose).toBeNull();
    expect(firstSpellsProblem(picked, { ...NO_PICKS, list: 'lamp-lore' })).toBeNull();
    // With one list, the step stays skipped as today.
    expect(plan(caller({ fromLevel: 2, listId: 'marsh-rites' }), null)).toBeNull();
  });
});

describe('a change of list puts back the spells picked from the other (cl-12)', () => {
  const marsh = plan(caller(), 'marsh-rites')!;

  it('a first pick puts nothing back and says nothing', () => {
    const none = plan(caller(), null)!;
    const out = listTapped(none, NO_PICKS, 'marsh-rites');
    expect(out.picks.list).toBe('marsh-rites');
    expect(listChangeWords(none, out)).toBeNull();
  });

  it('one spell put back is named', () => {
    const out = listTapped(marsh, { ...NO_PICKS, list: 'marsh-rites', chosen: ['mend-net'] }, 'lamp-lore');
    expect(out.picks).toEqual({ ...NO_PICKS, list: 'lamp-lore', learned: {} });
    expect(listChangeWords(marsh, out)).toBe('Lamp lore picked. Mend the Net put back.');
  });

  it('two or more are counted, with the list they came from', () => {
    const out = listTapped(marsh, { ...NO_PICKS, list: 'marsh-rites', chosen: ['mend-net', 'fog-hand'] }, 'lamp-lore');
    expect(listChangeWords(marsh, out)).toBe('Lamp lore picked. 2 spells from Marsh rites put back.');
  });

  it('the picked list tapped again is taken off, as every Pick row is, and its spells put back', () => {
    const out = listTapped(marsh, { ...NO_PICKS, list: 'marsh-rites', chosen: ['mend-net'] }, 'marsh-rites');
    expect(out.picks.list).toBeUndefined();
    expect(listChangeWords(marsh, out)).toBe('Mend the Net put back.');
  });
});
