// One table of cases for the setting's ways of living (#2275; twn-32, twn-35): the app's readLifestyles and the database's
// private.ways_of_living are held to it. Every rules set is invented.
import type { WayOfLiving } from '../modules/expedition/lifestyles.ts';

type Way = Omit<WayOfLiving, 'on' | 'option'>;
export interface LifestyleCase {
  says: string;
  /** Each pack's rules sets, the lowest first. */
  sets: readonly Record<string, unknown>[];
  choices?: Record<string, string>;
  /** The ways in play. */
  ways: readonly Partial<Way>[];
}
/** A way as it is with nothing but a name and a dash. */
export const bare = (way: Partial<Way>): Way => ({ ref: way.name!.toLowerCase(), name: way.name!, note: '', price: null, printed: '', quality: null, onGoodRest: null, ...way });

const CURRENCY = [{ key: 'crown', valueInBase: 100 }, { key: 'heron', valueInBase: 10 }, { key: 'bit', valueInBase: 1 }];
/** The option of every case; off at the start. */
export const LIVING_OPTION = { id: 'fen-living', name: 'Living costs', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }], default: 'off' };
const ON = 'fen-living=on';
const rules = (...lifestyles: unknown[]) => ({ id: 'fen-rules', name: 'Fen rules', currency: CURRENCY, downtime: { lifestyles } });

export const LIFESTYLE_CASES: readonly LifestyleCase[] = [
  { says: 'a setting with no ways', sets: [{ id: 'fen-rules', name: 'Fen rules', currency: CURRENCY }], ways: [] },
  {
    says: 'the price in coins, the words, and the quality by the name in any case',
    sets: [rules({ name: 'Common', rate: { heron: 2, bit: 5 }, per: 'day', note: 'A bed and a bowl.' }, { name: 'FANCY', rate: { crown: 1 } })],
    ways: [{ ref: 'common', name: 'Common', note: 'A bed and a bowl.', price: { heron: 2, bit: 5 }, quality: 'common' }, { ref: 'fancy', name: 'FANCY', price: { crown: 1 }, quality: 'fancy' }],
  },
  {
    says: 'a dash and words are kept as they are, and take no coin; a price of nothing is a price',
    sets: [rules({ name: 'Poor', rate: '–' }, { name: 'Barter', rate: 'what the host asks' }, { name: 'Guest', rate: { heron: 0 } }, { name: 'Idle' })],
    ways: [{ name: 'Poor', printed: '–', quality: 'poor' }, { name: 'Barter', printed: 'what the host asks' }, { name: 'Guest', price: { heron: 0 } }, { name: 'Idle' }],
  },
  {
    says: 'an id names the way and its quality before the name does; an id of another word leaves it to the name',
    sets: [rules({ id: 'fancy', name: 'Of the manor', rate: { heron: 1 } }, { id: 'poor', name: 'Common', rate: { heron: 1 } }, { id: 'reed', name: 'Common', rate: { heron: 1 } }, { id: 'eel', name: 'Of the eels' })],
    ways: [
      { ref: 'fancy', name: 'Of the manor', price: { heron: 1 }, quality: 'fancy' }, { ref: 'poor', name: 'Common', price: { heron: 1 }, quality: 'poor' },
      { ref: 'reed', name: 'Common', price: { heron: 1 }, quality: 'common' }, { ref: 'eel', name: 'Of the eels' },
    ],
  },
  { says: 'the older names of the fields', sets: [rules({ tier: 'Modest', cost: { heron: 1 } })], ways: [{ name: 'Modest', price: { heron: 1 } }] },
  {
    says: 'a coin that the setting does not have, half a coin and less than none are no price',
    sets: [rules({ name: 'A', rate: { shell: 1 } }, { name: 'B', rate: { heron: 1.5 } }, { name: 'C', rate: { heron: -1 } }, { name: 'D', rate: {} }, { name: 'E', rate: 3 })],
    ways: ['A', 'B', 'C', 'D', 'E'].map((name) => ({ name })),
  },
  { says: 'one with no name is none; of two of one name the first counts', sets: [rules({ rate: { heron: 1 } }, { name: 'Modest', rate: { heron: 1 } }, { name: 'modest', rate: { heron: 9 } })], ways: [{ name: 'Modest', price: { heron: 1 } }] },
  {
    says: "what a good night's rest gives is kept as the pack has it, an empty list too",
    sets: [rules({ name: 'Common', onGoodRest: [{ heals: 1 }] }, { name: 'Poor', onGoodRest: [] }, { name: 'Idle', onGoodRest: 'none' })],
    ways: [{ name: 'Common', quality: 'common', onGoodRest: [{ heals: 1 }] }, { name: 'Poor', quality: 'poor', onGoodRest: [] }, { name: 'Idle' }],
  },
  { says: 'behind the option, off at the start: none', sets: [rules({ name: 'Common', rate: { heron: 1 }, option: ON })], ways: [] },
  { says: 'behind the option, on', sets: [rules({ name: 'Common', rate: { heron: 1 }, option: ON })], choices: { 'fen-living': 'on' }, ways: [{ name: 'Common', price: { heron: 1 }, quality: 'common' }] },
  {
    says: 'the top rules set that has a list wins',
    sets: [rules({ name: 'Common', rate: { heron: 1 } }), { id: 'marsh-rules', name: 'Marsh rules', downtime: { lifestyles: [{ name: 'Marshy', rate: { bit: 3 } }] } }],
    ways: [{ name: 'Marshy', price: { bit: 3 } }],
  },
];
