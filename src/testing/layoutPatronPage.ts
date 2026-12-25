// The patron's page for the layout checks (specs/magic-tab.md, MGT12, #2136; page 104, frames 104-F1 to F6, F8, Q21),
// with &patronPage=1 beside &magic=1&embers=divine&magicTab=1: Wren serves Old Mother Sedge, whose printed entry is the
// one the frames draw, with a second leaf, links to her gear, her prayers and the rule on her disfavour. With
// &patronPage=long, a long name with a word that cannot break, many parts, a wide table with 0 and 999, and long words
// of the rule. A card in her pack names one of the prayers. With &patronPage=empty, a patron with no words (104-F8). Every word is invented.
import type { FakeWorld } from './fakeDb.ts';

const LONG = 'Old Mother Sedge of the Seventh Drowned Sluice, Keeper-of-Reedreedreedreedreedreedreedreed';

const ENTRY = [
  { p: 'She is drawn as a heron in a widow’s shawl, one foot in the water. Bog folk leave her the first eel of the year.' },
  { lead: 'Outlook:', text: 'Neither side.' },
  { h: 'Followers' },
  { lead: 'Garb:', text: '[[item:grey-shawl|A grey shawl]], worn from the first day. From the third circle of prayers, [[item:heron-hood|a hood of heron feathers]].' },
  { lead: 'Prayer:', text: '“Still water, hold my name.” Said at dusk, with one hand in the water.' },
  { lead: 'Strictures:', text: 'Never set a boat alight, not even an enemy’s. Doing so brings [[rule:patrons-disfavour|her disfavour]].' },
  { h: 'Prayers she gives' },
  { lead: '[[spell:reed-whisper|Quiet the reeds]]:', text: '1st circle, replaces [[spell:glimmer|mend]].' },
  { lead: '[[spell:heron-eye|Heron sight]]:', text: '2nd circle, replaces [[spell:mire-grip|mire grip]].' },
  { lead: '[[spell:drowned-speech|Speak with the drowned]]:', text: '3rd circle, replaces [[spell:glimmer|long stride]].' },
  { h: 'Marks of favour' },
  { lead: '3rd circle:', text: 'Your footprints fill with clear water.' },
  { source: 'p. 22' },
  { h: 'Prayers of Old Mother Sedge' },
  { h: 'Quiet the reeds' },
  { lead: 'Range:', text: '30 paces.' },
  { p: 'The reeds stand still, and what walks in them makes no sound until the next bell.' },
  { source: 'p. 23' },
];

const MORE = [
  { h: 'What she asks, by the count of eels that a Warden has given to the water since the last flood' },
  { table: { title: 'Eels given, and what comes of it', columns: ['Eels', 'Spring', 'Summer', 'Autumn', 'Winter', 'In the year of the great flood'], rows: [['0', '0', '0', '0', '0', 'Reedreedreedreedreedreedreedreed'], ['999', '999', '999', '999', '999', 'She rises, and the sluice opens']] } },
  ...Array.from({ length: 14 }, (_, i) => [
    { h: `Saying ${i + 1}` },
    { p: 'The heron waits where the water is still. It does not follow the boat, and it does not follow the lamp. Leave the first eel, and go home by the dry road.' },
  ]).flat(),
];

export function addPatronPage(world: FakeWorld, flag: string, wren: Record<string, unknown>) {
  const name = flag === 'long' ? LONG : 'Old Mother Sedge';
  const add = (kind: string, id: string, called: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-pp-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name: called, data: { id, name: called, ...data } });
  const blocks = flag === 'long' ? [...ENTRY.slice(0, 12), ...MORE, ...ENTRY.slice(12)] : ENTRY;
  // The saint goes, as his name is on another frame's pictures.
  world.tables.library_entries = world.tables.library_entries.filter((e) => e.id !== 'entry-lantern-saint');
  add('patron', 'old-mother-sedge', name, { kind: 'aunt', followers: { classes: ['lantern-warden'] }, ...(flag === 'empty' ? {} : { title: 'The Grey Aunt', spread: { blocks } }) });
  wren.creation = { patron: { id: 'old-mother-sedge', name } };
  add('item', 'grey-shawl', 'Grey shawl', { notes: 'Wool, the colour of rain.', cost: 3, weight: 1 });
  add('item', 'heron-hood', 'Hood of heron feathers', { notes: 'It sheds water.', cost: 20, weight: 1 });
  add('spell', 'heron-eye', 'Heron sight', { range: 'Yourself', duration: '1 hour', notes: 'You see to the bed of any still water.' });
  add('spell', 'drowned-speech', 'Speak with the drowned', { range: 'Touch', duration: '1 turn', notes: 'One of the drowned answers three questions.' });
  // A card in Wren's pack whose notes name a prayer (#2143): its link opens the spell over the item's sheet.
  world.tables.inventory_lines.push({
    id: 'line-prayer-card', campaign_id: wren.campaign_id, actor_id: wren.id, location_id: null, library_entry_id: null, name: 'Prayer card', category: 'gear', weight_coin: 1, slots: null, stack: 1, qty: 1,
    container_line_id: null, equipped: false, how_got: 'found', cost: '', notes: '', item_data: { notes: 'In a small hand: [[spell:drowned-speech|how to speak with the drowned]].' }, source_pack_id: null, source_entry_id: null,
    charges_left: null, charges_hidden: false, charges_used: 0, spent_shown: false, last_roll: null, pinned: false, at_hand_hidden: false, approval: 'approved', per_units: 1, version: 1, created_at: '2026-10-20T10:00:00Z',
  });
  Object.assign(world.tables.library_entries.find((e) => e.id === 'entry-fen-magic')!.data as Record<string, unknown>, {
    patronKinds: [{ id: 'aunt', name: 'Aunt', disfavour: { label: 'A patron’s disfavour', ruleId: 'patrons-disfavour' } }],
    gmReference: [
      {
        id: 'patrons-disfavour',
        title: 'A patron’s disfavour',
        entries: [
          { heading: '', text: 'A Warden who breaks what the patron forbids loses favour. The GM says what is lost, and what the patron asks before it is given back.', source: 'Magic, p. 71' },
          ...(flag === 'long' ? Array.from({ length: 6 }, (_, i) => ({ heading: `Offence ${i + 1}`, text: 'A boat set alight, a lamp let die, or an eel taken twice from the one water.', source: 'Magic, p. 71' })) : []),
        ],
      },
    ],
  });
}
