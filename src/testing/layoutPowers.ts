// A class with powers and no spell slots, for the layout checks (specs/magic-tab.md, MGT6, #1998; page 104, frames 104-A8
// and 104-Q17), with &powers=… beside &magic=1&embers=none&magicTab=1: `frame`, the powers that the frames draw; `messy`,
// long names, a word that cannot break, a power usable 999 times and one with 0 left of 7; `lamp`, the frame's powers for
// a class with its own kind of magic that a pack gives one downtime activity, so it has Arcana; `rolled`, a level 1
// character with the one power rolled at creation, before the class's first pick at level 2 (#2332); `limits`, powers
// whose limit the pack gives in the book's words, beside a count and alone, one of them long, and one with no limit (#2520);
// `runes`, two of the frame's powers and four runes of the class's second list, of three levels (#2521);
// `always`, powers of a class that gives 2 uses a day: one with a count of its own, one with none, and two whose limit is
// words alone, so there is nothing to use (#2661). Every word is invented.
import type { FakeWorld } from './fakeDb.ts';

type Drawn = { name: string; icon?: string; duration?: string; range?: string; times: number; spent: number; per?: string; text?: string; notes?: string; source?: string; rune?: number };

const FRAME: Drawn[] = [
  { name: 'Call the eels', icon: 'eel', duration: '1 turn', range: '60 paces', times: 1, spent: 0 },
  { name: 'Read the mud', icon: 'footprint', range: 'tracks up to a day old', times: 0, spent: 0 },
  { name: 'Still as a heron', icon: 'heron', duration: 'Until you move or speak', times: 2, spent: 1, source: 'p. 26', notes: 'Stand in water to the knee and be still. No beast and no one who does not know you are there sees you, by day or by night.' },
  { name: 'Reed breath', icon: 'lungs', duration: '1 hour', range: 'yourself', times: 1, spent: 1 },
  { name: 'Rune of the knot', icon: 'rope-coil', range: 'a rope', times: 3, spent: 1 },
  { name: 'Rune of the lamp', icon: 'lantern-flame', duration: '3 turns', times: 1, spent: 0, per: 'week' },
];
const MESSY: Drawn[] = [
  { name: 'Call the eels', icon: 'eel', times: 999, spent: 0 },
  { name: 'Reed breath', times: 7, spent: 7, per: 'month' },
  { name: 'Still as the grey heron that waits at the drowned abbey’s last standing gate', icon: 'heron', duration: '6 turns, and 1 turn more for each level of the keeper', range: 'everyone who stands within sight of the lantern', times: 12, spent: 5 },
  { name: 'Reedreedreedreedreedreedreedreedreedreedreed', duration: '0 turns', range: '999 paces', times: 0, spent: 0 },
];
const LIMITS: Drawn[] = [
  { name: 'Call the eels', icon: 'eel', duration: '1 turn', range: '60 paces', times: 2, spent: 1, text: 'Twice between one dawn and the next' },
  { name: 'Read the mud', icon: 'footprint', range: 'tracks up to a day old', times: 0, spent: 0, text: 'Once per track' },
  { name: 'Still as a heron', icon: 'heron', duration: 'Until you move or speak', times: 0, spent: 0 },
  { name: 'Reed breath', icon: 'lungs', duration: '1 hour', range: 'yourself', times: 0, spent: 0, text: 'Once a day for each person; one who has drowned before may be given the breath again after a night beside running water' },
];
const RUNES: Drawn[] = [
  { name: 'Call the eels', icon: 'eel', duration: '1 turn', range: '60 paces', times: 1, spent: 0 },
  { name: 'Read the mud', icon: 'footprint', range: 'tracks up to a day old', times: 0, spent: 0 },
  { name: 'Rune of the tide that comes back to the drowned abbey’s last gate', icon: 'waves', duration: '1 hour', times: 0, spent: 0, rune: 3 },
  { name: 'Rune of the knot', icon: 'rope-coil', range: 'a rope', times: 0, spent: 0, rune: 1, notes: 'Draw the knot on a rope with wet mud. It holds until the mud is dry.' },
  { name: 'Rune of the lamp', icon: 'lantern-flame', duration: '3 turns', times: 0, spent: 0, text: 'Once a season', rune: 2 },
  { name: 'Rune of salt', times: 0, spent: 0, rune: 1 },
];
const ALWAYS: Drawn[] = [
  { name: 'Call the eels', icon: 'eel', duration: '1 turn', range: '60 paces', times: 1, spent: 0 },
  { name: 'Read the mud', icon: 'footprint', range: 'tracks up to a day old', times: 0, spent: 0 },
  { name: 'Skin of the heron', icon: 'heron', range: 'yourself', times: 0, spent: 0, text: 'Permanent (always active)' },
  { name: 'Reed breath that the oldest keepers of the drowned abbey were given', icon: 'lungs', range: 'yourself', times: 0, spent: 0, text: 'Always active while one of your feet is in running water' },
];
const RUNE_NAMES = { '1': { one: 'lesser rune', many: 'lesser runes' }, '2': { one: 'greater rune', many: 'greater runes' }, '3': { one: 'mighty rune', many: 'mighty runes' } };

const idOf = (name: string) => `pw-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}`;

export function addPowers(world: FakeWorld, flag: string, wren: Record<string, unknown>) {
  const rolled = flag === 'rolled';
  const drawn = flag === 'messy' ? MESSY : flag === 'limits' ? LIMITS : flag === 'runes' ? RUNES : flag === 'always' ? ALWAYS : rolled ? FRAME.slice(0, 1) : FRAME;
  const push = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  for (const { name, icon, duration, range, times, per = 'day', text, notes = 'The marsh answers.', source } of drawn) push('spell', idOf(name), name, { notes, icon, duration, range, source, ...(times > 0 ? { usage: { times, per, text } } : text ? { usage: { text } } : {}) });
  push('spellList', 'moss-knacks', 'Moss knacks', { levels: [{ level: 1, spells: drawn.filter((d) => !d.rune).map((d) => idOf(d.name)) }], levelNames: { '1': { one: 'moss knack', many: 'moss knacks' } } });
  if (flag === 'runes') push('spellList', 'eel-runes', 'Eel runes', { levels: [1, 2, 3].map((level) => ({ level, spells: drawn.filter((d) => d.rune === level).map((d) => idOf(d.name)) })), levelNames: RUNE_NAMES });
  const warden = world.tables.library_entries.find((e) => e.id === 'entry-fen-warden')!.data as { spellcasting: unknown; progression: Record<string, unknown>[] };
  warden.spellcasting = { listId: 'moss-knacks', known: { listLevel: 1, memorise: 'all', byLevel: [{ level: rolled ? 2 : 1, count: drawn.length }], ...(flag === 'always' ? { usesPerDay: 2 } : {}) }, ...(flag === 'runes' ? { runesListId: 'eel-runes' } : {}), ...(rolled ? { firstSpells: { rollTable: 'first-knack' } } : {}), ...(flag === 'lamp' ? { castingType: 'lamp' } : {}) };
  warden.progression = warden.progression.map((row) => ({ ...row, spellSlots: [] }));
  if (rolled) Object.assign(wren, { level: 1, classes: (wren.classes as object[]).map((c) => ({ ...c, level: 1 })) });
  wren.spell_book = drawn.map((d) => idOf(d.name));
  Object.assign(world.tables.character_play.find((r) => r.actor_id === wren.id)!, {
    prepared: [],
    chosen: null,
    spells_cast: Object.fromEntries(drawn.filter((d) => d.spent > 0).map((d) => [`1:${idOf(d.name)}`, d.spent])),
    pins: (rolled ? [] : [drawn[0]!, drawn[flag === 'runes' ? 4 : 2]!, ...(flag === 'always' ? [drawn[3]!] : [])]).map((d) => ({ kind: 'spell', key: idOf(d.name) })),
  });
  if (flag !== 'lamp') return;
  const pack = world.tables.packs.find((p) => p.id === 'pack-fen')!;
  const counsel = { id: 'counsel', name: 'Ask the old lamps', castingTypes: ['lamp'], button: 'Ask', duration: { amount: 1, unit: 'week' }, rules: { blocks: [{ p: 'Sit by the oldest lamp of the marsh until it answers.' }] } };
  pack.extra_meta = { ...(pack.extra_meta as Record<string, unknown> | null), $downtime: { activities: [counsel] } };
}
