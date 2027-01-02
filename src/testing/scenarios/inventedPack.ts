// The invented pack the hidden-data scenarios share (spec docs/specs/shared-scenarios.md, SC-A; hard rule 2: invented
// names only). A scenario imports it (`importPack`, then `attachPack`) through the app's commands, as the GM does.
//   - "Heron fever", a secret condition: players see "Flushed"; its name, what it does and its levels' names are secret.
//   - "Soaked", a plain condition: nothing secret.
//   - "ring-07", an item that starts unidentified (its category "magic-ring" is marked so) with a face: players see a
//     "Tarnished band", what they notice and its look; its true name is "Ring of the stilled heron".
//   - "ring-08", a second ring in "magic-ring" with no face of its own: players see it named "Ring" (SC-2).
//   - "arrows-01", arrows that start unidentified and stack: players see "Grey-fletched arrows" (SC-5).
//   - "darts-01", darts of the same sort with a power: players see "Slim darts" (#1992).
//   - "ring-09", a third ring in "magic-ring" with charges of its own: their dice and unit are secret (#1995).
//   - "ring-10", a fourth ring in "magic-ring" with parts its face leaves out: what it does in a line, how it recharges, and
//     a part the app has no word for are secret (#2047).
//   - "scroll-01", a scroll that starts unidentified: players see a "Damp scroll"; the spells it holds are secret (#2139).
//   - "lantern-01", a plain item: a "Hooded lantern" (SC-2).
//   - "magic-ring", a magic category: "Rings of power", one is a "Ring of power".
// `SECRETS` lists the words no player's read may hold while each is hidden.
import { readPackJson, type ReadPack } from '../../modules/library/packFile.ts';

export const HERON_FEVER = {
  id: 'heron-fever',
  name: 'Heron fever',
  appearsAs: 'Flushed',
  notes: 'Cannot sleep while the herons call',
  icon: '☂',
  levels: [
    { id: 'heron-fever-shivers', name: 'Shivers' },
    { id: 'heron-fever-raving', name: 'Raving' },
  ],
  gmOnly: ['name', 'notes', 'levels'],
};

export const SOAKED = { id: 'soaked', name: 'Soaked', notes: 'Wet through' };

export const MAGIC_RING = { id: 'magic-ring', name: 'Rings of power', singular: 'Ring of power', unidentified: true };

export const STILLED_HERON_RING = {
  id: 'ring-07',
  name: 'Ring of the stilled heron',
  category: 'magic-ring',
  appearsAs: 'Tarnished band',
  noticed: 'Cold in the hand, even by the fire.',
  looks: 'A plain band of old bronze.',
  description: 'The water about the wearer stills.',
};

/** A second ring that starts unidentified, with no "appears as": players see it named by its face's word ("Ring"). */
export const REED_WARBLER_RING = { id: 'ring-08', name: 'Ring of the reed warbler', category: 'magic-ring' };

/** Arrows that start unidentified and stack: two lines of them join into one (SC-5). */
export const BITTERN_ARROWS = { id: 'arrows-01', name: 'Arrows of the grey bittern', category: 'ammunition', stack: 20, appearsAs: 'Grey-fletched arrows', startsUnidentified: true };
/** Darts that start unidentified, stack and hold a power: more may be told of a stack than its name (#1992). */
export const CURLEW_DARTS = {
  id: 'darts-01',
  name: 'Darts of the dusk curlew',
  category: 'ammunition',
  stack: 20,
  appearsAs: 'Slim darts',
  startsUnidentified: true,
  abilities: [{ name: 'Curlew call', note: 'The dart cries as it flies.' }],
};

/** A ring with charges that starts unidentified: players learn its dice and its count's unit only with its name (#1995). */
export const TURNING_EEL_RING = { id: 'ring-09', name: 'Ring of the turning eel', category: 'magic-ring', appearsAs: 'Slick band', charges: { initial: '7d9+2', unit: 'swell', units: 'swells' } };

/** A ring whose face leaves out parts that say what it is: players learn them only once it is known (#2047). */
export const SLEEPING_BITTERN_RING = {
  id: 'ring-10',
  name: 'Ring of the sleeping bittern',
  category: 'magic-ring',
  appearsAs: 'Reed-green band',
  looks: 'Woven like a reed.',
  weightCoin: 1,
  blurb: 'Hushes every footfall in the marsh.',
  recharge: { amount: '3d11+2', every: 'day' },
  charges: { initial: '5' },
  marshLore: { kin: 'bittern-crown' },
};

/** The same kind of ring with no charges of its own: only how it recharges names its dice (#2047). */
export const WADING_CRAKE_RING = { id: 'ring-11', name: 'Ring of the wading crake', category: 'magic-ring', appearsAs: 'Mud-brown band', recharge: { amount: '6d13', every: 'day' } };

/** A scroll that starts unidentified: players learn the spells it holds only once it is known (#2139). */
export const HUSHED_MIRE_SCROLL = { id: 'scroll-01', name: 'Scroll of the hushed mire', category: 'gear', appearsAs: 'Damp scroll', startsUnidentified: true, stack: 10, spells: ['mire-hush', 'fen-lamp'] };

/** A plain item: nothing about it starts hidden. */
export const HOODED_LANTERN = { id: 'lantern-01', name: 'Hooded lantern', category: 'light' };

/** What no player's read may hold while each is hidden: the secret condition's truth, and the rings'. */
export const SECRETS = {
  heronFever: ['Heron fever', 'heron-fever', 'herons call', 'Shivers', 'Raving'],
  ring: ['Ring of the stilled heron', 'stilled heron', 'Ring of power', 'Rings of power', 'magic-ring', 'water about the wearer'],
  warblerRing: ['Ring of the reed warbler', 'reed warbler', 'Ring of power', 'Rings of power', 'magic-ring'],
  eelCharges: ['7d9+2', 'swell'],
  bitternRing: ['sleeping bittern', 'footfall', '3d11+2', 'bittern-crown'],
  mireScroll: ['hushed mire', 'mire-hush', 'fen-lamp'],
} as const;

/** The pack file, as the GM's device would read it. */
export const INVENTED_PACK = {
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { name: 'Heronmere Oddments', version: '1.0.0' },
  rulesSets: [{ id: 'heronmere-rules', name: 'Heronmere rules', itemCategories: [MAGIC_RING] }],
  conditions: [HERON_FEVER, SOAKED],
  items: [STILLED_HERON_RING, REED_WARBLER_RING, BITTERN_ARROWS, CURLEW_DARTS, TURNING_EEL_RING, SLEEPING_BITTERN_RING, WADING_CRAKE_RING, HUSHED_MIRE_SCROLL, HOODED_LANTERN],
};

/** The invented pack read as the app reads a file; throws if the app would refuse it. */
export function inventedPack(): ReadPack {
  const read = readPackJson(JSON.stringify(INVENTED_PACK));
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}
