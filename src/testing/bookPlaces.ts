// The jetty as a pack marks it for the Scene (PF1), for the layout page (`&bookRows=1|folds|long|pictures|picturesLong`) and the
// gallery's specimen (#1671): `1` the words of page 97 (97-G1, 97-H2), `folds` the long store of page 102 (102-G1, 102-G2,
// 102-H1) with its headings, `long` the messy one, with the longest text, names and numbers; `pictures` and `picturesLong`
// the last two with pictures in their text (#2043); `marks` the book's bold, italic and underlined words (#2366);
// `treasure` rows that give (#2383); `stack` stacks to give from (#2384, stackPlace.ts). Invented (hard rule 2).
import { NAMED } from './bookPlaceNamed.ts';
import { REQUESTS } from './bookPlaceRequests.ts';
import { SMALL } from './bookPlaceSmall.ts';
import { BINS_ALT, CRAB_ALT, LAMPS_ALT } from './shownPictures.ts';
import { STACK } from './stackPlace.ts';

export interface BookPlace {
  /** What the place's pack entry gets on top of its own. */
  place: Record<string, unknown>;
  /** The entries its boxes and tables name. */
  entries: readonly { kind: string; id: string; name: string; data: Record<string, unknown> }[];
}

const RISES = {
  kind: 'table',
  id: 'what-rises',
  name: 'What rises',
  data: {
    die: 'd6',
    rows: ['Nothing. The bell stills.', 'A shoal of silver eels.', 'A drowned sailor’s boot.', 'Two tide crabs, hungry.', 'A sealed bottle with a map inside.', 'The bog lurker, rising.'].map((result, at) => ({ min: at + 1, max: at + 1, result, ...(at === 3 ? { statBlockIds: [{ statBlockId: 'tide-crab', count: '2' }] } : {}) })),
  },
};
/** The creature of 97-G32, with its picture (the layout page keeps the file with the pack: shownPictures.ts). */
const CRAB = {
  kind: 'statBlock',
  id: 'tide-crab',
  name: 'Tide crab',
  data: {
    description: 'A clicking shore scavenger.',
    fields: { AC: '4', HD: '1 (5 hp)', Att: '1 × pincer (1d4)', MV: '60′ (20′)', ML: '6', XP: '10', 'No.': '2d4' },
    abilities: [
      { name: 'Grip', note: 'A pincer that hits holds fast. The victim cannot move until it breaks free.' },
      { name: 'Shell', note: 'Blunt weapons do half damage.' },
      { name: 'Tide-bound', note: 'Flees back to the water when the tide turns.' },
    ],
    imageId: 'art-crab',
    imageAlt: CRAB_ALT,
  },
};
const LANTERN = { kind: 'item', id: 'drowned-lantern', name: 'Drowned lantern', data: { description: 'Burns under water for one hour a day. While lit, no one within 10′ can drown.' } };
/** The person of 97-G29, with what he carries. */
const ODO = { kind: 'npc', id: 'odo-marsh', name: 'Odo Marsh', data: { role: 'A tired smuggler.', statBlockId: 'odo-stats', holds: [{ itemId: 'drowned-lantern' }, { itemId: 'odo-club' }, { text: '12 herons', coins: { heron: 12 } }] } };
const ODO_STATS = {
  kind: 'statBlock',
  id: 'odo-stats',
  name: 'Odo Marsh',
  data: { fields: { AC: '7', HD: '1 (4 hp)', Att: '1 × club (1d4)', MV: '90′ (30′)', ML: '7', XP: '10' }, abilities: [{ name: 'Boatman', note: 'never capsizes in calm water.' }] },
};
const CLUB = { kind: 'item', id: 'odo-club', name: 'Club', data: { category: 'weapon' } };

const DAGGER = { kind: 'item', id: 'glass-dagger', name: 'Glass dagger', data: { category: 'weapon', description: 'A blade of cloudy green glass, cold to the touch.' } };
/** `&heldMagic=1|messy`: the person of `entries` also carries the dagger of 97-G31; `messy`, a long name and twelve properties. */
export function withHeldMagic(entries: BookPlace['entries'], messy: boolean): BookPlace['entries'] {
  const runes = Array.from({ length: 9 }, (_, at) => ({
    id: `rune-${at}`,
    lead: `Rune ${at + 1}`,
    text: at === 0 ? 'Whoever holds it at low water hears the ferrymen of the Outer Bar call the count of the drowned, from 0 to 999, and may ask them one question before the tide turns.' : 'It glows at the turn of the tide.',
  }));
  const held = {
    itemId: 'glass-dagger',
    text: messy ? 'Green glass dagger in a sharkskin sheath with a cracked bone clasp' : 'Green glass dagger',
    note: 'Wrapped in oilcloth, in his boot',
    magicItem: {
      name: messy ? 'Tideglass of the Nine Drowned Wardens and the Long Sedge Bell' : 'Tideglass dagger',
      properties: [
        { id: 'keen', lead: 'Keen', text: '+1 to hit and damage.' },
        { id: 'gill-breath', lead: 'Gill-breath', text: 'Once a day, the holder breathes water for one turn.' },
        { id: 'curse', lead: 'Curse', text: 'The holder can never swim. In deep water they sink like a stone.' },
        ...(messy ? runes : []),
      ],
    },
  };
  return [...entries.map((e) => (e.kind === 'npc' ? { ...e, data: { ...e.data, holds: [held, ...((e.data.holds as unknown[] | undefined) ?? [])] } } : e)), DAGGER];
}

const PLAIN: BookPlace = {
  place: {
    rules: [
      {
        id: 'slick-planks',
        name: 'Slick planks',
        text: 'Anyone who runs on the jetty saves or slides into the water.',
        button: { icon: 'water-splash', words: 'Someone slipped' },
        hits: { ask: 'Who slipped?', done: 'in the water', condition: 'drenched' },
      },
    ],
    gm: {
      text: {
        blocks: [
          { id: 'piles', aloud: true, p: 'Black piles lean into the tide. A lantern burns beside a sleeping [[npc:odo-marsh|ferryman]], and something glints in the [[rule:straw|straw]] by his boots. Out past the last pile, a [[rule:bell-buoy|bell buoy]] knocks.' },
          { id: 'straw', lead: 'Straw', text: 'Hides a purse: 34 herons and a silver thimble.' },
          { id: 'bell-buoy', lead: 'Bell buoy', text: 'Rings when anything swims beneath it. Roll on [[table:what-rises|What rises]] each time it rings.' },
          { id: 'ferryman', lead: 'Ferryman', text: 'Odo Marsh, 52, drowsy smuggler. Mended blue coat, one gold tooth, a [[item:drowned-lantern|drowned lantern]] at his side.' },
          { list: ['Wants: a dry bed and no questions.', 'Fears: the harbour watch.', 'If woken: offers passage to the island for 10 herons.'] },
          {
            title: 'Danger',
            box: [{ p: 'Each turn, on a 1 in 6, two [[statBlock:tide-crab|tide crabs]] scuttle up from the shallows.' }, { statLine: 'Tide crab: AC 4, HD 1 (5 hp), Att 1 × pincer (1d4), MV 60′ (20′), ML 6, XP 10.', statBlockId: 'tide-crab' }],
            tap: { fight: ['tide-crab'] },
          },
          { title: 'Slick planks', box: [{ p: 'Anyone who runs on the jetty saves or slides into the water.' }], tap: { rule: 'slick-planks' } },
          { title: 'Odo Marsh', box: [{ p: 'A tired smuggler.' }, { statLine: 'AC 7, HD 1 (4 hp), Att 1 × club (1d4), MV 90′ (30′), ML 7, XP 10.', statBlockId: 'odo-stats' }, { list:['Boatman: never capsizes in calm water.'] }], tap: { npc: 'odo-marsh' } },
          { title: 'Drowned lantern', box: [{ p: 'Burns under water for one hour a day. While lit, no one within 10 ft can drown.' }], tap: { item: 'drowned-lantern' } },
          { id: 'rises', tableRef: 'what-rises' },
        ],
      },
    },
  },
  entries: [RISES, CRAB, LANTERN, ODO, ODO_STATS, CLUB, { kind: 'condition', id: 'drenched', name: 'Drenched', data: { notes: 'Wet to the skin.' } }, { kind: 'condition', id: 'numbed', name: 'Numbed', data: { notes: 'Drops what they hold.', duration: { formula: '1d4', unit: 'turn' } } }],
};

const FOLDS: BookPlace = {
  place: {
    gm: {
      text: {
        blocks: [
          { id: 'beams', aloud: true, p: 'Low beams (hung with old nets). Split barrels (salt crusts their hoops).' },
          { h: '2 Drifting Lamps' },
          { id: 'lamps', aloud: true, p: 'Two lit lamps drift under the beams (slowly, side by side). Wet brass (cold to the touch).' },
          { id: 'touching', lead: 'Touching a lamp', text: 'It goes out, and lights again a minute later at the far wall.' },
          { id: 'leaving', lead: 'Leaving the room', text: 'The lamps follow as far as the door.' },
          { h: 'Crack in the Floor' },
          { id: 'crack', aloud: true, p: 'A crack as wide as a hand (cold air rises from it).' },
          { h: 'Salt Bins' },
          { id: 'bins', aloud: true, p: 'Four long bins of black oak (lids nailed down). A letter burnt into each lid.' },
          { id: 'prising', lead: 'Prising a lid', text: 'Takes one person a turn, and can be heard next door.' },
          { h: 'Chalk Marks' },
          { id: 'chalk', p: 'Nine tallies on the north wall, the last one fresh.' },
          { h: 'Under the Bins' },
          { id: 'hollow', p: 'A hollow under the third bin holds 12 herons in a wet sock.' },
          { source: 'pp. 6-7' },
        ],
      },
    },
  },
  entries: [],
};

const LONG_NAME = 'Bartholomew Underhill of the Nine Drowned Tides and the Long Sedge Causeway';
const TIDES = 'The weir keeper writes down every eel that passes the seaward gate, and every boat, and the name of whoever is in it. ';

/** A d100 table of many rows under Tables (#1675): long words, a note, a table that a row opens, a creature no pack has. */
const LONG_RISES = {
  kind: 'table',
  id: 'long-rises',
  name: `What rises when the bell of ${LONG_NAME} rings`,
  data: {
    die: 'd100',
    rows: Array.from({ length: 25 }, (_, at) => ({
      min: at * 4 + 1,
      max: at * 4 + 4,
      result: ['Nothing.', TIDES, 'Saltmarshwatchtowerstairsofthedrownedwardensoffenwick', '999 eels'][at % 4],
      ...(at === 1 ? { note: 'Once a night.' } : at === 2 ? { tableId: 'long-deep' } : at === 3 ? { statBlockId: 'pale-eel-of-the-outer-bar' } : {}),
    })),
  },
};
const LONG_DEEP = { kind: 'table', id: 'long-deep', name: 'The deep', data: { die: 'd4', columns: ['By day', 'By night'], rows: [{ min: 1, max: 4, results: ['0 eels', 'A cold bell'] }] } };

const LONG: BookPlace = {
  place: {
    tableIds: ['long-rises'],
    treasure: [{ text: 'Iron nail', qty: 999, hoard: 'The strongbox of the Drowned Wardens of Saltwick' }],
    gm: {
      text: {
        blocks: [
          { id: 'aloud', aloud: true, p: `${TIDES.repeat(5)}Out past the last pile, a [[rule:bell|bell buoy of the Outer Bar and the Lantern Coast]] knocks.` },
          { id: 'long', lead: `The ledger of ${LONG_NAME}`, text: `${TIDES.repeat(14)}The last line says who paid.` },
          { id: 'steps', numbered: true, list: ['Lift the third plank from the landward end, which gives a hand’s breadth under a loaded cart.', 'Count to 999.', 'Take 0 herons, or all of them.'] },
          { id: 'seaward', h: 'Under the seaward half, where the planks are nailed and not pegged' },
          { id: 'word', p: 'Saltmarshwatchtowerstairsofthedrownedwardensoffenwickandtheouterbar is cut into the pile.' },
          {
            title: 'Danger',
            box: [
              { p: `999 [[statBlock:long-crab|${LONG_NAME}]] rise at once. ${TIDES}` },
              { statLine: `${LONG_NAME} (999): AC 0, HD 999 (999 hp), Att 1 × pincer (1d4 + 1d6 cold) or 1 × claw (1d6) or 999 × sting (1d8, save versus poison or sleep for 999 turns), MV 999′ (333′ in deep water), ML 12, XP 0, hit only by silver or magic.`, statBlockId: 'long-crab' },
              { statLine: 'A second crab no pack has: armour 9.' },
            ],
            tap: { fight: ['long-crab'] },
          },
          { id: 'chest', title: 'The strongbox of the Drowned Wardens of Saltwick', box: [{ p: 'Rusted to one lump under the sailcloth, with a ledger nobody can read.' }], tap: { hoard: 'The strongbox of the Drowned Wardens of Saltwick' } },
          { title: LONG_NAME, box: [{ p: TIDES }, { table: { title: 'What he pays', die: 'd4', columns: ['', 'Herons'], rows: [['1', '0'], ['2–4', '999']] } }], tap: { npc: 'long-odo' } },
          { id: 'drift', table: { title: `What drifts past the jetty of ${LONG_NAME}`, die: 'd100', columns: ['', 'By day, at low water', 'By night, at the turn of the tide'], rows: [['01–99', 'Nothing', TIDES], ['100', '999 eels', 'Saltmarshwatchtowerstairsofthedrownedwardens']] } },
          { h: `The landward half, which ${LONG_NAME} keeps for the wardens and for nobody else` },
          { source: 'From your adventure: The Reed Marches and the Drowned Harbour of the Lantern Coast, p. 999.' },
        ],
      },
    },
  },
  entries: [
    { ...CRAB, id: 'long-crab', name: LONG_NAME, data: { ...CRAB.data, notes: TIDES.repeat(3), fields: { ...CRAB.data.fields, AC: '0', HD: '999 (999 hp)', XP: '0', Att: '1 × pincer (1d4) or 1 × claw (1d6) or 999 × sting (1d8 and a save against poison)' } } },
    {
      ...ODO,
      id: 'long-odo',
      name: LONG_NAME,
      data: {
        role: 'keeper of the weir, the ledger and the seaward gate',
        playerView: { description: TIDES },
        gm: { wants: `${LONG_NAME} back, alive, with the ledger.`, secrets: ['The key is false.', 'Saltmarshwatchtowerstairsofthedrownedwardensoffenwickandtheouterbar is the word at the gate.'] },
        holds: [{ itemId: 'long-lantern', qty: 999, note: 'In a crate under the desk, each wrapped in sailcloth' }, { itemId: 'no-such-thing' }, { text: '0 herons', coins: { heron: 0 }, note: 'An empty purse' }],
      },
    },
    { ...LANTERN, id: 'long-lantern', name: 'The Hooded Lantern of the Nine Drowned Wardens of Saltwick Quay' },
    LONG_RISES,
    LONG_DEEP,
  ],
};

/** A place with these pictures in its text (#2043): each stands before the block at its place in the text, counted from 0. */
function withPictures({ place, entries }: BookPlace, pictures: readonly { before: number; id: string; type?: 'art' | 'crop'; alt?: string; title?: string }[]): BookPlace {
  const blocks = (place.gm as { text: { blocks: Record<string, unknown>[] } }).text.blocks;
  return {
    place: {
      ...place,
      gm: { text: { blocks: blocks.flatMap((block, at) => [...pictures.filter((p) => p.before === at).map((p) => ({ picture: p.id })), block]) } },
      // As the import keeps them: one the pack holds no image for has no words here.
      bookPictures: pictures.filter((p) => p.type).map(({ id, type, alt = '', title = '' }) => ({ id, type, alt, title })),
    },
    entries,
  };
}

/** Page 102's own (102-G1, 102-G2): the lamps as a picture, the bins as a diagram, and in the crack one that the pack names and has no file of. */
const PICTURES = withPictures(FOLDS, [
  { before: 2, id: 'store-art-lamps', type: 'art', alt: LAMPS_ALT, title: 'The drifting lamps' },
  { before: 6, id: 'store-art-lost', type: 'art', alt: 'A crack in a stone floor.' },
  { before: 9, id: 'store-crop-bins', type: 'crop', alt: BINS_ALT },
]);

/** The messy one: a tall picture before any heading, with no title; under the long heading a picture and a diagram, and last an image that the pack doesn't hold. */
const PICTURES_LONG = withPictures(LONG, [
  { before: 1, id: 'long-art-tower', type: 'art', alt: `A tower on a sandbank, taller than it should be. ${TIDES}` },
  { before: 4, id: 'store-art-lamps', type: 'art', alt: LAMPS_ALT, title: `What drifts under the jetty of ${LONG_NAME}` },
  { before: 5, id: 'store-crop-bins', type: 'crop', alt: BINS_ALT },
  { before: 6, id: 'long-gone' },
]);

/** The words of `marks` that a player can be shown too: each of the book's styles alone and together, a link, and links inside a style. */
export const MARKED_WORDS = {
  aloud:
    'A [[mark:b|low hall]] stands knee-deep in black water. An [[mark:bu|[[npc:odo-marsh|old man]]]] mends a [[mark:u|net]] by the stove, a [[item:drowned-lantern|drowned lantern]] at his feet. [[mark:i|“Mind the third step,”]] he says, and [[mark:biu|never]] looks up.',
  net: 'Knotted with [[mark:i|eel-silver]]. It hides [[mark:bu|a [[item:drowned-lantern|drowned lantern]] and a key]].',
  list: ['[[mark:b|Wants:]] a dry bed and [[mark:i|no questions]].', '[[mark:b|Fears:]] the [[mark:u|[[statBlock:tide-crab|tide crabs]] under the floor]].'],
  box: 'A blade of [[mark:b|green glass]], cold to the [[mark:u|touch]]. [[mark:i|Hums near [[item:drowned-lantern|the lantern]].]]',
} as const;

/** The book's bold, italic and underlined words (#2366) in each kind of row, the rule with them too. */
const MARKS: BookPlace = {
  place: {
    ...PLAIN.place,
    rules: [{ id: 'black-water', name: 'Black water', text: { blocks: [{ p: '[[mark:b|Each turn]] in the water, a [[mark:u|save]] or [[mark:i|the cold]] takes hold.' }, { list: ['A [[mark:bu|rope]] helps.'] }, { table: { title: 'The cold', columns: ['Roll', 'What it takes'], rows: [['1', '[[mark:i|Breath]]'], ['2–6', 'Nothing']] } }] } }],
    gm: {
      text: {
        blocks: [
          { id: 'hall', aloud: true, p: MARKED_WORDS.aloud },
          { id: 'net', lead: 'Net', text: MARKED_WORDS.net },
          { list: [...MARKED_WORDS.list] },
          {
            title: 'Danger',
            box: [{ p: 'Two [[mark:b|[[statBlock:tide-crab|tide crabs]]]] rise when the [[mark:u|net]] is lifted.' }, { statLine: '[[mark:b|AC]] 4, [[mark:b|HD]] 1 (5 hp), [[mark:b|Att]] 1 × pincer (1d4), [[mark:b|ML]] 6 [[mark:i|(8 in the dark)]]', statBlockId: 'tide-crab' }],
            tap: { fight: ['tide-crab'] },
          },
          { id: 'dagger', title: 'Glass dagger', box: [{ p: MARKED_WORDS.box }], tap: { item: 'drowned-lantern' } },
          { title: 'Black water', box: [{ p: '[[mark:b|Each turn]] in the water, a [[mark:u|save]] or [[mark:i|the cold]] takes hold.' }], tap: { rule: 'black-water' } },
          { id: 'finds', table: { title: 'In the silt', die: 'd4', columns: ['', 'Find'], rows: [['1–3', 'A [[mark:i|cracked]] cup'], ['4', '[[mark:bu|A [[item:drowned-lantern|lantern]]]], still lit']] } },
          { source: 'p. 12' },
        ],
      },
    },
  },
  entries: PLAIN.entries,
};

/** Rows that give treasure (#2383): a row under a plain one, a list, two rows one under the other, a long one, and two boxes. */
const TREASURE: BookPlace = {
  place: {
    hoards: ['Under the bed', 'Shelf', 'Clay jar', 'Boat chest', 'Net locker'].map((name) => ({ name, text: name })),
    treasure: [
      { text: '40 herons', coins: { heron: 40 }, hoard: 'Under the bed' },
      { text: 'Tin whistle', hoard: 'Under the bed' },
      { text: 'Lamp oil', qty: 3, hoard: 'Shelf' },
      { text: 'Brass key', hoard: 'Clay jar' },
      { text: '999 herons', coins: { heron: 999 }, hoard: 'Boat chest' },
      { text: 'Rope', hoard: 'Net locker' },
      { text: 'Drowned lantern', itemId: 'drowned-lantern' },
    ],
    gm: {
      text: {
        blocks: [
          { id: 'loft', aloud: true, p: 'A low loft under the thatch. A bed, a shelf and a round window over the water.' },
          { id: 'bed', lead: 'Bed', text: 'Straw and a wool blanket, still warm.' },
          { id: 'under', lead: 'Under the bed', text: '40 herons, a tin whistle.', tap: { hoard: 'Under the bed' } },
          { id: 'window', lead: 'Window', text: 'Looks down on the jetty.' },
          { id: 'shelf', list: ['Three flasks of lamp oil.', 'A cup with no handle.'], tap: { hoard: 'Shelf' } },
          { id: 'jar', lead: 'Clay jar', text: 'A brass key under dry peas.', tap: { hoard: 'Clay jar' } },
          { id: 'chest', lead: 'Boat chest', text: `Bolted to the floor. 999 herons in wet sacks, each sewn shut and marked with the sign of ${LONG_NAME}.`, tap: { hoard: 'Boat chest' } },
          { title: 'Drowned lantern', box: [{ p: 'Burns under water for one hour a day. While lit, no one within 10 ft can drown.' }], tap: { item: 'drowned-lantern' } },
          { title: 'Net locker', box: [{ p: 'A coil of good rope.' }], tap: { hoard: 'Net locker' } },
          { source: 'p. 14' },
        ],
      },
    },
  },
  entries: [LANTERN],
};

export const BOOK_PLACES = { '1': PLAIN, folds: FOLDS, long: LONG, pictures: PICTURES, picturesLong: PICTURES_LONG, marks: MARKS, treasure: TREASURE, named: NAMED, requests: REQUESTS, small: SMALL, stack: STACK } as const;

/** The jetty's traps (#1697; page 97, 97-G70 to 97-G75; `&traps=1`), as rows after the straw: each a hazard that names its row. */
const TRAP_BLOCKS = [
  { id: 'loose-planks', lead: 'Loose planks', text: 'Trap. The third plank tips under a step: a fall on the rocks, 1d6 damage. The planks on either side are sound.' },
  { id: 'oil-jar', lead: 'Oil jar', text: 'Trap. A wire across the planks tips a jar of burning oil: 1d6 damage, and save vs breath or catch fire for 3 turns.' },
  { id: 'iron-box', lead: 'Iron box', text: 'Locked. A needle in the clasp pricks whoever forces it without the key: save vs poison or sleep. Inside, 60 herons.' },
];
const TRAP_HAZARDS = [
  { name: 'Loose planks', row: 'loose-planks', kind: 'room', chance: { die: 'd6', on: [1, 2] } },
  { name: 'Oil jar', row: 'oil-jar', kind: 'room', chance: { die: 'd6', on: [1, 2] } },
  { name: 'Iron box', row: 'iron-box', kind: 'treasure', chance: { die: 'd6', on: [1, 2, 3] } },
  { name: 'Bad air', effect: 'A torch burns low.' },
];
/** `&traps=1` with `&bookRows=long`: a very long name with no kind and no chance, words with no name, a hoard's box. */
const LONG_TRAP_HAZARDS = [
  { name: `The ledger of ${LONG_NAME}`, row: 'long' },
  { name: 'The cut pile', row: 'word', kind: 'room', chance: { die: 'd20', on: [1, 3, 5, 7, 9, 11] } },
  { name: 'The strongbox’s needle', row: 'chest', kind: 'treasure', chance: { die: 'd6', on: [1] } },
];

/** A place of BOOK_PLACES with its traps, and the conditions and the rule that they name; `folds` has one, a heading; `marks` one, a box
 *  with a stat line (#2486). */
export function withTraps(of: keyof typeof BOOK_PLACES): BookPlace {
  const { place, entries } = BOOK_PLACES[of];
  const { gm } = place as { gm: { text: { blocks: Record<string, unknown>[] } } };
  if (of === 'folds') {
    const headed = gm.text.blocks.map((b) => (b.h === 'Crack in the Floor' ? { ...b, id: 'crack' } : b));
    return { place: { ...place, gm: { text: { blocks: headed } }, hazards: [{ name: 'Crack in the Floor', row: 'crack', kind: 'room', chance: { die: 'd6', on: [1] } }] }, entries };
  }
  if (of === 'marks') {
    const pit = { id: 'crab-pit', title: 'Crab pit', box: [{ p: 'The [[mark:b|net floor]] drops into the crabs.' }, { statLine: '[[mark:b|AC]] 4, [[mark:b|HD]] 1 (5 hp), [[mark:b|Att]] 1 × pincer (1d4)', statBlockId: 'tide-crab' }] };
    return { place: { ...place, gm: { text: { blocks: [...gm.text.blocks, pit] } }, hazards: [{ name: 'Crab pit', row: 'crab-pit', kind: 'room', chance: { die: 'd6', on: [1, 2] } }] }, entries };
  }
  const blocks = of === 'long' ? gm.text.blocks : gm.text.blocks.flatMap((b) => (b.id === 'straw' ? [b, ...TRAP_BLOCKS] : [b]));
  return {
    place: { ...place, gm: { text: { blocks } }, hazards: of === 'long' ? LONG_TRAP_HAZARDS : TRAP_HAZARDS },
    entries: [
      ...entries,
      { kind: 'condition', id: 'on-fire', name: 'On fire', data: { notes: '1d6 damage each turn.' } },
      { kind: 'condition', id: 'bog-poison', name: 'Bog poison', data: { notes: 'Sweats, then sleeps.', family: 'Poisoned' } },
      { kind: 'condition', id: 'viper-poison', name: 'Viper poison', data: { notes: 'The arm goes dead.', family: 'Poisoned' } },
      { kind: 'gmReferencePanel', id: 'reed-dark', name: 'In the dark', data: { title: 'In the dark', rulesFor: 'adventuring', entries: [{ heading: 'Light', text: 'A torch burns for six turns.' }] } },
      { kind: 'gmReferencePanel', id: 'reed-traps', name: 'Traps', data: { title: 'Traps', rulesFor: 'adventuring', entries: [{ heading: 'Finding one', text: 'Whoever prods the floor ahead finds a trap on a 1 in 6.' }] } },
    ],
  };
}

/** Slick planks at its messiest, for "Who slipped?" (#1912; `&caught=ten`): a long question and ending, and hit points. */
export const LONG_HITS = { ask: `Who slipped off the jetty of ${LONG_NAME}?`, done: 'in the water under the seaward half, with the eels', condition: 'numbed', damage: true };

type Fields = Record<string, unknown>;
const listOf = (value: unknown): Fields[] => (Array.isArray(value) ? (value as Fields[]) : []);

/**
 * Marks one of the layout page's older places for the Scene, as its pack would: its book text, or its pieces' words where
 * it has none, each block with an id, then a box for each creature, person, hoard and item it holds, whose tap opens that
 * one. `nameOf` gives a pack entry's name.
 */
export function markPlace(place: object, nameOf: (kind: string, id: string) => string | undefined): void {
  const at = place as Fields;
  const view = (at.playerView ?? {}) as Fields;
  const gm = (at.gm ?? {}) as Fields;
  const own = listOf((gm.text as Fields | undefined)?.blocks);
  const words: Fields[] = own.length > 0 ? own : [...(view.text ? [{ p: view.text }] : []), ...listOf(view.aspects)];
  const box = (title: unknown, text: unknown, tap: Fields): Fields => ({ title, box: [{ p: text }], tap });
  const entryBox = (tap: string, kind: string, id: unknown, text: unknown): Fields[] => (typeof id === 'string' ? [box(nameOf(kind, id) ?? text, text, { [tap]: id })] : []);
  const blocks = [
    ...words,
    // A setting's creature (`statBlockRef`, "<pack>:<id>") is named by its id alone: a tap finds it in every attached pack.
    ...listOf(at.contents).flatMap((c) => (c.appearance ? entryBox('fight', 'statBlock', c.statBlockId ?? (typeof c.statBlockRef === 'string' ? c.statBlockRef.split(':').pop() : undefined), c.appearance) : [])),
    ...listOf(view.people).flatMap((p) => entryBox('npc', 'npc', p.npcId, p.description)),
    ...listOf(at.hoards).map((h) => box(h.name, h.text, { hoard: h.name })),
    ...listOf(at.treasure).flatMap((t) => (t.hoard ? [] : entryBox('item', 'item', t.itemId, t.text))),
  ];
  if (blocks.length > 0) at.gm = { ...gm, text: { blocks: blocks.map((block, i) => ({ id: `row-${i + 1}`, ...block })) } };
}
