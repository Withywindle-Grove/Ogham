// The Reference book's world on the layout page and in its tests (#1840; page 99, 99-P15 to P17, U2, Q8, Q9), on the
// P1-like character with `?new=player&p1=details`:
//   &reference=1    the setting's four chapters: rules, classes, races; a supplement with a rule and two classes of its
//                   own; a class and a rule that options switch off; in the middle of the first chapter a rule the GM
//                   keeps; and a second supplement, with marks, that the campaign does not use; and, for the links to
//                   a rule (#2373), an ability that names "Deep dark", a rule with no mark, so in no chapter;
//   &reference=long the same with long names, a word that cannot break, a level table with many columns, and 0 and 999.
// Every name and word is invented (hard rule 2).
import type { FakeWorld } from './fakeDb.ts';

const REFERENCE_FLAGS = ['1', 'long'] as const;
export type ReferenceFlag = (typeof REFERENCE_FLAGS)[number];
export const isReferenceFlag = (flag: string | null): flag is ReferenceFlag => REFERENCE_FLAGS.some((f) => f === flag);

/** The title and the words of the rule that the GM keeps, in the first chapter. */
export const REFERENCE_GM_WORDS = ['What the drowned pay for', 'One in nine hears the bell under the water'];
/** What only the supplement the campaign does not use has. */
export const REFERENCE_UNUSED_WORDS = ['The Dry Almanac', 'Salt walkers', 'Counting dunes'];
export const LONG_CHAPTER = 'Rising in level, and what the marsh asks of those who do';
export const LONG_RULE = 'Marsh childhoods, and what each of the Seven Drowned Cairns remembers of Reedreedreedreedreedreedreedreed';

const mark = (chapter: string, place: number) => ({ rulesFor: 'character', chapter, place });
const LEVELS = [
  ['1', '0', '1d6', '+0', '13', '14'],
  ['2', '1,300', '2d6', '+1', '12', '14'],
  ['3', '3,100', '3d6', '+1', '11', '12'],
  ['4', '5,800', '4d6', '+1', '11', '12'],
  ['5', '11,000', '5d6', '+2', '10', '11'],
];
const table = (long: boolean) =>
  long
    ? { title: 'Advancement', columns: ['Level', 'Experience', 'Hit dice', 'Attack', 'Mire', 'Drowning', 'Marsh fever', 'Will-o’-the-wisp', 'Barrow cold', 'Lamps kept'], rows: [...LEVELS.map((row) => [...row, '0', '999', '0', '999']), ['999', '999,999,999', '9d6+999', '+999', '0', '0', '0', '0', '0', '999']] }
    : { title: 'Advancement', columns: ['Level', 'Experience', 'Hit dice', 'Attack', 'Mire', 'Drowning'], rows: LEVELS };

const WARDEN = (long: boolean) => [
  { p: 'Keepers of the marsh lights, who walk ahead with a lamp and a word. They swear one oath, and most of them keep it.' },
  { lead: 'Requirement', text: 'Lore 8 or more' },
  { lead: 'Prime score', text: 'Lore' },
  { lead: 'Hit dice', text: 'd6 a level' },
  { lead: 'Armour', text: 'Light only' },
  { lead: 'Weapons', text: 'Spear, knife, staff' },
  { h: 'Lamp-friend' },
  { p: 'A flame you carry does not go out in wind, rain or spray. It still burns down in its own time. A [[item:storm-lantern-book|storm lantern]] is your first charge.' },
  { table: table(long) },
  { source: 'Classes, p. 18' },
];
const PIRATE = [
  { p: 'Thieves of the slow water. They take a toll from anyone with a dry boat, and a song from anyone without.' },
  { lead: 'Requirement', text: 'Nimbleness 7 or more' },
  { lead: 'Prime score', text: 'Nimbleness' },
  { lead: 'Hit dice', text: 'd6 a level' },
  { lead: 'Armour', text: 'None' },
  { h: 'Sure feet' },
  { p: 'You never fall from a boat, a rope or a wet plank.' },
  { h: 'Toll' },
  { p: 'Once a day, name a small price for safe passage. Those who hear it must pay, refuse or turn back.' },
  { table: table(false) },
  { source: 'p. 14' },
];
const MAKING = [
  { p: 'Take a clean sheet and work down this list. It takes a quarter of an hour, and less the second time.' },
  { list: ['Roll your scores. Roll 4d4 for each, from Muscle to Charm.', 'Choose a race. Check that your scores meet its requirement.', 'Choose a class. Some races bar some classes.', 'Roll hit points. Roll your class’s die and add the modifier for Grit.', 'Buy gear. You start with 45 herons and a lamp.'], numbered: true },
  { h: 'Poor scores' },
  { p: 'If your scores add up to less than 50, the GM may let you roll all six again.' },
];

/** The rule an ability names (#2373): a heading, a list, a table and a link to another rule. */
const DEEP_DARK = [
  { p: 'Where no lamp has burned for a day, the dark is deep. Eyes that see at night see nothing here.' },
  { h: 'A light in it' },
  { list: ['A lamp shows half as far.', 'A candle shows only the hand that holds it.'] },
  { table: { title: 'What a light shows', columns: ['Light', 'In the dark', 'In deep dark'], rows: [['Candle', '10 paces', '0'], ['Lamp', '30 paces', '15 paces'], ['Beacon', '999 paces', '500 paces']] } },
  { p: 'In a hard year it lasts longer: see [[rule:winter-nights|Winter nights]].' },
];

/** Gives the P1-like character's campaign its marked rules, and a supplement's. */
export function addReference(world: FakeWorld, { gm, campaign, flag }: { gm: string; campaign: string; flag: ReferenceFlag }): void {
  const long = flag === 'long';
  const { tables } = world;
  const fen = 'pack-p1-fen';
  const eel = 'pack-p1-eel';
  const dry = 'pack-p1-dry';
  const add = (pack: string, kind: string, id: string, name: string, data: Record<string, unknown>) =>
    tables.library_entries.push({ id: `entry-reference-${pack}-${id}`, pack_id: pack, kind, pack_entry_id: id, name, data: { id, name, ...data } });
  const rule = (pack: string, id: string, title: string, blocks: unknown[], source: string, more: Record<string, unknown>) =>
    add(pack, 'gmReferencePanel', id, title, { title, entries: [{ text: { blocks }, source }], ...more });
  const plain = (id: string, title: string, words: string, place: number, more: Record<string, unknown> = {}) => rule(fen, id, title, [{ p: words }], 'Your character, p. 9', { ...mark('your-character', place), ...more });
  const pack = (id: string, name: string, meta: Record<string, unknown>) =>
    tables.packs.push({ id, owner_user_id: gm, campaign_id: null, name, version: '0.1', kind: 'setting', format_version: 3, source: 'Invented for layout checks', notes: '', updated_at: '2026-12-22T12:00:00Z', extra_meta: { requires: ['reedmarsh'], ...meta } });

  // The setting: its groups are the chapters; the marked groups of classes and of races bring each of theirs.
  Object.assign(tables.packs.find((p) => p.id === fen)!, {
    format_version: 3,
    extra_meta: {
      id: 'reedmarsh',
      shortName: 'Reedmarsh setting',
      $groups: [
        { id: 'your-character', name: 'Your character' },
        { id: 'classes', name: 'Classes', ...mark('classes', 1) },
        { id: 'races', name: 'Races', ...mark('races', 1) },
        { id: 'rising', name: long ? LONG_CHAPTER : 'Rising in level' },
      ],
      $parts: [
        { id: 'class-list', name: 'The classes', kind: 'rules', group: 'classes' },
        { id: 'race-list', name: 'The races', kind: 'rules', group: 'races' },
        { id: 'marsh-rules', name: 'Marsh rules', kind: 'rules', group: 'rising' },
        { id: 'winter-rules', name: 'Winter rules', kind: 'rules', group: 'rising', ...mark('rising', 3) },
      ],
    },
  });
  for (const entry of tables.library_entries.filter((e) => e.pack_id === fen && (e.kind === 'class' || e.kind === 'race'))) {
    entry.data = { ...(entry.data as Record<string, unknown>), part: entry.kind === 'class' ? 'class-list' : 'race-list', ...(entry.pack_entry_id === 'lantern-warden' ? { spread: { blocks: WARDEN(long) } } : {}) };
  }
  if (!tables.library_entries.some((e) => e.pack_entry_id === 'storm-lantern-book')) add(fen, 'item', 'storm-lantern-book', 'Storm lantern', { notes: 'Horn panes and a brass hood.', cost: 12, weight: 2 });
  // Written out of their order: a place says where each stands.
  plain('outlook', 'Outlook', 'Say which side you lean to, or neither.', 6);
  rule(fen, 'making', 'Making a character', MAKING, 'Your character, p. 8', mark('your-character', 1));
  plain('scores', 'Scores', 'Six scores, from 3 to 18: Muscle, Nimbleness, Grit, Lore, Sense and Charm.', 2);
  plain('drowned', REFERENCE_GM_WORDS[0]!, `${REFERENCE_GM_WORDS[1]}.`, 3, { gmOnly: true });
  plain('tongues', 'Languages', 'You speak Marsh, and one more for each point of your modifier for Lore.', 4);
  plain('hit-points', 'Hit points', 'At 0 you go under. The marsh does not give back what it has taken.', 5);
  plain('trades', 'Trades', 'Before the marsh called, you worked. Roll or choose.', 7);
  rule(fen, 'gaining', 'Gaining a level', [{ p: 'When your experience is enough, sleep one night under a roof. You wake a level higher.' }], 'Rising in level, p. 31', mark('rising', 1));
  rule(fen, 'deep-dark', 'Deep dark', DEEP_DARK, 'The dark, p. 40', {});
  rule(fen, 'winter-nights', 'Winter nights', [{ p: 'A lamp burns for half its time.' }], 'The dark, p. 41', { option: 'hard-winters=on' });
  for (const entry of tables.library_entries.filter((e) => e.pack_id === fen && e.pack_entry_id === 'lantern-warden')) {
    const data = entry.data as { abilities: { name: string; note: string }[] };
    entry.data = { ...data, abilities: data.abilities.map((a) => (a.name === 'Steady flame' ? { ...a, note: `${a.note} See [[rule:deep-dark|Deep dark]].` } : a)) };
  }
  add(fen, 'option', 'hard-winters', 'Hard winters', { part: 'winter-rules', notes: 'Each winter in the marsh costs one point of Grit, or a friend.', source: 'Rising in level, p. 33', default: 'off', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] });

  // The supplement: its rule and its two classes stand in the setting's chapters.
  pack(eel, 'The Eel Market, issue 2', { id: 'eel-market', shortName: 'The Eel Market, issue 2', $parts: [{ id: 'eel-classes', name: 'Two classes', kind: 'rules', ...mark('classes', 1) }] });
  rule(eel, 'childhoods', long ? LONG_RULE : 'Marsh childhoods', [{ p: 'Roll once for what the water taught you before you were nine.' }, { table: { title: 'Childhoods', die: 'd4', columns: ['Roll', 'The water taught you'], rows: [['1', 'To hold your breath'], ['2–3', 'To mend a net'], ['4', long ? '999 songs, and 0 of them cheerful' : 'To be quiet']] } }], 'p. 11', mark('your-character', 1));
  add(eel, 'class', 'bog-alchemist', 'Bog Alchemist', { part: 'eel-classes', spread: { blocks: [{ p: 'They boil what others step over, and sell it by the spoon.' }, { source: 'p. 12' }] } });
  add(eel, 'class', 'punt-pirate', 'Punt Pirate', { part: 'eel-classes', spread: { blocks: PIRATE } });
  tables.campaign_packs.push({ id: 'campaign-pack-p1-eel', campaign_id: campaign, pack_id: eel, option_choices: {}, overrides: {}, priority: 3 });

  // Its owner has it; this campaign does not use it.
  pack(dry, REFERENCE_UNUSED_WORDS[0]!, { id: 'dry-almanac' });
  rule(dry, 'salt-walkers', REFERENCE_UNUSED_WORDS[1]!, [{ p: 'They walk by night.' }], 'p. 2', mark('classes', 1));
  rule(dry, 'dunes', REFERENCE_UNUSED_WORDS[2]!, [{ p: 'Count them twice.' }], 'p. 3', mark('Dunes', 1));
}
