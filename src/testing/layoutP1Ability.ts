// An ability written in pf-18's blocks on the shared P1-like character (FX2-9, #750; page 72, frame 72-B2, approved
// 2026-12-07). `?p1=abilitybook`: the Lantern Warden's Quell the drowned as the frame draws it (sub-headings, a list, a
// book table, two of its three uses spent), and the Bog folk's Reed sense, a second one without uses, with every other
// kind of block (labelled lines, a numbered list, a box, a table the setting holds); and Heron call, the power of an
// omen picked from a list, its uses back each rest. `?p1=abilitybookmessy`: Quell named
// at 48 letters, its table 40 rows long with a wide last row, its uses 999 a day with 998 spent. All invented (hard
// rule 2). `?p1=abilitybookfresh`: as `abilitybook`, with no play row yet, so no use spent and nothing pinned (#2210). A link to a thing the setting holds (the storm lantern) opens its entry; one to a rule, or to a thing this
// player's read lacks (the sunken bell), stays its label.

import type { FakeWorld } from './fakeDb.ts';

type Data = Record<string, unknown>;

export const ABILITY_BOOK_HEADS = ['abilitybook', 'abilitybookmessy', 'abilitybookfresh'] as const;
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
  if (kind === 'class' && data.id === 'lantern-warden') return { ...data, abilities: [...abilities, quell(head === 'abilitybookmessy')] };
  if (kind === 'race' && data.id === 'bog-folk') return { ...data, abilities: [...abilities, reedSense(), ...(head === 'abilitybookmessy' ? [{ name: MUD_STRIDE, uses: { count: 4, per: 'rest' } }] : [])] };
  return data;
}

/** The play row's part for these heads: both abilities pinned, and Quell's uses spent but one. */
export const abilityBookPlay = (head: string): Data => {
  if (!isAbilityBookHead(head)) return {};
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
