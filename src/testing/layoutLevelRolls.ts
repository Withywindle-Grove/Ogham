// The rolls a level brings, for the layout checks (#2569): the fen signs' tables of `&levelUp=previewsigns…`, and, with
// `&rolls=…` beside `&p1=1`, a kindred's growth and the rolls Wren still has from levels 2 and 3: `both`, the signs and
// the growth; `growth`, the growth alone; `none`, a growth and none left; `messy`, level 14, long names and a table whose
// words run long; `unread`, a read that fails; `lacks`, no growth table on this device; `late`, a growth another device
// makes first. With `&levelUp=previewsigns` too, the level-up page has the growth in its choices. Every word is invented.
import type { FakeWorld } from './fakeDb.ts';

const BRIGHT = [['herons-eye', 'Heron’s Eye'], ['cold-wick', 'Cold Wick'], ['marsh-door', 'Marsh Door'], ['quiet-oar', 'Quiet Oar']] as const;
const OTHERS = [['small-sign', 'Damp Thumb'], ['deep-sign', 'The Drowned Bell']] as const;
const GROWTHS = ['A beard of grey lichen', 'Duckweed under the nails', 'Small white flowers on the elbows', 'Reeds behind the ears', 'A snail that will not leave', 'Moss on both heels', 'Damp, green hair', 'A ring of toadstools about the neck'];

const adder = (world: FakeWorld) => (kind: string, found: Record<string, unknown>) =>
  world.tables.library_entries.push({ id: `entry-pack-p1-fen-${kind}-${String(found.id)}`, pack_id: 'pack-p1-fen', kind, pack_entry_id: String(found.id), name: String(found.name), data: found });

/** The warden's roll for a new sign: 2d4, a miss or a row that opens a second table. `lacks`: a table this device has not. */
export function addSigns(world: FakeWorld, { lacks, list = 'Fen signs' }: { lacks?: 'first' | 'small'; list?: string } = {}): void {
  const add = adder(world);
  const warden = world.tables.library_entries.find((e) => e.id === 'entry-pack-p1-fen-class-lantern-warden')!;
  warden.data = { ...(warden.data as Record<string, unknown>), languagesAtLevels: { levels: [4, 8, 12] }, spellcasting: { listId: 'fen-signs', runeRoll: 'new-sign' } };
  for (const [id, name] of [...BRIGHT, ...OTHERS]) add('spell', { id, name, blurb: 'Drawn once a day in wet ash.', range: '30 feet' });
  add('spellList', { id: 'fen-signs', name: list, levelNames: { 1: { one: 'sign', many: 'signs' } }, levels: [{ level: 1, spells: [...BRIGHT, ...OTHERS].map(([id]) => id) }] });
  if (lacks !== 'first') add('table', {
    id: 'new-sign', name: 'A new sign', die: '2d4', gmOnly: false, columns: ['2d4', 'What comes'],
    note: 'Wardens of levels 4 to 7 add 1 to the roll, and from level 8 they add 2.',
    rows: [
      { roll: '2-3', result: 'The lamps stay dark: no sign' },
      { roll: '4-6', result: 'One small sign', tableId: 'small-signs' },
      { roll: '7-8', result: 'One bright sign', tableId: 'bright-signs' },
      { roll: '9+', result: 'One deep sign', tableId: 'deep-signs' },
    ],
  });
  add('table', { id: 'bright-signs', name: 'Bright signs', die: 'd4', gmOnly: false, rows: BRIGHT.map(([id, result], i) => ({ min: i + 1, max: i + 1, result, spells: [id] })) });
  if (lacks !== 'small') add('table', { id: 'small-signs', name: 'Small signs', die: 'd4', gmOnly: false, rows: [{ min: 1, max: 4, result: 'Damp Thumb', spells: ['small-sign'] }] });
  add('table', { id: 'deep-signs', name: 'Deep signs', die: 'd4', gmOnly: false, rows: [{ min: 1, max: 4, result: 'The Drowned Bell', spells: ['deep-sign'] }] });
}

/** Wren of the moss kin, who grow something at each level (`&rolls=…`). `signs`: the warden's signs are there already. */
export function addRolls(world: FakeWorld, { character, flag, signs }: { character: string; flag: string; signs: boolean }): void {
  const messy = flag === 'messy';
  const wren = world.tables.actors.find((a) => a.id === character)!;
  if (!signs && (flag === 'both' || messy)) {
    addSigns(world, messy ? { list: 'Signs of the Drowned Lantern Marshes and Their Old Keepers' } : {});
    wren.spell_book = ['cold-wick'];
  }
  const long = (words: string) => `${words}, and the whole of the winter’s duckweed with it, down to the last unwinkingheronslateleaf`;
  adder(world)('race', { id: 'moss-kin', name: 'Moss kin', blurb: 'They grow what they sleep in.', source: 'p. 12', tables: { growth: 'moss-growth' } });
  if (flag === 'unread') world.failTable('earlier_rolls', 'offline');
  // Another device keeps level 2's growth just before this one's Done.
  if (flag === 'late') {
    const rpc = world.db.rpc.bind(world.db) as (...args: unknown[]) => unknown;
    Object.assign(world.db, {
      rpc: (...args: unknown[]) => {
        if (args[0] === 'roll_earlier_level') {
          world.tables.earlier_rolls.push({ id: 'roll-elsewhere', actor_id: character, kind: 'growth', class_index: 0, level: 2, undone: false });
          wren.fields = { ...(wren.fields as Record<string, unknown>), _details: { tables: {}, growth: [GROWTHS[1], GROWTHS[6]] } };
        }
        return rpc(...args);
      },
    });
  }
  if (flag !== 'lacks') adder(world)('table', { id: 'moss-growth', name: messy ? 'Growths of the moss kin of the far reed marches' : 'Moss growth', die: 'd8', gmOnly: false, rows: GROWTHS.map((words, i) => ({ min: i + 1, max: i + 1, result: messy ? long(words) : words })) });
  const growth = flag === 'none' ? GROWTHS.slice(0, Number(wren.level)) : [messy ? long(GROWTHS[1]!) : GROWTHS[1]!];
  if (messy) Object.assign(wren, { level: 14, classes: (wren.classes as object[]).map((c) => ({ ...c, level: 14 })) });
  Object.assign(wren, { race_ref: 'moss-kin', fields: { ...(wren.fields as Record<string, unknown>), _details: { tables: {}, growth } } });
}

/** The fen knacks with no result twice but for Bane, and the sheet field that holds Wren's two (`&levelUp=previewtwice`, #2675). */
export function takeKnacks(world: FakeWorld, character: string): void {
  const wren = world.tables.actors.find((a) => a.id === character)!;
  const list = world.tables.library_entries.find((e) => e.pack_entry_id === 'fen-knack')!;
  const data = list.data as { entries: { id: string }[] };
  // Eel grip has notes, so its row opens its entry.
  const entries = data.entries.map((e) => (e.id === 'eel-grip' ? { ...e, notes: 'What you hold does not slip from your hand, wet or not.' } : e));
  list.data = { ...data, distinct: true, entries: [...entries, { id: 'bane', name: 'Bane', blurb: 'Strike one kind of foe harder.', repeats: true, choose: { label: 'Kind of foe', free: true } }] };
  world.tables.field_definitions.push({ id: 'field-p1-knacks', campaign_id: wren.campaign_id, applies_to: 'pc', key: 'knacks', label: 'Fen knacks', type: 'list', choices: [], field_group: 'Who they are', sort_order: 99, show_on_card: false, hidden: false, fill: null, required: false, from_list: 'fen-knack', created_at: '2026-12-30T12:00:00Z' });
  wren.fields = { ...(wren.fields as Record<string, unknown>), knacks: 'eel-grip; bane (toads)' };
}
