// The one case table of the way of exploring (spec scene-build, SB1; scn-2, scn-12; #1655, #1663; cs-36): each case is one
// chain of invented places, nearest first, the GM's choices on them, and the way it gives. The app's reader runs it in
// src/modules/expedition/wayOfExploring.test.ts; src/testing/scenarios/exploration.scenario.ts runs it on the stand-in and
// on the real database (private.way_of_place), so the two copies can't part. Each rule in the order has a pair of cases
// where the wrong order gives another answer.
import type { AreaMode } from '../modules/expedition/areas.ts';
import type { WayOfExploring } from '../modules/expedition/wayOfExploring.ts';

export interface WayCasePlace {
  type?: 'location' | 'area' | 'region';
  /** The pack's mark (`exploration`). */
  mark?: WayOfExploring;
  /** How an Area is played (`mode`). */
  mode?: AreaMode;
  /** The pack keeps for the GM which place this one sits in (`parentId`), and writes it with blanks around it (#1957). */
  parentKept?: boolean;
  /** The GM's choice for this place: over a mark, where no mark was, or ended (null). */
  choice?: { way: WayOfExploring | null; overMark: boolean };
}

export interface WayCase {
  what: string;
  /** The place the group is at, then the places it sits in. */
  chain: WayCasePlace[];
  way: WayOfExploring;
}

const over = (way: WayOfExploring) => ({ way, overMark: true });
const unmarked = (way: WayOfExploring) => ({ way, overMark: false });
const ended = { way: null, overMark: false };

export const WAY_CASES: WayCase[] = [
  { what: "the place's own mark", chain: [{ mark: 'waterborne' }], way: 'waterborne' },
  { what: 'the nearest mark, the Area’s further up', chain: [{ mark: 'dungeon' }, { type: 'area', mark: 'waterborne' }], way: 'dungeon' },
  { what: 'the nearest mark, the other way round', chain: [{ mark: 'waterborne' }, { type: 'area', mark: 'dungeon' }], way: 'waterborne' },
  { what: 'a mark on the region reaches a place inside it, past an Area played as a dungeon', chain: [{}, { type: 'area', mode: 'dungeon' }, { type: 'region', mark: 'waterborne' }], way: 'waterborne' },
  { what: "the GM's override wins over the mark on the same place", chain: [{ mark: 'dungeon', choice: over('waterborne') }], way: 'waterborne' },
  { what: 'a nearer mark wins over an override further up', chain: [{ mark: 'dungeon' }, { type: 'area', mark: 'wilderness', choice: over('waterborne') }], way: 'dungeon' },
  { what: 'a nearer override wins over a mark further up', chain: [{ choice: over('waterborne') }, { type: 'area', mark: 'dungeon' }], way: 'waterborne' },
  { what: 'an override that stays though the pack took its mark away', chain: [{ choice: over('waterborne') }, { type: 'area', mode: 'dungeon' }], way: 'waterborne' },
  { what: "a choice where no mark is wins over the Area's mode", chain: [{ choice: unmarked('wilderness') }, { type: 'area', mode: 'dungeon' }], way: 'wilderness' },
  { what: 'a choice further up reaches the places inside', chain: [{}, { type: 'area', mode: 'dungeon' }, { type: 'region', choice: unmarked('waterborne') }], way: 'waterborne' },
  { what: 'the nearer of two choices', chain: [{ choice: unmarked('dungeon') }, { type: 'area', choice: unmarked('waterborne') }], way: 'dungeon' },
  { what: 'a mark that came later wins over a choice made where none was, on the same place', chain: [{ mark: 'dungeon', choice: unmarked('waterborne') }], way: 'dungeon' },
  { what: 'and from further up, over a nearer choice', chain: [{ choice: unmarked('waterborne') }, { type: 'area', mark: 'dungeon' }], way: 'dungeon' },
  { what: 'an ended choice says nothing: the mark decides', chain: [{ mark: 'dungeon', choice: ended }], way: 'dungeon' },
  { what: 'an ended choice says nothing: the Area decides', chain: [{ choice: ended }, { type: 'area', mode: 'dungeon' }], way: 'dungeon' },
  { what: 'with no answer, an Area played as a dungeon is Dungeon', chain: [{}, { type: 'area', mode: 'dungeon' }], way: 'dungeon' },
  { what: 'with no answer, only the nearest Area counts', chain: [{}, { type: 'area', mode: 'pointToPoint' }, { type: 'area', mode: 'dungeon' }], way: 'wilderness' },
  { what: 'a parent the pack keeps for the GM is followed to the Area', chain: [{ parentKept: true }, { type: 'area', mode: 'dungeon' }], way: 'dungeon' },
  { what: 'and to a mark further up', chain: [{ parentKept: true }, { type: 'area', mode: 'dungeon', parentKept: true }, { type: 'region', mark: 'waterborne' }], way: 'waterborne' },
  { what: 'with no answer, a settlement is Wilderness', chain: [{}, { type: 'area', mode: 'settlement' }], way: 'wilderness' },
  { what: 'with no answer, a place in no Area is Wilderness', chain: [{}], way: 'wilderness' },
];
