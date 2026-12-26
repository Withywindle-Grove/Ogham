// The Details book's world on the layout page and in its tests (#1839; page 99, 99-P12 to P14, Q7), on the P1-like
// character with `?new=player&p1=details`:
//   &details=1    the race, the class and the patron of the frames, each with its whole entry; a trade with no `spread`,
//                 a background with one, languages with one more to learn, looks, a party, a backstory, a field of the
//                 GM's own and one kept hidden. On the patron, what only the GM may read: its `cult` and its stat block.
//   &details=long the same, with long names, a word that cannot break, a level table with many columns, and 0 and 999.
//   &details=weapons         as 1, with the setting's weapon skills on (#2212, 99-P37): one specialised, one plain, one
//                            outside the class; nothing left to choose.
//   &details=weapons-none    the same rule, nothing picked, three to choose (99-P38).
//   &details=weapons-left    one weapon both specialised and outside the class, and one choice left.
//   &details=weapons-many    eight weapons, more than the level allows: a long name, and one typed by hand.
//   &details=weapons-long    as weapons-many on `long`'s words.
// Every name and word is invented (hard rule 2).
import type { FakeWorld } from './fakeDb.ts';

const DETAILS_FLAGS = ['1', 'long', 'weapons', 'weapons-none', 'weapons-left', 'weapons-many', 'weapons-long'] as const;
export type DetailsFlag = (typeof DETAILS_FLAGS)[number];
export const isDetailsFlag = (flag: string | null): flag is DetailsFlag => DETAILS_FLAGS.some((f) => f === flag);

/** The words only the GM may read: no page of Details has them, on any device. */
export const GM_ONLY_WORDS = ['The eel-wives of the lower sluice', 'old-mother-sedge-stats', 'Armour 9, 60 hit points'];
export const LONG_PATRON = 'Old Mother Sedge of the Seventh Drowned Sluice, Keeper-of-Reedreedreedreedreedreedreedreed';

const RACE = [
  { p: 'Bog folk are born in the stilt villages of the outer marsh. They are lean and grey-eyed, and slow to trust anyone who arrives with dry boots. A bog child can pole a punt before they can run.' },
  { p: 'They bury nobody. The dead go into the black water with a lit lamp, and the family watches until the light is gone.' },
  { lead: 'Speech', text: 'Marsh' },
  { lead: 'Size', text: 'As other folk, but lighter' },
  { lead: 'Years', text: 'Seventy, if the fever spares them' },
  { list: ['Bog-born. You do not sink in mud or wet peat, whatever you carry.', 'Sees in mist. Mist and marsh smoke hide nothing from you within thirty paces.', 'Dry land. After a week away from water you sleep badly, and wake tired.'] },
  { source: 'Races, p. 12' },
];

const LEVELS = [
  ['1', '0', '1d6', '+0', '13', '14'],
  ['2', '1,300', '2d6', '+1', '12', '14'],
  ['3', '3,100', '3d6', '+1', '11', '12'],
  ['4', '5,800', '4d6', '+1', '11', '12'],
  ['5', '11,000', '5d6', '+2', '10', '11'],
];

const CLASS = (long: boolean) => [
  { p: 'Keepers of the marsh lights, who walk ahead with a lamp and a word. They swear one oath, and most of them keep it.' },
  { lead: 'Requirement', text: 'Lore 8 or more' },
  { lead: 'Prime score', text: 'Lore' },
  { lead: 'Hit dice', text: 'd6 a level' },
  { lead: 'Armour', text: 'Light only' },
  { lead: 'Weapons', text: 'Spear, knife, staff' },
  { h: 'Lamp-friend' },
  { p: 'A flame you carry does not go out in wind, rain or spray. It still burns down in its own time. A [[item:storm-lantern-book|storm lantern]] is your first charge.' },
  {
    table: long
      ? { title: 'Advancement', columns: ['Level', 'Experience', 'Hit dice', 'Attack', 'Mire', 'Drowning', 'Marsh fever', 'Will-o’-the-wisp', 'Barrow cold', 'Lamps kept'], rows: [...LEVELS.map((row) => [...row, '0', '999', '0', '999']), ['6 to 998', '600,000 more a level', '9d6+8', '+9', '0', '0', '0', '0', '0', '999'], ['999', '999,999,999', '9d6+999', '+999', '0', '0', '0', '0', '0', '999']] }
      : { title: 'Advancement', columns: ['Level', 'Experience', 'Hit dice', 'Attack', 'Mire', 'Drowning'], rows: LEVELS },
  },
  { source: 'Classes, p. 31' },
];

const PATRON = (name: string) => [
  { h: name },
  { p: 'She Who Keeps the Water, the Grey Aunt' },
  { p: 'She is drawn as a heron in a widow’s shawl, one foot in the water. Bog folk leave her the first eel of the year.' },
  { lead: 'Outlook', text: 'Neither side' },
  { lead: 'Followers', text: 'Lantern Wardens, Fen Witches' },
  { lead: 'Token', text: 'A heron feather tied with red thread' },
  { h: 'Garb' },
  { p: 'A grey shawl, worn from the first day. From the third circle of prayers, a hood of heron feathers.' },
  { h: 'Prayer' },
  { p: '“Still water, hold my name.” Said at dusk, with one hand in the water.' },
  { h: 'What she forbids' },
  { list: ['Fire on water. Never set a boat alight, not even an enemy’s.', 'Waste. Eat what you catch, or give it away.'] },
  { h: 'Marks of favour' },
  { table: { title: 'Marks', columns: ['Spell level', 'Mark'], rows: [['1', 'Your footprints fill with clear water.'], ['3', 'Herons do not rise as you pass.']] } },
  { h: 'When she walks' },
  { statLine: GM_ONLY_WORDS[2] },
  { source: 'Patrons, p. 22' },
];

type Picks = { itemId: string; specialised?: true; other?: true }[];
export const LONG_WEAPON = 'Barbed eel-lance of the Seventh Drowned Sluice, Reedreedreedreedreedreedreedreedreed';
const MANY_WEAPONS = ['Heron pike', 'Punt hook', 'Mire axe', 'Sluice hammer', LONG_WEAPON];
const manyPicks: Picks = [
  { itemId: 'reed-spear', specialised: true },
  { itemId: 'eel-knife' },
  ...MANY_WEAPONS.map((_, n) => ({ itemId: `fen-weapon-${n}` })),
  { itemId: 'Grandmother’s ladle', other: true },
];
/** The weapon skills of each world: the choices its level gives, and those made. */
const WEAPON_WORLDS: Partial<Record<DetailsFlag, { start: number; picks: Picks }>> = {
  weapons: { start: 4, picks: [{ itemId: 'reed-spear', specialised: true }, { itemId: 'eel-knife' }, { itemId: 'bog-sling' }] },
  'weapons-none': { start: 3, picks: [] },
  'weapons-left': { start: 4, picks: [{ itemId: 'bog-sling', specialised: true }, { itemId: 'eel-knife' }] },
  'weapons-many': { start: 3, picks: manyPicks },
  'weapons-long': { start: 3, picks: manyPicks },
};

/** Dresses the P1-like character (`head` details) with the entries the frames draw. */
export function addDetails(world: FakeWorld, { actor, flag }: { actor: string; flag: DetailsFlag }): void {
  const long = flag === 'long' || flag === 'weapons-long';
  const pack = 'pack-p1-fen';
  const { tables } = world;
  const entry = (kind: string, id: string) => tables.library_entries.find((e) => e.pack_id === pack && e.kind === kind && e.pack_entry_id === id)!;
  const add = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    tables.library_entries.push({ id: `entry-details-${id}`, pack_id: pack, kind, pack_entry_id: id, name, data: { id, name, ...data } });
  const dress = (kind: string, id: string, more: Record<string, unknown>) => {
    const found = entry(kind, id);
    found.data = { ...(found.data as Record<string, unknown>), ...more };
  };
  Object.assign(tables.packs.find((p) => p.id === pack)!, { extra_meta: { shortName: 'Reedmarsh setting' } });
  dress('race', 'bog-folk', { spread: { blocks: RACE }, tables: { details: ['bog-looks'] } });
  add('table', 'bog-looks', 'Bog folk looks', { gmOnly: false, die: 'd4', rows: [{ min: 1, max: 4, result: 'Hair like wet straw' }] });
  dress('class', 'lantern-warden', { spread: { blocks: CLASS(long) } });
  add('item', 'storm-lantern-book', 'Storm lantern', { notes: 'Horn panes and a brass hood.', cost: 12, weight: 2 });

  const patron = long ? LONG_PATRON : 'Old Mother Sedge';
  add('patron', 'old-mother-sedge', patron, {
    title: 'She Who Keeps the Water, the Grey Aunt',
    followers: { classes: ['lantern-warden'] },
    cult: GM_ONLY_WORDS[0],
    statBlockId: GM_ONLY_WORDS[1],
    spread: { blocks: PATRON(patron) },
  });

  const list = entry('traitList', 'fen-backgrounds-bog-folk').data as { entries: Record<string, unknown>[] };
  list.entries[0]!.spread = { blocks: [{ p: 'You know the channels and their moods, and which of them flood at dusk.' }, { lead: 'You own', text: 'An eel knife, and the smell of it.' }, { source: 'Backgrounds, p. 14' }] };
  add('traitList', 'fen-trades', 'Trades', { source: 'Trades, p. 19', entries: [{ id: 'lamp-mender', name: long ? 'Mender of lamps, sluice bells and other bright brass things' : 'Lamp-mender', blurb: 'You can mend a lamp, a lock or a bell in an hour.', notes: 'Without tools it takes a day.' }] });

  const campaign = String(tables.actors.find((a) => a.id === actor)!.campaign_id);
  const field = (key: string, label: string, order: number, more: Record<string, unknown> = {}) =>
    tables.field_definitions.push({ id: `field-details-${key}`, campaign_id: campaign, applies_to: 'pc', key, label, type: 'text', choices: [], field_group: 'Who they are', sort_order: order, show_on_card: false, hidden: false, fill: null, required: false, from_list: null, created_at: '2026-11-15T12:00:00Z', ...more });
  // The trade stands before the background, as the frame draws the two.
  field('trade', 'Trade', -1, { type: 'list', from_list: 'fen-trades' });
  field('debt', long ? 'What is owed to the sluice-keepers of the Seventh Drowned Causeway' : 'Debt', 90);
  field('curse', 'Curse', 91, { hidden: true });
  Object.assign(tables.field_definitions.find((f) => f.campaign_id === campaign && f.key === 'background')!, { type: 'list', from_list: 'fen-backgrounds-{race}' });

  const who = tables.actors.find((a) => a.id === actor)!;
  Object.assign(who, {
    creation: { patron: { id: 'old-mother-sedge', name: patron } },
    fields: { ...(who.fields as Record<string, unknown>), languages: 'Fen common, Deep croak, Old lantern', trade: 'lamp-mender', debt: long ? '999,999 pearls, and 0 of them paid' : 'Nine pearls to the ferryman.', curse: 'The drowned know his name', _details: { tables: { 'bog-looks': 'Hair like wet straw' } } },
  });

  const weapons = WEAPON_WORLDS[flag];
  if (!weapons) return;
  dress('rulesSet', 'fen-rules', {
    weaponProficiency: {
      option: 'fen-weapon-drill',
      note: 'You learn the weapons you train with. In your hands any other weapon is a stick.',
      byCategory: { martial: { start: weapons.start, gainEvery: 9, penalty: -3 } },
      specialisation: { option: 'fen-weapon-drill=on-drill-master', categories: ['martial'], cost: 2, bonus: { attack: 2, damage: 1 }, note: 'One weapon may take two of your choices. You strike surer with it, and harder.' },
      restrictedWeapons: { option: 'fen-odd-weapons', note: 'Any weapon may be used, clumsily.' },
      source: 'Weapon training, p. 44',
    },
  });
  const choices = (...ids: string[]) => ({ default: 'off', changeLater: 'allow', choices: ids.map((id) => ({ id, name: id })) });
  add('option', 'fen-weapon-drill', 'Weapon drill', choices('off', 'on', 'on-drill-master'));
  add('option', 'fen-odd-weapons', 'Odd weapons', choices('off', 'on'));
  dress('class', 'lantern-warden', { weaponsAllowed: { mode: 'tags', allowTags: ['Melee'] } });
  MANY_WEAPONS.forEach((name, n) => add('item', `fen-weapon-${n}`, name, { category: 'weapon', slot: 'hand', weapon: { damage: '1d6', qualities: ['Melee'] }, weaponTags: ['Melee'] }));
  Object.assign(tables.campaign_packs.find((p) => p.campaign_id === campaign && p.pack_id === pack)!, { option_choices: { 'fen-weapon-drill': 'on-drill-master', 'fen-odd-weapons': 'on' } });
  who.weapon_skills = weapons.picks;
}
