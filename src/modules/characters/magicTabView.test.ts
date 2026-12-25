// The Magic tab's whole view as data (loop 9a, RC-1 #979; specs/magic-tab-read-and-cast.md, The readers; seam A).
// Invented casters and spells only (hard rule 2): Wenna Rook, an arcane caster; Brother Aldo, a divine one who serves
// the Lantern Saint; Glimmer, Reed whisper, Ward of the fen, Mend wounds (reversed: Open wounds).
import { describe, expect, it } from 'vitest';
import sceneFixture from '../../../scripts/fixtures/pack-format-for-the-scene.fixture.json?raw';
import { readPackJson } from '../library/packFile.ts';
import { castKey } from './magicState.ts';
import { magicTabView, recoverMinutesOf, spellSaveOf, type MagicTabViewInput } from './magicTabView.ts';
import type { Save } from './play.ts';
import type { PreparedSpell } from './playState.ts';

const p = (spell: string, level: number, times = 1): PreparedSpell[] => Array.from({ length: times }, () => ({ spell, level }));

const saves: Save[] = [
  { key: 'mire', name: 'Mire', short: 'Mire', value: '12', note: '' },
  { key: 'hex', name: 'Hexes and spells', short: 'Hexes', value: '14', note: '' },
];

const spells: Record<string, Record<string, unknown>> = {
  glimmer: { id: 'glimmer', name: 'Glimmer' },
  'reed-whisper': { id: 'reed-whisper', name: 'Reed whisper' },
  'ward-of-the-fen': { id: 'ward-of-the-fen', name: 'Ward of the fen' },
  'mend-wounds': { id: 'mend-wounds', name: 'Mend wounds', reversible: true, reversedName: 'Open wounds' },
};

const wenna = (over: Partial<MagicTabViewInput<never>> = {}): MagicTabViewInput<never> => ({
  klass: { id: 'fen-mage', spellcasting: { listId: 'fen-list', type: 'book', castingType: 'arcane', recover: 'restAndStudy', reverseAt: 'memorise' } },
  filled: { spellSlots: [3, 2] },
  play: { prepared: [...p('glimmer', 1, 2), ...p('reed-whisper', 1), ...p('ward-of-the-fen', 2)], spellsCast: { [castKey(1, 'glimmer')]: 1 }, chosen: null, pins: [{ kind: 'spell', key: 'reed-whisper' }] },
  spellBook: ['glimmer', 'reed-whisper', 'ward-of-the-fen', 'mend-wounds'],
  creation: {},
  patrons: [],
  saves,
  spellData: (id) => spells[id] ?? null,
  classKeys: ['fen-mage', 'fen-list'],
  ...over,
});

const aldo = (over: Partial<MagicTabViewInput<never>> = {}): MagicTabViewInput<never> => ({
  klass: { id: 'lamp-priest', spellcasting: { listId: 'lamp-list', type: 'divine', castingType: 'divine', recover: 'prayer' } },
  filled: { spellSlots: [2] },
  play: { prepared: [...p('mend-wounds', 1, 2)], spellsCast: {}, chosen: [...p('glimmer', 1, 2)], pins: [] },
  spellBook: [],
  creation: { patron: { id: 'lantern-saint', name: 'The Lantern Saint' } },
  patrons: [{ packEntryId: 'lantern-saint', name: 'The Lantern Saint', data: { id: 'lantern-saint', name: 'The Lantern Saint' } }],
  saves,
  spellData: (id) => spells[id] ?? null,
  classKeys: ['lamp-priest', 'lamp-list'],
  ...over,
});

describe('the Magic tab view (RC-1; seam A)', () => {
  // Purpose: an arcane caster's tab: the arcane kind, the tiles in 84-R1's reading order (In memory today, Spell save,
  // Next rest, Spell book, Running now), Memorise… on Next rest with the study kind of rest and no time, the book's count.
  it('an arcane caster: kind, tiles in order, Memorise, the book', () => {
    const view = magicTabView(wenna());
    expect(view.head).toEqual({ kind: 'arcane' });
    expect(view.tiles.map((t) => t.kind)).toEqual(['inMemory', 'spellSave', 'nextRest', 'spellBook', 'runningNow']);
    expect(view.tiles[2]).toEqual({ kind: 'nextRest', button: 'memorise', recover: 'restAndStudy', sameAsToday: true, comes: [{ spell: 'glimmer', level: 1, count: 2 }, { spell: 'reed-whisper', level: 1, count: 1 }, { spell: 'ward-of-the-fen', level: 2, count: 1 }] });
    expect(view.tiles[3]).toEqual({ kind: 'spellBook', count: 4 });
  });

  // Purpose: the Spell book tile counts every spell of every book in the list of books, a lost book's too, and a spell
  // in two books once (#995: the tile reads `spellsKnown`).
  it('the Spell book tile counts every book, each spell once', () => {
    const books = [
      { id: 'travelling', name: 'Travelling book', state: null, spells: ['glimmer', 'reed-whisper'] },
      { id: 'home', name: 'Home book', state: 'lost', spells: ['glimmer', 'ward-of-the-fen'] },
    ];
    expect(magicTabView(wenna({ spellBook: books })).tiles[3]).toEqual({ kind: 'spellBook', count: 3 });
  });

  // Purpose: In memory today counts each level's castings left and spent over every ready spell (Glimmer twice with
  // one cast, Reed whisper once: level 1 has 2 left and 1 spent; level 2 one left), lowest level first.
  it('In memory today: castings left and spent, a line a level', () => {
    expect(magicTabView(wenna()).tiles[0]).toEqual({ kind: 'inMemory', levels: [{ level: 1, left: 2, spent: 1 }, { level: 2, left: 1, spent: 0 }] });
  });

  // Purpose: a spell memorised twice has two embers on its row (one left, one spent); a spell ready once has none
  // (mt-4: embers only when ready more than once); the pinned row says so and the others don't.
  it('rows: embers for a spell memorised twice, pin state', () => {
    const [one, two] = magicTabView(wenna()).levels;
    expect(one!.rows.map((r) => [r.spell, r.embers, r.pinned])).toEqual([
      ['glimmer', { left: 1, spent: 1 }, false],
      ['reed-whisper', null, true],
    ]);
    expect(two!.rows.map((r) => [r.spell, r.embers])).toEqual([['ward-of-the-fen', null]]);
    // The built row stays as `magicTabLevels` gives it (composed, never repeated).
    expect(one!.rows[0]).toMatchObject({ times: 2, cast: 1, left: 1, offersCast: true, spent: false });
  });

  // Purpose: a divine caster's tab: the divine kind, Serves with the patron in place of the Spell book, Pray… on Next
  // rest with the prayer kind, and a choice made since the last rest is not "Same as today".
  it('a divine caster: kind, Serves, Pray, a new choice', () => {
    const view = magicTabView(aldo());
    expect(view.head).toEqual({ kind: 'divine' });
    expect(view.tiles.map((t) => t.kind)).toEqual(['inMemory', 'spellSave', 'nextRest', 'serves', 'runningNow']);
    expect(view.tiles[2]).toEqual({ kind: 'nextRest', button: 'pray', recover: 'prayer', sameAsToday: false, comes: [{ spell: 'glimmer', level: 1, count: 2 }] });
    expect(view.tiles[3]).toMatchObject({ kind: 'serves', patron: { id: 'lantern-saint', name: 'The Lantern Saint' } });
  });

  // Purpose: a divine caster with no patron gets no Serves tile (user story 24), and no Spell book tile either.
  it('a divine caster with no patron: no Serves tile', () => {
    expect(magicTabView(aldo({ creation: {} })).tiles.map((t) => t.kind)).toEqual(['inMemory', 'spellSave', 'nextRest', 'runningNow']);
  });

  // Purpose: a class with no castingType gets no casting kind (no chip; the embers take the muted ink), neither Spell
  // book nor Serves; a pack word the app doesn't know is no kind either. Its button follows the pack's own `recover`.
  it('no castingType: no kind', () => {
    const plain = magicTabView(wenna({ klass: { id: 'odd', spellcasting: { listId: 'fen-list', recover: 'prayer' } } }));
    expect(plain.head).toEqual({ kind: null });
    expect(plain.tiles.map((t) => t.kind)).toEqual(['inMemory', 'spellSave', 'nextRest', 'runningNow']);
    expect(plain.tiles[2]).toMatchObject({ button: 'pray', recover: 'prayer' });
    const lamp = magicTabView(wenna({ klass: { id: 'odd', spellcasting: { castingType: 'lamp', recover: 'sleep' } } }));
    expect(lamp.head).toEqual({ kind: null });
    expect(lamp.tiles[2]).toMatchObject({ button: 'memorise', recover: null });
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

  // Purpose: the rest line gives only the kind of recovery, so the tile never carries a number (acceptance: a time only
  // where the pack gives one; `recoverMinutes`, #1795, is the new Scene's to show).
  it('the rest line carries no time the pack does not give', () => {
    const rest = magicTabView(wenna()).tiles[2]!;
    expect(Object.keys(rest).sort()).toEqual(['button', 'comes', 'kind', 'recover', 'sameAsToday']);
  });

  // Purpose: a reversible spell reads its other way: chosen at the cast by default (G-250's `reverseAt` read now), at
  // memorising where the class says so; a spell that isn't reversible has none; a field keyed by class is read for it.
  it('reverseAt: cast by default, memorise where the class says', () => {
    const divine = magicTabView(aldo());
    expect(divine.reverseAt).toBe('cast');
    expect(divine.levels[0]!.rows[0]!.reverse).toEqual({ name: 'Open wounds', at: 'cast' });
    const arcane = magicTabView(wenna({ play: { prepared: [...p('mend-wounds', 1), ...p('glimmer', 1)], spellsCast: {}, chosen: null, pins: [] } }));
    expect(arcane.reverseAt).toBe('memorise');
    expect(arcane.levels[0]!.rows.map((r) => r.reverse)).toEqual([{ name: 'Open wounds', at: 'memorise' }, null]);
    const keyed = { 'mend-wounds': { reversible: { 'lamp-priest': true, 'fen-mage': false }, reversedName: { 'lamp-priest': 'Open wounds' } } };
    expect(magicTabView(aldo({ spellData: (id) => keyed[id as 'mend-wounds'] ?? null })).levels[0]!.rows[0]!.reverse).toEqual({ name: 'Open wounds', at: 'cast' });
    // A spell whose pack is gone keeps its row (by its id) and has no other way.
    expect(magicTabView(aldo({ spellData: () => null })).levels[0]!.rows[0]!.reverse).toBeNull();
  });

  // Purpose: a spell that writes its reversed form as `reversed: { name }` (07, a5-7: `reversedName` is read as
  // `reversed.name`) shows that name as its other way, as one written with `reversedName` does.
  it('reads the reversed name from reversed.name too', () => {
    const shaped = { 'mend-wounds': { reversible: true, reversed: { name: 'Open wounds', range: '30 ft' } } };
    expect(magicTabView(aldo({ spellData: (id) => shaped[id as 'mend-wounds'] ?? null })).levels[0]!.rows[0]!.reverse).toEqual({ name: 'Open wounds', at: 'cast' });
  });

  // Purpose: always-ready cantrips without uses a day are never spent, so In memory today leaves them out; glimmers
  // with uses a day count as embers there and on their rows, even one use.
  it('cantrips at will are left out of In memory today; glimmers with uses count', () => {
    const atWill = { group: { level: 0, ready: 'always' as const, size: 0, usesPerDay: null }, book: ['glimmer'] };
    const free = magicTabView(wenna({ cantrips: atWill }));
    expect(free.levels[0]).toMatchObject({ level: 0, group: 'always' });
    expect(free.tiles[0]).toEqual({ kind: 'inMemory', levels: [{ level: 1, left: 2, spent: 1 }, { level: 2, left: 1, spent: 0 }] });
    const uses = { group: { level: 0, ready: 'always' as const, size: 0, usesPerDay: 1 }, book: ['glimmer'] };
    const counted = magicTabView(wenna({ cantrips: uses, play: { prepared: [], spellsCast: { [castKey(0, 'glimmer')]: 1 }, chosen: null, pins: [] } }));
    expect(counted.tiles[0]).toEqual({ kind: 'inMemory', levels: [{ level: 0, left: 0, spent: 1 }] });
    expect(counted.levels[0]!.rows[0]!.embers).toEqual({ left: 0, spent: 1 });
  });

  // Purpose: nothing ready: no levels, In memory today with no lines (the screen says "Nothing ready").
  it('nothing ready', () => {
    const view = magicTabView(wenna({ play: { prepared: [], spellsCast: {}, chosen: null, pins: [] } }));
    expect(view.levels).toEqual([]);
    expect(view.tiles[0]).toEqual({ kind: 'inMemory', levels: [] });
  });

  // Purpose: a pin is read through `livePins`: a pin on a spell still in the book but not ready is live (no row to
  // mark), a trait pin of the same name never marks a spell row.
  it('pins: only a live spell pin marks its row', () => {
    const view = magicTabView(wenna({ play: { prepared: p('glimmer', 1), spellsCast: {}, chosen: null, pins: [{ kind: 'trait', key: 'glimmer' }, { kind: 'spell', key: 'mend-wounds' }] } }));
    expect(view.levels[0]!.rows.map((r) => r.pinned)).toEqual([false]);
  });

  // Purpose: the turning slot: Turn the undead is the last tile only when the turning reader's data is given (RC-2
  // fills it); it is passed through as given.
  it('Turn the undead: a tile only when given', () => {
    const turning = { die: 'd20' };
    const view = magicTabView<typeof turning>({ ...(wenna() as MagicTabViewInput<typeof turning>), turning });
    expect(view.tiles.at(-1)).toEqual({ kind: 'turnUndead', turning });
    expect(magicTabView({ ...(wenna() as MagicTabViewInput<typeof turning>), turning: null }).tiles.some((t) => t.kind === 'turnUndead')).toBe(false);
  });

  // Purpose: no save that names spells: no save against spells (never a guess at another).
  it('spellSaveOf: none says spells', () => {
    expect(spellSaveOf([saves[0]!])).toBeNull();
    expect(spellSaveOf([{ key: 'spell', name: 'Bane', short: 'Bane', value: '9', note: '' }])).toMatchObject({ key: 'spell' });
  });

  // Purpose: the Spell save tile carries the save against spells from the built saves (the one whose name says spells),
  // second in reading order (84-R1); the pack's casting needs stay off it, even where it writes them (Magic rules says
  // them); with no save against spells there is no Spell save tile.
  it('Spell save: the save against spells, second; no needs; no tile without the save', () => {
    expect(magicTabView(wenna()).tiles[1]).toEqual({ kind: 'spellSave', save: saves[1] });
    const needing = wenna({ klass: { id: 'fen-mage', spellcasting: { castingType: 'arcane', castingNeeds: 'Hands free and a voice.' } } });
    expect(magicTabView(needing).tiles.find((t) => t.kind === 'spellSave')).toEqual({ kind: 'spellSave', save: saves[1] });
    expect(magicTabView(wenna({ saves: [saves[0]!] })).tiles.map((t) => t.kind)).not.toContain('spellSave');
  });
});
