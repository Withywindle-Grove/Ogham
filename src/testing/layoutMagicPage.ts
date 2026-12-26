// The Magic tab's page for the layout checks (specs/magic-tab.md, MGT6, #2141; page 104, frames 104-A1 to A7 and Q1 to
// Q5), with &magicPage=… beside &magic=1&embers=arcane|divine&magicTab=1: `frame`, the spells the frames draw for that
// kind of caster; `one` and `none`, one spell and nothing prepared; `many`, 30 spells; `messy`, long names, a word that
// cannot break, a spell ready 999 times and one with 0 left of 7. With &noPatron=1 the caster serves nobody (104-A5).
// The books and the patron keep their own flags. Every word is invented.
import type { FakeWorld } from './fakeDb.ts';

type Drawn = [level: number, name: string, duration: string, range: string, left: number, spent: number, reversed?: string];

const ARCANE: Drawn[] = [
  [1, 'Marsh light', '2d4 +2 turns', '30 paces', 1, 1],
  [1, 'Hush', '6 turns', 'touch', 2, 0],
  [2, 'Fog on the water', '1 turn a level', '120 paces', 2, 0],
  [2, 'Heron sight', '1 hour', 'yourself', 1, 1],
  [3, 'Stone tongue', '1 turn', '10 paces', 2, 0],
  [3, 'Long stride', '1 hour', 'touch', 0, 1],
  [4, 'The drowned bell', '6 rounds', '60 paces', 2, 1],
  [5, 'Walk the reeds', 'At once', 'yourself', 2, 0],
  [6, 'Still the river', '1 hour', '200 paces', 0, 1],
];
const DIVINE: Drawn[] = [
  [1, 'Marsh light', '2d4 +2 turns', '30 paces', 1, 1],
  [1, 'Hush', '6 turns', 'touch', 1, 0],
  [1, 'Mend', 'At once', 'touch', 1, 0],
  [2, 'Mire grip', '2 rounds', '70 paces', 1, 0, 'Mire release'],
  [2, 'Heron sight', '1 hour', 'yourself', 1, 0],
  [3, 'Fog on the water', '1 turn a level', '120 paces', 0, 1],
];
const MESSY: Drawn[] = [
  [1, 'Marsh light', '2d4 +2 turns', '30 paces', 999, 0],
  [1, 'Hush', '', '', 0, 7],
  [1, 'The long lantern that shows the drowned road to whoever carries it after dark', '6 turns, and 1 turn more for each level of the caster', 'everyone who stands within sight of the lantern', 7, 5],
  [2, 'Reedreedreedreedreedreedreedreedreedreedreed', '0 turns', '999 paces', 1, 0, 'The long darkness of the drowned abbey that smothers every lantern till dawn'],
];
const SPELLS: Record<string, (divine: boolean) => Drawn[]> = {
  frame: (divine) => (divine ? DIVINE : ARCANE),
  one: () => ARCANE.slice(0, 1),
  none: () => [],
  many: () => Array.from({ length: 30 }, (_, i): Drawn => [1 + Math.floor(i / 5), `Reed verse ${i + 1}`, '1 turn', '30 paces', i % 4 === 3 ? 0 : 1, i % 4 === 3 ? 1 : 0]),
  messy: () => MESSY,
};

const idOf = (name: string) => `mp-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}`;

export function addMagicPage(world: FakeWorld, search: URLSearchParams, wren: Record<string, unknown>) {
  const drawn = (SPELLS[search.get('magicPage') ?? ''] ?? SPELLS.frame!)(search.get('embers') === 'divine');
  for (const [, name, duration, range, , , reversedName] of drawn) {
    const id = idOf(name);
    world.tables.library_entries.push({
      id: `entry-${id}`, pack_id: 'pack-fen', kind: 'spell', pack_entry_id: id, name,
      data: { id, name, duration, range, notes: 'The marsh answers.', ...(reversedName ? { reversible: true, reversedName } : {}) },
    });
  }
  const row = world.tables.character_play.find((r) => r.actor_id === wren.id)!;
  row.prepared = drawn.flatMap(([level, name, , , left, spent]) => Array.from({ length: left + spent }, () => ({ spell: idOf(name), level })));
  row.spells_cast = Object.fromEntries(drawn.filter((d) => d[5] > 0).map(([level, name, , , , spent]) => [`${level}:${idOf(name)}`, spent]));
  row.pins = drawn.slice(0, 2).map(([, name]) => ({ kind: 'spell', key: idOf(name) }));
  if (search.get('noPatron') === '1') wren.creation = {};
}
