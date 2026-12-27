// Memorise and Pray for the layout checks (specs/magic-tab.md, MGT8, #2138; page 104, frames 104-C1 to C5, Q6, Q7), with
// &levels=… beside &magic=1&embers=arcane|divine&magicTab=1: the levels, the spells and the choice that a frame draws.
// two: 104-C1, two full levels. pray: 104-C2 (with &embers=divine&pray=1), eight prayers, level 1 full at four. six:
// 104-C3 to C5 and Q6, six levels, one place free at level 1. messy: nine levels, 999 places, a spell chosen 998 times,
// a name of 80 letters and one with no space to break at. Every word is invented.
import type { FakeWorld } from './fakeDb.ts';

type Row = [id: string, name: string, duration: string, range: string];
const HUSH: Row = ['fen-hush', 'Hush', '6 turns', 'touch'];
const MARSH: Row = ['marsh-light', 'Marsh light', '2d4 +2 turns', '30 paces'];
const QUIET: Row = ['quiet-reeds', 'Quiet the reeds', '1 hour', '60 paces'];
const WALL: Row = ['reed-wall', 'Reed wall', '1 turn a level', '60 paces'];
const WORD: Row = ['heron-word', 'Word of the heron', '3 turns', 'yourself'];
const FEN: Row[] = [HUSH, MARSH, QUIET, WALL, ['fen-spark', 'Spark of the fen', 'At once', '90 paces'], WORD];
const PRAYERS: Row[] = [
  ['bless-water', 'Bless the water', '1 turn', 'a bowl'],
  HUSH,
  MARSH,
  ['mend', 'Mend', 'At once', 'touch'],
  QUIET,
  ['still-fever', 'Still the fever', 'At once', 'touch'],
  ['ward-lamp', 'Ward the lamp', '12 turns', 'one flame'],
  WORD,
];
const LONG: Row = ['grey-heron', 'The word that calls the grey heron over the black water of the drowned abbey fen', '6 turns, and 1 turn more for each level of the caster', 'everyone in sight of the lantern'];
const MILE: Row = ['mile-of-reeds', 'Reedreedreedreedreedreedreedreedreedreedreedreedreedreed', '0 turns', '999 paces'];
const spare = (level: number): Row => [`verse-${level}`, `Verse of the ${['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth'][level - 1]} bell`, '6 rounds', '60 paces'];

const SCENES: Record<string, { slots: number[]; spells: Row[][]; chosen: Record<string, number> }> = {
  two: { slots: [2, 2], spells: [[HUSH, MARSH, WALL], [spare(2)]], chosen: { 'fen-hush': 1, 'marsh-light': 1, 'verse-2': 2 } },
  pray: { slots: [4, 2], spells: [PRAYERS, [spare(2)]], chosen: { 'fen-hush': 1, 'marsh-light': 2, mend: 1, 'verse-2': 2 } },
  six: {
    slots: [4, 4, 3, 3, 2, 1],
    spells: [FEN, ...[2, 3, 4, 5, 6].map((n) => [spare(n)])],
    chosen: { 'fen-hush': 2, 'marsh-light': 1, 'verse-2': 4, 'verse-3': 3, 'verse-4': 3, 'verse-5': 2, 'verse-6': 1 },
  },
  messy: {
    slots: [999, 7, 5, 4, 3, 3, 2, 1, 1],
    spells: [[LONG, MILE, ...FEN], ...[2, 3, 4, 5, 6, 7, 8, 9].map((n) => [spare(n)])],
    chosen: { 'grey-heron': 998, 'verse-2': 3, 'verse-4': 2 },
  },
};

export function addSpellLevels(world: FakeWorld, flag: string, wren: Record<string, unknown>) {
  const scene = SCENES[flag];
  if (!scene) return;
  const dataOf = (id: string) => world.tables.library_entries.find((e) => e.id === id)!.data as Record<string, unknown>;
  const levels = scene.spells.map((rows, i) => ({ level: i + 1, spells: rows.map(([id]) => id) }));
  scene.spells.flat().forEach(([id, name, duration, range]) =>
    world.tables.library_entries.push({ id: `entry-levels-${id}`, pack_id: 'pack-fen', kind: 'spell', pack_entry_id: id, name, data: { id, name, duration, range, notes: 'The marsh answers.' } }),
  );
  dataOf('entry-lamp-lore').levels = levels;
  const warden = dataOf('entry-fen-warden') as { progression: Record<string, unknown>[] };
  warden.progression = warden.progression.map((row) => (row.level === 3 ? { ...row, spellSlots: scene.slots } : row));
  wren.spell_book = levels.flatMap((l) => l.spells);
  Object.assign(world.tables.character_play.find((row) => row.actor_id === wren.id)!, {
    prepared: levels.flatMap((l) => l.spells.flatMap((spell) => Array.from({ length: scene.chosen[spell] ?? 0 }, () => ({ spell, level: l.level })))),
    spells_cast: {},
    pins: [],
  });
}
