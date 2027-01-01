// A class with a choice of two spell lists and none picked on the character (#2575), for the layout checks, with &lists=…:
// `1`, or `long` for a list with a long name. Beside &magic=1&magicTab=1&embers=arcane it is Wren's Fen Warden, for the
// Magic tab's row; beside &p1=1&levelUp=preview it is Brannoch's Lantern Warden, who learns a spell at level 4 from the
// list. Every word is invented.
import type { FakeWorld } from './fakeDb.ts';

const LONG_NAME = 'Rites of the drowned abbey and the seven lanterns over the water';
const RITES = [
  { id: 'still-water', name: 'Still water', notes: 'Calm a pool or a reach of river.' },
  { id: 'mend-the-net', name: 'Mend the net', notes: 'Knots and tears close up as you watch.' },
];

const entry = (world: FakeWorld, id: string) => world.tables.library_entries.find((e) => e.id === id)!;
const add = (world: FakeWorld, pack: string, kind: string, data: { id: string; name: string }) =>
  world.tables.library_entries.push({ id: `entry-${pack}-${kind}-${data.id}`, pack_id: pack, kind, pack_entry_id: data.id, name: data.name, data });

function addRites(world: FakeWorld, pack: string, flag: string) {
  for (const rite of RITES) add(world, pack, 'spell', rite);
  add(world, pack, 'spellList', { id: 'marsh-rites', name: flag === 'long' ? LONG_NAME : 'Marsh rites', levels: [{ level: 1, spells: RITES.map((r) => r.id) }] } as never);
}

/** The Magic tab's caster: Lamp lore, the list it has, or Marsh rites. */
export function addMagicLists(world: FakeWorld, flag: string) {
  const warden = entry(world, 'entry-fen-warden').data as { spellcasting?: Record<string, unknown> };
  warden.spellcasting = { type: 'book', castingType: 'arcane', ...warden.spellcasting, listId: ['lamp-lore', 'marsh-rites'] };
  addRites(world, 'pack-fen', flag);
}

/** The level page's character: its class learns one spell at level 4. */
export function addLevelLists(world: FakeWorld, flag: string) {
  const warden = entry(world, 'entry-pack-p1-fen-class-lantern-warden');
  warden.data = { ...(warden.data as Record<string, unknown>), spellcasting: { listId: ['lamp-lore', 'marsh-rites'], type: 'book', firstSpells: { choose: 1 }, learnByLevel: [{ level: 4, count: 1 }] } };
  add(world, 'pack-p1-fen', 'spell', { id: 'dim-lamp', name: 'Dim lamp' });
  add(world, 'pack-p1-fen', 'spellList', { id: 'lamp-lore', name: 'Lamp lore', levels: [{ level: 1, spells: ['dim-lamp'] }] } as never);
  addRites(world, 'pack-p1-fen', flag);
}
