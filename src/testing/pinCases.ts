// The one case table of a stored pin list (#1824; cs-36): which lists `character_play.pins` takes. The app's reader and
// commands run it (src/modules/characters/pins.test.ts), and so do the stand-in's copy and the database's rule,
// `private.valid_pins`, through src/testing/scenarios/pins.scenario.ts.
import type { Pin } from '../modules/characters/playState.ts';

/** An invented pack's id, as `packs.id` is written. */
export const PACK_ID = '7d0c1a52-3e4f-4b6a-9c8d-0123456789ab';
/** 80 characters of four bytes: the longest key the list took before #1824. */
export const LONGEST_OLD_KEY = String.fromCodePoint(0x1f432).repeat(80);
/** A section's pin key at the limit: the pack's id, ":" and the section's own key, 320 bytes together. */
export const LONGEST_SECTION_KEY = `${PACK_ID}:${'s'.repeat(320 - PACK_ID.length - 1)}`;

/** One pin of each kind, each key as it is written. */
export const ONE_OF_EACH: Pin[] = [
  { kind: 'spell', key: 'mire-lamp' },
  { kind: 'trait', key: 'Night eyes' },
  { kind: 'skill', key: 'reed-climbing' },
  { kind: 'detail', key: 'languages' },
  { kind: 'reference', key: `${PACK_ID}:rm-rules:rm-years` },
];

export interface PinListCase {
  what: string;
  stored: unknown;
  /** Whether the column takes it. */
  taken: boolean;
  /** What the app reads of a list that is taken, where that is not the list itself. */
  read?: Pin[];
}

export const PIN_LIST_CASES: PinListCase[] = [
  { what: 'an empty list', stored: [], taken: true },
  { what: 'one of each kind', stored: ONE_OF_EACH, taken: true },
  { what: 'a list as stored before #1824', stored: [{ kind: 'spell', key: 'mire-lamp' }, { kind: 'trait', key: 'Night eyes' }], taken: true },
  { what: 'one key under two kinds', stored: [{ kind: 'skill', key: 'listening' }, { kind: 'trait', key: 'listening' }], taken: true },
  { what: 'the longest key from before', stored: [{ kind: 'trait', key: LONGEST_OLD_KEY }], taken: true },
  { what: 'the longest section key', stored: [{ kind: 'reference', key: LONGEST_SECTION_KEY }], taken: true },
  {
    what: '24 section keys at the longest',
    stored: Array.from({ length: 24 }, (_, n) => ({ kind: 'reference', key: `${LONGEST_SECTION_KEY.slice(0, -2)}${10 + n}` })),
    taken: true,
  },
  // The database's rule has taken a pin with no key since 20261115170000. The app never writes one and reads it as
  // nothing; to refuse it now could make a stored list invalid, and then its row could not be changed at all.
  { what: 'no key', stored: [{ kind: 'skill' }], taken: true, read: [] },
  { what: 'a key one byte too long', stored: [{ kind: 'reference', key: `${LONGEST_SECTION_KEY}s` }], taken: false },
  { what: 'a key too long in bytes, though short in characters', stored: [{ kind: 'trait', key: `${LONGEST_OLD_KEY}a` }], taken: false },
  { what: '25 pins', stored: Array.from({ length: 25 }, (_, n) => ({ kind: 'detail', key: `d${n}` })), taken: false },
  { what: 'an unknown kind', stored: [{ kind: 'item', key: 'a' }], taken: false },
  { what: 'a kind in capitals', stored: [{ kind: 'Skill', key: 'a' }], taken: false },
  { what: 'a kind with a space before it', stored: [{ kind: ' skill', key: 'a' }], taken: false },
  { what: 'a kind every object has', stored: [{ kind: 'constructor', key: 'a' }], taken: false },
  { what: 'a kind that is no text', stored: [{ kind: ['skill'], key: 'a' }], taken: false },
  { what: 'no kind', stored: [{ key: 'a' }], taken: false },
  { what: 'an empty key', stored: [{ kind: 'skill', key: '' }], taken: false },
  { what: 'a key that is no text', stored: [{ kind: 'skill', key: 7 }], taken: false },
  { what: 'something beside kind and key', stored: [{ kind: 'reference', key: 'a', note: 'extra' }], taken: false },
  { what: 'an entry that is no object', stored: ['nonsense'], taken: false },
  { what: 'one pin, not in a list', stored: { kind: 'skill', key: 'a' }, taken: false },
];
