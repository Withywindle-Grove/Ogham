// The way of exploring (spec scene-build, SB1; scn-2, scn-12; #1655): the one reader that says whether a group explores
// its place as a Dungeon, in the Wilderness or Waterborne. The light warning, the rest and camp rules, the weather and an
// encounter's distance ask it. How long a step of the clock is stays the expedition's method's own (modes.ts). Pure.
import { chainAreaOf, type ChainPlace } from './areas.ts';
import { isPointToPoint, type Mode } from './modes.ts';

/** The ways of exploring, as a pack writes them on a place (07, `exploration`). */
export const WAYS_OF_EXPLORING = ['dungeon', 'wilderness', 'waterborne'] as const;
export type WayOfExploring = (typeof WAYS_OF_EXPLORING)[number];

/** The ways by name (page 97, 97-G47). */
export const WAY_NAMES: Readonly<Record<WayOfExploring, string>> = { dungeon: 'Dungeon', wilderness: 'Wilderness', waterborne: 'Waterborne' };

/** A place entry's own mark; null when it has none, or none the app can read (pack:check refuses that one). */
export function explorationMark(data: Record<string, unknown>): WayOfExploring | null {
  return WAYS_OF_EXPLORING.find((way) => way === data.exploration) ?? null;
}

/** The GM's choices for a place (scn-12; #2432), by the place's entry id in the chain's pack as it was when they chose. */
export interface WayChoice {
  entryId: string;
  /** Null: the GM ended it, and the pack's mark (or the default) decides again. */
  way: WayOfExploring | null;
  /** A mark covered the place when they chose (an override); else none did, and a mark a pack update brings wins over it. */
  overMark: boolean;
  /** The GM's mark of the open sky (#2432): outdoors, indoors; absent or null, no mark of theirs. */
  outdoors?: boolean | null;
}

export interface ExploredPlace {
  /** The place the group is at, then the places it sits in; empty where it isn't known (a typed place, a player's device). */
  chain: readonly (ChainPlace & { oldIds?: readonly string[] })[];
  /** The GM's choices in the chain's pack, newest first. */
  choices?: readonly WayChoice[];
  /**
   * What the database worked out for the group (`loadGroupWays`): its place's marks, its Area and the GM's choices, which
   * a player's device can't read. Null or absent where it doesn't say (a typed place with no choice, no place).
   */
  known?: WayOfExploring | null;
  /** The expedition's method. */
  method: Pick<Mode, 'id' | 'pace' | 'forArea'>;
}

/** The GM's choices on one place of the chain: the newest, by its id now or an old one. */
const choiceAt = (place: ExploredPlace['chain'][number], choices: ExploredPlace['choices']): WayChoice | undefined =>
  choices?.find((c) => c.entryId === place.entryId || place.oldIds?.includes(c.entryId));

/**
 * The nearest answer up the chain, the GM's or the pack's, on one place the GM's; null with none. A choice the GM made
 * where no mark was counts only while no mark covers the place (scn-12).
 */
export function saidWayOf({ chain, choices }: Pick<ExploredPlace, 'chain' | 'choices'>): WayOfExploring | null {
  const marked = chain.some((place) => explorationMark(place.data) !== null);
  for (const place of chain) {
    const choice = choiceAt(place, choices);
    const said = (choice && (choice.overMark || !marked) ? choice.way : null) ?? explorationMark(place.data);
    if (said) return said;
  }
  return null;
}

/**
 * The way a group explores its place: the database's answer where there is one (`known`), else the same rule here: the
 * nearest answer up the chain (`saidWayOf`). With no answer, a place whose nearest Area is played as a dungeon is Dungeon and any other is Wilderness.
 * Only where the place isn't known does the method answer: one stepped by turns is Dungeon; Point to point, or a mode for
 * point-to-point Areas, is not.
 */
export function wayOfExploring({ chain, choices, known, method }: ExploredPlace): WayOfExploring {
  if (known) return known;
  const said = saidWayOf({ chain, choices });
  if (said) return said;
  if (chain.length > 0) return chainAreaOf(chain)?.mode === 'dungeon' ? 'dungeon' : 'wilderness';
  return method.pace === 'turn' && !isPointToPoint(method) && method.forArea !== 'pointToPoint' ? 'dungeon' : 'wilderness';
}

/** A place entry's own mark of the open sky (07, `outdoors`; #2438): outdoors, indoors, or null when it has none. */
export const outdoorsMark = (data: Record<string, unknown>): boolean | null => (typeof data.outdoors === 'boolean' ? data.outdoors : null);

/**
 * The nearest mark of the open sky up the chain, on one place the GM's (#2432) before the pack's; null with none. The
 * database's copy: private.outdoors_of_place.
 */
export function outdoorsSaid({ chain, choices }: Pick<ExploredPlace, 'chain' | 'choices'>): boolean | null {
  for (const place of chain) {
    const said = choiceAt(place, choices)?.outdoors ?? outdoorsMark(place.data);
    if (said !== null) return said;
  }
  return null;
}

/**
 * The way that the weather and the players' tiles go by (tsr-12): outdoors, a place played as a Dungeon has the day's weather, as
 * the Wilderness has; indoors, no place has it. Null: no mark, so the way itself says it. The rest, the camp, the steps
 * and an encounter's distance keep the way.
 */
export function skyWay(way: WayOfExploring, outdoors: boolean | null): WayOfExploring {
  if (outdoors === false) return 'dungeon';
  return outdoors && way === 'dungeon' ? 'wilderness' : way;
}

/**
 * The way where a mark outdoors counts and one indoors doesn't (#2438): for the dark, as a lit inn is not dark, and for the
 * weather of a day's travel, as a party that starts the day indoors still travels through it. A place with no way of its
 * own (null) takes a mark outdoors alone; else the method says its way.
 */
export const wayInTheOpen = <W extends WayOfExploring | null>(way: W, sky: W): W => (way === 'dungeon' || (way === null && sky !== 'dungeon') ? sky : way);

/** `skyWay` of a group's place: the database's answer where there is one (`known`), else the nearest mark (`outdoorsSaid`). */
export const skyOf = ({ chain, choices, known, way }: Pick<ExploredPlace, 'chain' | 'choices' | 'known'> & { way: WayOfExploring }): WayOfExploring =>
  known ?? skyWay(way, outdoorsSaid({ chain, choices }));

/** The way where only the expedition's method is known. */
export const wayOfMethod = (method: ExploredPlace['method']): WayOfExploring => wayOfExploring({ chain: [], method });
