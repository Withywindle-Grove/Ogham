// The way of exploring (spec scene-build, SB1; scn-2, scn-12; #1655): the one reader that says whether a group explores
// its place as a Dungeon, in the Wilderness or Waterborne. The light warning, the rest and camp rules, the weather and an
// encounter's distance ask it. How long a step of the clock is stays the expedition's method's own (modes.ts). Pure.
import { chainAreaOf, type ChainPlace } from './areas.ts';
import { isPointToPoint, type Mode } from './modes.ts';

/** The ways of exploring, as a pack writes them on a place (07, `exploration`). */
export const WAYS_OF_EXPLORING = ['dungeon', 'wilderness', 'waterborne'] as const;
export type WayOfExploring = (typeof WAYS_OF_EXPLORING)[number];

/** A place entry's own mark; null when it has none, or none the app can read (pack:check refuses that one). */
export function explorationMark(data: Record<string, unknown>): WayOfExploring | null {
  return WAYS_OF_EXPLORING.find((way) => way === data.exploration) ?? null;
}

export interface ExploredPlace {
  /** The place the group is at, then the places it sits in; empty where it isn't known (a typed place, a player's device). */
  chain: readonly ChainPlace[];
  /** The GM's choices, by the place's entry id in the chain's pack. */
  choices?: ReadonlyMap<string, WayOfExploring>;
  /** The expedition's method. */
  method: Pick<Mode, 'id' | 'pace' | 'forArea'>;
}

/**
 * The way a group explores its place. The nearest answer up the chain decides, the GM's or the pack's; on one place the
 * GM's wins. With no answer, a place whose nearest Area is played as a dungeon is Dungeon and any other is Wilderness.
 * Only where the place isn't known does the method answer: one stepped by turns is Dungeon; Point to point, or a mode for
 * point-to-point Areas, is not.
 */
export function wayOfExploring({ chain, choices, method }: ExploredPlace): WayOfExploring {
  for (const place of chain) {
    const said = choices?.get(place.entryId) ?? explorationMark(place.data);
    if (said) return said;
  }
  if (chain.length > 0) return chainAreaOf(chain)?.mode === 'dungeon' ? 'dungeon' : 'wilderness';
  return method.pace === 'turn' && !isPointToPoint(method) && method.forArea !== 'pointToPoint' ? 'dungeon' : 'wilderness';
}

/** The way where only the expedition's method is known. */
export const wayOfMethod = (method: ExploredPlace['method']): WayOfExploring => wayOfExploring({ chain: [], method });
