// The Magic tab's page as data (specs/magic-tab.md, MGT6, #2141; page 104, frames 104-A1 to A7; seam A).
// Invented casters and spells only (hard rule 2): Wenna Rook, an arcane caster; Brother Aldo, a divine one who serves
// the Lantern Saint; Glimmer, Reed whisper, Ward of the fen, Mend wounds (reversed: Open wounds).
import { describe, expect, it } from 'vitest';
import sceneFixture from '../../../scripts/fixtures/pack-format-for-the-scene.fixture.json?raw';
import { readPackJson } from '../library/packFile.ts';
import { castKey } from './magicState.ts';
import { magicTabView, recoverMinutesOf, recoverOf, reverseAtOf, type MagicTabViewInput } from './magicTabView.ts';
import type { PreparedSpell } from './playState.ts';

const p = (spell: string, level: number, times = 1): PreparedSpell[] => Array.from({ length: times }, () => ({ spell, level }));

const spells: Record<string, Record<string, unknown>> = {
  glimmer: { id: 'glimmer', name: 'Glimmer' },
  'reed-whisper': { id: 'reed-whisper', name: 'Reed whisper' },
  'ward-of-the-fen': { id: 'ward-of-the-fen', name: 'Ward of the fen' },
  'mend-wounds': { id: 'mend-wounds', name: 'Mend wounds', reversible: true, reversedName: 'Open wounds' },
};

const wenna = (over: Partial<MagicTabViewInput> = {}): MagicTabViewInput => ({
  klass: { id: 'fen-mage', spellcasting: { listId: 'fen-list', type: 'book', castingType: 'arcane', recover: 'restAndStudy', reverseAt: 'memorise' } },
  filled: { spellSlots: [3, 2] },
  play: { prepared: [...p('ward-of-the-fen', 2), ...p('glimmer', 1, 2), ...p('reed-whisper', 1)], spellsCast: { [castKey(1, 'glimmer')]: 1 }, chosen: null },
  spellBook: ['glimmer', 'reed-whisper', 'ward-of-the-fen', 'mend-wounds'],
  creation: {},
  patrons: [],
  spellData: (id) => spells[id] ?? null,
  classKeys: ['fen-mage', 'fen-list'],
  turns: false,
  activities: false,
  ...over,
});

const aldo = (over: Partial<MagicTabViewInput> = {}): MagicTabViewInput => ({
  klass: { id: 'lamp-priest', spellcasting: { listId: 'lamp-list', type: 'divine', castingType: 'divine', recover: 'prayer' } },
  filled: { spellSlots: [2] },
  play: { prepared: [...p('mend-wounds', 1, 2)], spellsCast: {}, chosen: null },
  spellBook: [],
  creation: { patron: { id: 'lantern-saint', name: 'The Lantern Saint' } },
  patrons: [{ packEntryId: 'lantern-saint', name: 'The Lantern Saint', data: { id: 'lantern-saint', name: 'The Lantern Saint' } }],
  spellData: (id) => spells[id] ?? null,
  classKeys: ['lamp-priest', 'lamp-list'],
  turns: false,
  activities: false,
  ...over,
});

/** Two powers of a class with no slots (#1998), at level 1: Glimmer twice a day, Mend wounds with no limit. */
const powersOfTwo: NonNullable<MagicTabViewInput['cantrips']> = {
  group: { level: 1, ready: 'always', size: 2, usesPerDay: null },
  book: ['glimmer', 'mend-wounds'],
  limits: new Map([['glimmer', { times: 2, per: 'day' }], ['mend-wounds', null]]),
};

const book = (id: string, state: 'lost' | 'destroyed' | null) => ({ id, name: id, state, spells: ['glimmer'] });
const kinds = (view: { tiles: readonly { kind: string }[] }) => view.tiles.map((t) => t.kind);

describe('the row of tiles by character (MGT6)', () => {
  // Purpose (mgt-42): an arcane caster has Memorise, the books, Arcana and Spellcasting, in that order, and nothing in
  // trouble.
  it('an arcane caster: Memorise, the books, Arcana, Spellcasting', () => {
    const view = magicTabView(wenna());
    expect(view.kind).toBe('arcane');
    expect(view.tiles).toEqual([{ kind: 'rest', button: 'memorise', trouble: null }, { kind: 'books', trouble: null }, { kind: 'arcana' }, { kind: 'spellcasting' }]);
  });

  // Purpose (mgt-43): a divine caster with a patron has Pray, the patron, Divinity and Spellcasting; with no patron, no
  // patron tile.
  it('a divine caster: Pray, the patron only where there is one, Divinity, Spellcasting', () => {
    const view = magicTabView(aldo({ standing: { favoured: true, spellsADay: [] } }));
    expect(view.kind).toBe('divine');
    expect(view.tiles).toEqual([
      { kind: 'rest', button: 'pray', trouble: null },
      { kind: 'patron', patron: expect.objectContaining({ id: 'lantern-saint', name: 'The Lantern Saint' }), favoured: true },
      { kind: 'divinity' },
      { kind: 'spellcasting' },
    ]);
    expect(kinds(magicTabView(aldo({ creation: {} })))).toEqual(['rest', 'divinity', 'spellcasting']);
  });

  // Purpose (mgt-33): a displeased patron turns Pray and the patron red; a standing not read yet, or unreadable, says
  // nothing about favour and turns nothing red.
  it('disfavour turns two tiles red; an unread standing none', () => {
    const out = magicTabView(aldo({ standing: { favoured: false, spellsADay: [] } }));
    expect(out.tiles[0]).toMatchObject({ trouble: 'displeased' });
    expect(out.tiles[1]).toMatchObject({ favoured: false });
    for (const standing of [null, undefined]) {
      const unread = magicTabView(aldo({ standing }));
      expect(unread.tiles[0]).toMatchObject({ trouble: null });
      expect(unread.tiles[1]).toMatchObject({ favoured: null });
    }
  });

  // Purpose (mgt-45): one lost or destroyed book of several turns Memorise and the books red, and says which; lost is
  // said first where both are so; a divine caster's books turn nothing red.
  it('a lost or destroyed book turns two tiles red', () => {
    const trouble = (...states: ('lost' | 'destroyed' | null)[]) => magicTabView(wenna({ spellBook: states.map((s, i) => book(`b${i}`, s)) })).tiles.slice(0, 2).map((t) => 'trouble' in t && t.trouble);
    expect(trouble(null, null)).toEqual([null, null]);
    expect(trouble(null, 'lost')).toEqual(['lost', 'lost']);
    expect(trouble('destroyed', null)).toEqual(['destroyed', 'destroyed']);
    expect(trouble('destroyed', 'lost')).toEqual(['lost', 'lost']);
    expect(magicTabView(aldo({ spellBook: [book('b', 'lost')] })).tiles[0]).toMatchObject({ trouble: null });
  });

  // Purpose: a class with no castingType, or a word the app doesn't know, has no casting kind: Spellcasting and today's
  // Next rest, whose button follows the pack's own `recover`, and says whether what comes is today's set.
  it('no casting kind: Spellcasting, and Next rest as it was built', () => {
    const plain = magicTabView(wenna({ klass: { id: 'odd', spellcasting: { listId: 'fen-list', recover: 'prayer' } } }));
    expect(plain.kind).toBeNull();
    expect(kinds(plain)).toEqual(['spellcasting', 'prepare']);
    expect(plain.tiles[1]).toMatchObject({ button: 'pray', sameAsToday: true });
    const lamp = magicTabView(wenna({ klass: { id: 'odd', spellcasting: { castingType: 'lamp', recover: 'sleep' } }, play: { prepared: [], spellsCast: {}, chosen: p('glimmer', 1, 2) } }));
    expect(lamp.kind).toBeNull();
    expect(lamp.tiles[1]).toEqual({ kind: 'prepare', button: 'memorise', sameAsToday: false, comes: [{ spell: 'glimmer', level: 1, count: 2 }] });
  });

  // Purpose (#2142): Divinity holds the turning, so every class that turns has it, once: a divine caster, a turner with
  // no spells yet or no casting kind, and an arcane one, beside Arcana. No other class gets it.
  it('Divinity for every class that turns, whatever its casting kind', () => {
    const none = { filled: {}, play: { prepared: [], spellsCast: {}, chosen: null } };
    expect(kinds(magicTabView(aldo({ turns: true })))).toEqual(['rest', 'patron', 'divinity', 'spellcasting']);
    expect(kinds(magicTabView(aldo({ ...none, turns: true })))).toEqual(['divinity', 'spellcasting']);
    expect(kinds(magicTabView(wenna({ turns: true })))).toEqual(['rest', 'books', 'arcana', 'divinity', 'spellcasting']);
    const plain = { klass: { id: 'odd', spellcasting: { listId: 'fen-list' } } };
    expect(kinds(magicTabView(wenna({ ...plain, turns: true })))).toEqual(['divinity', 'spellcasting', 'prepare']);
    expect(kinds(magicTabView(wenna(plain)))).toEqual(['spellcasting', 'prepare']);
  });

  // Purpose (#1998; Francis, 25 Dec 2026): a class with its own kind of magic has Arcana, before Spellcasting, only when
  // the packs give it an activity; where it turns, Divinity holds them and there is no Arcana. An arcane and a divine
  // caster have the same tiles with an activity and with none.
  it('a class with its own kind of magic: Arcana only with an activity, and Divinity in its place where it turns', () => {
    const lamp = { klass: { id: 'odd', spellcasting: { castingType: 'lamp' } } };
    expect(kinds(magicTabView(wenna(lamp)))).toEqual(['spellcasting', 'prepare']);
    expect(kinds(magicTabView(wenna({ ...lamp, activities: true })))).toEqual(['arcana', 'spellcasting', 'prepare']);
    expect(kinds(magicTabView(wenna({ ...lamp, activities: true, turns: true })))).toEqual(['divinity', 'spellcasting', 'prepare']);
    for (const caster of [wenna, aldo]) expect(kinds(magicTabView(caster({ activities: true })))).toEqual(kinds(magicTabView(caster())));
  });

  // Purpose (#1998; 104-A8): a class with powers and no slots has Spellcasting alone, whatever its kind: nothing to
  // memorise, no book, no patron. With an activity it has Arcana, or Divinity for a divine one.
  it('powers and no slots: Spellcasting alone, with Arcana or Divinity for an activity', () => {
    const powers = { filled: {}, play: { prepared: [], spellsCast: {}, chosen: null }, cantrips: powersOfTwo };
    for (const caster of [wenna, aldo]) expect(kinds(magicTabView(caster(powers)))).toEqual(['spellcasting']);
    expect(kinds(magicTabView(wenna({ ...powers, activities: true })))).toEqual(['arcana', 'spellcasting']);
    expect(kinds(magicTabView(aldo({ ...powers, activities: true })))).toEqual(['divinity', 'spellcasting']);
  });
});

describe('the one list of prepared spells (MGT6)', () => {
  // Purpose (mgt-44, mgt-22): every prepared spell is one row, by level and then in the order prepared, a spell twice
  // once; each has an ember for every casting left and spent, a single casting too.
  it('by level, then the order prepared; embers for every casting', () => {
    const { rows } = magicTabView(wenna());
    expect(rows.map((r) => [r.level, r.spell, r.embers, r.blocked])).toEqual([
      [1, 'glimmer', { left: 1, spent: 1 }, null],
      [1, 'reed-whisper', { left: 1, spent: 0 }, null],
      [2, 'ward-of-the-fen', { left: 1, spent: 0 }, null],
    ]);
  });

  // Purpose: a spell with no casting left keeps its place, blocked as spent, with its cold ring.
  it('a spent spell keeps its place', () => {
    const { rows } = magicTabView(wenna({ play: { prepared: [...p('glimmer', 1), ...p('reed-whisper', 1)], spellsCast: { [castKey(1, 'glimmer')]: 1 }, chosen: null } }));
    expect(rows.map((r) => [r.spell, r.embers, r.blocked])).toEqual([
      ['glimmer', { left: 0, spent: 1 }, 'spent'],
      ['reed-whisper', { left: 1, spent: 0 }, null],
    ]);
  });

  // Purpose (mgt-33): in disfavour, a level cut to none is blocked as withheld and the others are not; a level cut to
  // one is not; a favoured patron withholds nothing, though old limits are still stored.
  it('a level the patron withholds', () => {
    const play = { prepared: [...p('mend-wounds', 1), ...p('glimmer', 2), ...p('reed-whisper', 3)], spellsCast: {}, chosen: null };
    const spellsADay = [{ level: 2, count: 0 }, { level: 3, count: 1 }];
    const blocked = (favoured: boolean) => magicTabView(aldo({ filled: { spellSlots: [2, 1, 1] }, play, standing: { favoured, spellsADay } })).rows.map((r) => r.blocked);
    expect(blocked(false)).toEqual([null, 'withheld', null]);
    expect(blocked(true)).toEqual([null, null, null]);
  });

  // Purpose: withheld is read before spent. The same cast spell is spent while its level is given, and withheld once
  // it is not, since a night's rest would not bring it back.
  it('withheld comes before spent', () => {
    const play = { prepared: p('mend-wounds', 1), spellsCast: { [castKey(1, 'mend-wounds')]: 1 }, chosen: null };
    const blocked = (count: number) => magicTabView(aldo({ play, standing: { favoured: false, spellsADay: [{ level: 1, count }] } })).rows[0]!.blocked;
    expect(blocked(1)).toBe('spent');
    expect(blocked(0)).toBe('withheld');
  });

  // Purpose: an always-ready spell never runs out, so it has no embers; one with uses a day has an ember for each use.
  it('always ready: no embers at will, embers for uses a day', () => {
    const group = (usesPerDay: number | null) => ({ group: { level: 0, ready: 'always' as const, size: 0, usesPerDay }, book: ['glimmer'] });
    const [free] = magicTabView(wenna({ cantrips: group(null) })).rows;
    expect(free).toMatchObject({ level: 0, spell: 'glimmer', always: true, embers: null, blocked: null });
    const [counted] = magicTabView(wenna({ cantrips: group(1), play: { prepared: [], spellsCast: { [castKey(0, 'glimmer')]: 1 }, chosen: null } })).rows;
    expect(counted).toMatchObject({ always: true, embers: { left: 0, spent: 1 }, blocked: 'spent' });
  });

  // Purpose (#1998; 104-A8): each power has its own limit: an ember for each use, none for one with no limit, and one with
  // none left is blocked as spent. A power is not reversed, and no patron withholds one.
  it('powers: each with its own limit, never reversed, never withheld', () => {
    const play = { prepared: [], spellsCast: { [castKey(1, 'glimmer')]: 2 }, chosen: null };
    const { rows } = magicTabView(aldo({ filled: {}, play, cantrips: powersOfTwo, standing: { favoured: false, spellsADay: [{ level: 1, count: 0 }] } }));
    expect(rows.map((r) => [r.spell, r.power, r.embers, r.blocked, r.reverse])).toEqual([
      ['glimmer', { per: 'day' }, { left: 0, spent: 2 }, 'spent', null],
      ['mend-wounds', { per: null }, null, null, null],
    ]);
  });

  // Purpose: nothing prepared is an empty list (the screen says "Nothing ready"); the tiles stay.
  it('nothing prepared', () => {
    const view = magicTabView(wenna({ play: { prepared: [], spellsCast: {}, chosen: null } }));
    expect(view.rows).toEqual([]);
    expect(kinds(view)).toEqual(['rest', 'books', 'arcana', 'spellcasting']);
  });

  // Purpose: a reversible spell reads its other way: chosen at the cast by default (G-250), at memorising where the
  // class says so; a spell that isn't reversible has none; a field keyed by class is read for it.
  it('the other way: at the cast by default, at memorising where the class says', () => {
    expect([reverseAtOf(aldo().klass), reverseAtOf(wenna().klass)]).toEqual(['cast', 'memorise']);
    expect(magicTabView(aldo()).rows[0]!.reverse).toEqual({ name: 'Open wounds', at: 'cast' });
    const arcane = magicTabView(wenna({ play: { prepared: [...p('mend-wounds', 1), ...p('glimmer', 1)], spellsCast: {}, chosen: null } }));
    expect(arcane.rows.map((r) => r.reverse)).toEqual([{ name: 'Open wounds', at: 'memorise' }, null]);
    const keyed = { 'mend-wounds': { reversible: { 'lamp-priest': true, 'fen-mage': false }, reversedName: { 'lamp-priest': 'Open wounds' } } };
    expect(magicTabView(aldo({ spellData: (id) => keyed[id as 'mend-wounds'] ?? null })).rows[0]!.reverse).toEqual({ name: 'Open wounds', at: 'cast' });
    // A spell whose pack is gone keeps its row (by its id) and has no other way.
    expect(magicTabView(aldo({ spellData: () => null })).rows[0]!.reverse).toBeNull();
  });

  // Purpose: a spell that writes its reversed form as `reversed: { name }` (07, a5-7: `reversedName` is read as
  // `reversed.name`) shows that name as its other way, as one written with `reversedName` does.
  it('reads the reversed name from reversed.name too', () => {
    const shaped = { 'mend-wounds': { reversible: true, reversed: { name: 'Open wounds', range: '30 ft' } } };
    expect(magicTabView(aldo({ spellData: (id) => shaped[id as 'mend-wounds'] ?? null })).rows[0]!.reverse).toEqual({ name: 'Open wounds', at: 'cast' });
  });
});

describe('how a class’s spells come back', () => {
  // Purpose: the kind of recovery is the pack's own word, or none where it writes none the app knows.
  it('recover: the pack’s word, else none', () => {
    expect([recoverOf(wenna().klass), recoverOf(aldo().klass), recoverOf({ spellcasting: { recover: 'sleep' } }), recoverOf(null)]).toEqual(['restAndStudy', 'prayer', null, null]);
  });

  // Purpose (#1795; SB26 of spec scene-build, G-318): the minutes a class needs to make its spells ready are read from
  // the test pack through the import; with none, or anything but a whole number of 1 or more, there is no time.
  it('recoverMinutes: read as a whole number of minutes, else none', () => {
    const read = readPackJson(sceneFixture);
    if (!read.ok) throw new Error(read.message);
    expect(recoverMinutesOf(read.pack.entries.find((e) => e.kind === 'class')!.data)).toBe(45);
    for (const recoverMinutes of [undefined, null, 0, -10, 1.5, '45', true]) expect(recoverMinutesOf({ spellcasting: { recoverMinutes } })).toBeNull();
    for (const klass of [null, undefined, {}, { spellcasting: 'book' }]) expect(recoverMinutesOf(klass)).toBeNull();
  });
});
