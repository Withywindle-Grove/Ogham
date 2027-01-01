// An ability written in pf-18's blocks on the shared P1-like character (FX2-9, #750; page 72, frame 72-B2, approved
// 2026-12-07). `?p1=abilitybook`: the Lantern Warden's Quell the drowned as the frame draws it (sub-headings, a list, a
// book table, two of its three uses spent), and the Bog folk's Reed sense, a second one without uses, with every other
// kind of block (labelled lines, a numbered list, a box, a table the setting holds); and Heron call, the power of an
// omen picked from a list, its uses back each rest. `?p1=abilitybookmessy`: Quell named
// at 48 letters, its table 40 rows long with a wide last row, its uses 999 a day with 998 spent. All invented (hard
// rule 2). `?p1=abilitybookfresh`: as `abilitybook`, with no play row yet, so no use spent and nothing pinned (#2210). A link to a thing the setting holds (the storm lantern) opens its entry; one to a rule, or to a thing this
// player's read lacks (the sunken bell), stays its label.
// `?p1=citedtables` (#2530, #570): three abilities of the Lantern Warden that cite tables: Armour of light with its table
// of 15 levels and 10 columns, Flare of light (pinned, two uses) with a table by spans of levels and one that is rolled on, and
// Warden's oath, plain words with a line break.

import type { FakeWorld } from './fakeDb.ts';

type Data = Record<string, unknown>;

export const ABILITY_BOOK_HEADS = ['abilitybook', 'abilitybookmessy', 'abilitybookfresh', 'citedtables'] as const;
const isAbilityBookHead = (head: string): boolean => (ABILITY_BOOK_HEADS as readonly string[]).includes(head);

export const QUELL = 'Quell the drowned';
/** The same named at 48 letters (`abilitybookmessy`). */
export const LONG_QUELL = 'Quell the drowned of the Seven Sunken Causeways!';
export const REED_SENSE = 'Reed sense';
/** An ability with four uses, none spent, and no words from its pack (`abilitybookmessy`). */
export const MUD_STRIDE = 'Mud stride';

const QUELLING = [
  ['3 or less', 'Nothing answers.'],
  ['4 to 8', 'The weakest falter and draw back.'],
  ['9 to 11', 'The weakest sink back into the water.'],
  ['12', 'All within the light sink back.'],
];
const LONG_QUELLING = [
  ...Array.from({ length: 39 }, (_, i) => [`${i * 25} to ${i * 25 + 24}`, `${i + 1} of the drowned falter and draw back.`]),
  ['975 to 999', 'All within the light of the [[item:storm-lantern|storm lantern]] sink back into the black water below the causeway, and none of them rises again before the next new moon.'],
];

/** Quell the drowned, as a pack writes it: frame 72-B2's words. */
export const quell = (messy = false): Data => ({
  name: messy ? LONG_QUELL : QUELL,
  blurb: 'Holds the restless dead back with a raised light.',
  note: {
    blocks: [
      { p: 'The warden lifts a lit [[item:storm-lantern|storm lantern]] and names the drowned. The restless dead within its light must answer (see [[rule:restless-dead|Restless dead]]).' },
      { h: 'How it is done' },
      { list: ['Hold a lit light in one hand.', 'Speak the name of the water that took them.', 'Roll 2d6 and read the table.'] },
      { h: 'What answers' },
      { table: { title: 'Quelling', columns: ['Roll', 'The dead'], rows: messy ? LONG_QUELLING : QUELLING } },
    ],
  },
  uses: { count: messy ? 999 : 3, per: 'day' },
  source: 'p. 22',
});

/** Reed sense: no uses, and the kinds of block Quell has not. */
export const reedSense = (): Data => ({
  name: REED_SENSE,
  blurb: 'Reads the reeds.',
  note: {
    blocks: [
      { lead: 'Range', text: 'As far as the reeds stand.' },
      { lead: 'It fails.', text: 'In a dead calm.' },
      { p: 'Bog folk read the reeds as others read a road, by a [[item:storm-lantern|storm lantern]].' },
      { list: ['Kneel at the water.', 'Listen for ten breaths.'], numbered: true },
      { box: [{ p: 'The reed bends before the [[item:sunken-bell|sunken bell]] rings.' }], title: 'Old saying' },
      { tableRef: REED_TABLE.id },
      { source: 'After a song of the deep fen.' },
    ],
  },
});

export const ARMOUR_OF_LIGHT = 'Armour of light';
export const FLARE = 'Flare of light';
export const OATH = 'Warden’s oath';
/** What a citing text says, and the line of Warden's oath that starts after its line break (`citedtables`). */
export const ADVANCEMENT = 'Lantern Warden Advancement';
export const OATH_LINES = ['Swear by the lamp.', 'The lamp hears it.'] as const;

const XP = [0, 1500, 3000, 6000, 12000, 24000, 48000, 96000, 190000, 290000, 390000, 490000, 590000, 690000, 790000];
/** Invented figures, a row for each of 15 levels, as the drawing of #2530 has them. */
const ADVANCEMENT_ROWS = XP.map((xp, i) => {
  const third = Math.floor(i / 3);
  return [String(i + 1), xp.toLocaleString('en'), i === 0 ? '1d6' : i < 10 ? '+1d6' : '+1', `+${third}`, `+${1 + Math.floor((i + 1) / 4)}`, ...[12, 13, 14, 15, 16].map((save) => String(save - third))];
});

/** The abilities that cite tables, each table straight after the words that cite it (`citedtables`). */
const CITING: Data[] = [
  {
    name: ARMOUR_OF_LIGHT,
    source: 'p. 21',
    note: {
      blocks: [
        { p: `The light that a warden carries turns blows aside. It gives a warden a bonus to Armour Class, depending on their Level. See the ${ADVANCEMENT} table.` },
        { table: { title: ADVANCEMENT, columns: ['Level', 'XP', 'Hit Points', 'Attack', 'AC Bonus', 'Mire', 'Venom', 'Snare', 'Flame', 'Hex'], rows: ADVANCEMENT_ROWS } },
      ],
    },
  },
  {
    name: FLARE,
    source: 'p. 21',
    uses: { count: 2, per: 'day' },
    note: {
      blocks: [
        { p: 'The lantern flares.\nAll who see it look away, as far as the table below gives.' },
        { table: { title: 'Reach of the flare', columns: ['Level', 'Reach'], rows: [['1 to 2', '10 paces'], ['3 to 5', '20 paces'], ['6+', '40 paces']] } },
        { p: 'Then roll on the table of sparks.' },
        { table: { title: 'Sparks', die: 'd4', columns: ['d4', 'What they do'], rows: [['1-2', 'They go out.'], ['3-4', 'They light one thing.']] } },
      ],
    },
  },
  { name: OATH, source: 'p. 20', note: OATH_LINES.join('\n') },
];

/** The table Reed sense names (`tableRef`), an entry of the setting that its pack lets the players read (`gmOnly` off). */
export const REED_TABLE = {
  id: 'reed-signs',
  name: 'Reed signs',
  die: 'd4',
  gmOnly: false,
  rows: [
    { min: 1, max: 3, result: 'A boat.' },
    { min: 4, max: 4, result: 'Something without a boat.' },
  ],
};

/** The class's or kindred's entry with its ability in blocks, for these heads; any other entry, or head, as it is. */
export function withAbilityBook(head: string, kind: string, data: Data): Data {
  if (!isAbilityBookHead(head)) return data;
  const abilities = Array.isArray(data.abilities) ? (data.abilities as Data[]) : [];
  if (head === 'citedtables') return kind === 'class' && data.id === 'lantern-warden' ? { ...data, abilities: [...CITING, ...abilities] } : data;
  if (kind === 'class' && data.id === 'lantern-warden') return { ...data, abilities: [...abilities, quell(head === 'abilitybookmessy')] };
  if (kind === 'race' && data.id === 'bog-folk') return { ...data, abilities: [...abilities, reedSense(), ...(head === 'abilitybookmessy' ? [{ name: MUD_STRIDE, uses: { count: 4, per: 'rest' } }] : [])] };
  return data;
}

/** The play row's part for these heads: both abilities pinned, and Quell's uses spent but one. */
export const abilityBookPlay = (head: string): Data => {
  if (!isAbilityBookHead(head)) return {};
  if (head === 'citedtables') return { pins: [{ kind: 'trait', key: FLARE }], uses_spent: { [FLARE]: 1 } };
  const messy = head === 'abilitybookmessy';
  const name = messy ? LONG_QUELL : QUELL;
  return { pins: [name, REED_SENSE].map((key) => ({ kind: 'trait', key })), uses_spent: { [name]: messy ? 998 : 2, [HERON_CALL]: 1 } };
};

/** The power of the omen picked from a list (`abilitybook`), whose uses come back each rest: one of three spent. */
export const HERON_CALL = 'Heron call';
const OMENS = { id: 'p1-heron-omens', name: 'Heron omens', entries: [{ id: 'heron-marked', name: 'Heron-marked', abilities: [{ name: HERON_CALL, note: 'A heron answers from the reeds.', uses: { count: 3, per: 'rest' } }] }] };

/** What these heads add beside the class and the kindred: the table Reed sense names, and the picked omen. */
export function addAbilityBook(world: FakeWorld, campaign: string, actorId: string, entry: (kind: string, data: Data) => unknown, head: string): void {
  if (!isAbilityBookHead(head)) return;
  entry('table', REED_TABLE);
  entry('traitList', OMENS);
  world.tables.field_definitions.push({ id: 'field-p1-marked', campaign_id: campaign, applies_to: 'pc', key: 'marked', label: 'Marked by', type: 'list', choices: [], field_group: 'Who they are', sort_order: 99, show_on_card: false, hidden: false, fill: null, required: false, from_list: OMENS.id, created_at: '2026-11-15T12:00:00Z' });
  const actor = world.tables.actors.find((a) => a.id === actorId)!;
  actor.fields = { ...(actor.fields as Data), marked: 'heron-marked' };
}
