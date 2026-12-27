// The skills and abilities of the shared P1-like character for the Player tab's two books (#1838; page 99, 99-P8 to
// P11, Q5, Q6), and the `skills` head's own. `?p1=skillbook`: the Warden's own skills on a d100 (one in blocks with
// labels, a list and a table), one on a d12 rolled the target or higher, one whose chance is not fixed and one with no
// words; abilities in blocks, two with a roll, and two that come at a later level. `?p1=skillbookmessy`: a skill named
// at length, chances of 0 and 999, forty paragraphs, a wide table, and an ability named at 48 letters with 999 uses.
// All invented (hard rule 2).
import { quell, reedSense } from './layoutP1Ability.ts';

type Data = Record<string, unknown>;

/** The long-named skill on a d8 (`skills`, #526's messy data: "1-in-8" beside a long name). */
export const P1_LONG_DIE_SKILL = 'Reading the eel-runs under the black water at night';
/** A name of 48 letters (`skillbookmessy`). */
export const P1_LONG_BOOK_SKILL = 'Finding the lost ford under the seven dark weirs';
/** The ability that comes at level 9 (`skillbook`). */
export const LATER_ABILITY = 'Keeper of the great light';

// Five more of everyone's skills beside Hark, for `skills` (tfs-3): a long name rolled the target or higher, the
// pack's other two styles, and two on other dice read "1-in-N" (#526), one with a long name.
const MORE_SKILLS = [
  { id: 'fen-way', name: 'Finding the way through fen and reed-bed', die: 'd6', default: 6, rollMode: 'equal-or-over' },
  { id: 'forage', name: 'Forage', die: 'd6', default: 2 },
  { id: 'climb', name: 'Climb', die: '%', default: 35 },
  { id: 'eel-runs', name: P1_LONG_DIE_SKILL, die: 'd8', default: 1 },
  { id: 'cut-reed', name: 'Cut reed', die: 'd10', default: 2 },
];

const CLIMBING = {
  blocks: [
    { p: 'A warden climbs a beacon tower in the dark, with no rope, where another would turn back.' },
    { lead: 'Each hundred feet', text: 'Roll once, then once more for each hundred feet above that.' },
    { lead: 'A failed roll', text: 'The warden falls from the middle of the climb.' },
    { list: ['A wet wall takes 10 from the chance.', 'A rope and a friend above add 10.'] },
    { table: { title: 'What the wall is made of', columns: ['Wall', 'Change'], rows: [['Dressed stone', '−5'], ['Reed and mud', '−20'], ['Ship’s timber', '+5']] } },
  ],
};

const BOOK_SKILLS = [
  { id: 'climb', name: 'Climb', die: '%', default: 35, notes: CLIMBING },
  { id: 'sound', name: 'Sound the water', die: 'd12', default: 9, rollMode: 'equal-or-over', notes: 'Tells how deep a pool stands, and whether something lies in it.' },
  { id: 'forage', name: 'Forage', die: 'd6', default: 2, notes: 'Finds a day’s food in the fen, in a full day of looking.' },
  { id: 'cut-reed', name: 'Cut reed', die: 'd6', default: 1 },
];
const MESSY_SKILLS = [
  { id: 'lost-ford', name: P1_LONG_BOOK_SKILL, die: '%', default: 0, notes: { blocks: [{ table: { title: 'Every ford of the lower fen', columns: ['Ford', 'Depth', 'What the ferrymen say of it'], rows: [['Saltwick', '999 feet', 'Nobody crosses here twice, and the ferrymen take the long way round by the seven drowned cairns.'], ['Causewayhead-under-Barrow', '0 feet', 'Dry.']] } }, ...Array.from({ length: 40 }, (_, i) => ({ p: `Ford ${i + 1} lies a little further down than the one before it, and the water there is a little colder.` }))] } },
  { id: 'climb', name: 'Climb', die: '%', default: 999, notes: 'Nothing stops this one.' },
  ...Array.from({ length: 14 }, (_, i) => ({ id: `weir-${i + 1}`, name: `Mend weir ${i + 1}`, die: 'd6', default: 1 })),
];

const LATER = [
  { name: 'Ward of light', fromLevel: 5, note: 'Beasts of the bog keep outside the lantern’s light.', source: 'p. 23' },
  {
    name: LATER_ABILITY,
    fromLevel: 9,
    note: { blocks: [{ p: 'The warden may build a beacon tower, and the folk of the causeway come to its light.' }, { lead: 'Who comes', text: 'Two hands of keepers, each of the first level.' }] },
    roll: { die: 'd6', target: 2 },
    source: 'p. 24',
  },
];

const isBook = (head: string) => head === 'skillbook' || head === 'skillbookmessy';
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** The entry with what these heads add to it; any other entry, or head, as it is. */
export function withBooks(head: string, data: Data): Data {
  const messy = head === 'skillbookmessy';
  if (data.id === 'fen-rules' && (head === 'skills' || isBook(head))) return { ...data, skills: [...list(data.skills), ...(head === 'skills' ? MORE_SKILLS : messy ? MESSY_SKILLS : BOOK_SKILLS)] };
  if (!isBook(head)) return data;
  if (data.id === 'bog-folk') return { ...data, abilities: [...list(data.abilities), reedSense(), { name: 'Water sense', note: 'Knows clean water from foul.', roll: { die: 'd6', target: 3, rollMode: 'equal-or-over' } }] };
  if (data.id !== 'lantern-warden') return data;
  return {
    ...data,
    abilities: [LATER[1], ...list(data.abilities), quell(messy), LATER[0]],
    skills: { names: { tide: 'Read the tide' }, die: 'd6', byLevel: [{ level: 1, tide: 'Your level in 20' }], notes: { tide: 'Tells the hour of the next flood.' } },
  };
}
