// The one case table of a place outdoors or indoors (#2438; spec big-test-repairs, BT10; tsr-12, tsr-24): each case is one
// chain of invented places, nearest first, whether the place is outdoors, and the way its weather goes by. The app's
// reader runs it in src/modules/expedition/wayOfExploring.test.ts; src/testing/scenarios/outdoors.scenario.ts runs it on
// the stand-in and on the real database (private.outdoors_of_place), so the two copies can't part. The GM's own marks (#2432; `gm`) are in it.
import type { WayOfExploring } from '../modules/expedition/wayOfExploring.ts';

export interface OutdoorsCasePlace {
  type?: 'location' | 'area' | 'region';
  /** How it is explored (`exploration`). */
  mark?: WayOfExploring;
  /** Its `outdoors`, as the pack writes it: true and false are marks, anything else is none. */
  outdoors?: unknown;
  /** The pack keeps its `outdoors` for the GM (`gmOnly`). */
  kept?: boolean;
  /** The GM's own mark on it (`exploration.outdoors`; #2432), given while the group stands there. */
  gm?: boolean;
}

export interface OutdoorsCase {
  what: string;
  /** The place the group is at, then the places it sits in. */
  chain: OutdoorsCasePlace[];
  outdoors: boolean;
  /** The way the weather goes by. */
  sky: WayOfExploring;
}

export const OUTDOORS_CASES: OutdoorsCase[] = [
  { what: 'played as a Dungeon and marked outdoors: the weather', chain: [{ mark: 'dungeon', outdoors: true }], outdoors: true, sky: 'wilderness' },
  { what: 'played as a Dungeon, no mark: none', chain: [{ mark: 'dungeon' }], outdoors: false, sky: 'dungeon' },
  { what: 'played as the Wilderness, no mark: the weather', chain: [{ mark: 'wilderness' }], outdoors: true, sky: 'wilderness' },
  { what: 'played as the Wilderness and marked indoors: none', chain: [{ mark: 'wilderness', outdoors: false }], outdoors: false, sky: 'dungeon' },
  { what: 'on the water, no mark: the way stays', chain: [{ mark: 'waterborne' }], outdoors: true, sky: 'waterborne' },
  { what: 'on the water and marked outdoors: the way stays', chain: [{ mark: 'waterborne', outdoors: true }], outdoors: true, sky: 'waterborne' },
  { what: 'an Area marked outdoors: the places inside too', chain: [{}, { type: 'area', mark: 'dungeon', outdoors: true }], outdoors: true, sky: 'wilderness' },
  { what: 'a nearer place marked indoors wins', chain: [{ outdoors: false }, { type: 'area', mark: 'dungeon', outdoors: true }], outdoors: false, sky: 'dungeon' },
  { what: 'a nearer place marked outdoors wins', chain: [{ outdoors: true }, { type: 'area', mark: 'dungeon', outdoors: false }], outdoors: true, sky: 'wilderness' },
  { what: 'a nearer `exploration` does not end a mark further up', chain: [{ mark: 'dungeon' }, { type: 'area', mark: 'wilderness', outdoors: true }], outdoors: true, sky: 'wilderness' },
  { what: 'words are no mark, and the mark above holds', chain: [{ outdoors: 'false' }, { type: 'region', mark: 'dungeon', outdoors: true }], outdoors: true, sky: 'wilderness' },
  { what: 'a mark that the pack keeps for the GM counts', chain: [{ mark: 'dungeon', outdoors: true, kept: true }], outdoors: true, sky: 'wilderness' },
  { what: "the GM's mark outdoors where the pack has none", chain: [{ mark: 'dungeon', gm: true }], outdoors: true, sky: 'wilderness' },
  { what: "the GM's mark indoors goes before the pack's outdoors", chain: [{ mark: 'dungeon', outdoors: true, gm: false }], outdoors: false, sky: 'dungeon' },
  { what: "the GM's mark outdoors goes before the pack's indoors", chain: [{ mark: 'wilderness', outdoors: false, gm: true }], outdoors: true, sky: 'wilderness' },
  { what: "the GM's mark indoors on the water: no weather", chain: [{ mark: 'waterborne', gm: false }], outdoors: false, sky: 'dungeon' },
  { what: "the GM's mark on an Area: the places inside too", chain: [{}, { type: 'area', mark: 'dungeon', gm: true }], outdoors: true, sky: 'wilderness' },
  { what: "the pack's mark on a nearer place wins over the GM's further up", chain: [{ outdoors: false }, { type: 'area', mark: 'dungeon', gm: true }], outdoors: false, sky: 'dungeon' },
  { what: "the GM's mark on a nearer place wins over the GM's further up", chain: [{ gm: false }, { type: 'area', mark: 'dungeon', gm: true }], outdoors: false, sky: 'dungeon' },
];

/** The case's places as a pack writes them, each with its id from `id`. */
export const outdoorsPlaces = (chain: readonly OutdoorsCasePlace[], id: (at: number) => string): Record<string, unknown>[] =>
  chain.map((p, i) => ({
    id: id(i),
    name: `Place ${id(i)}`,
    type: p.type ?? 'location',
    ...(i + 1 < chain.length ? { parentId: id(i + 1) } : {}),
    ...(p.mark ? { exploration: p.mark } : {}),
    ...(p.outdoors !== undefined ? { outdoors: p.outdoors } : {}),
    ...(p.kept ? { gmOnly: ['outdoors'] } : {}),
  }));
