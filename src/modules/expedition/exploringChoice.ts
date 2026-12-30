// What the GM picks from in a row of ways of exploring (#2296): Start expedition's row and the ⋯ menu's Exploration
// pop-up. Three are the way a place is explored (`WayOfExploring`, SB1); Point to point is the expedition's method, as an
// Area marked `pointToPoint` is played (`methodOfArea`), and no way is kept with it: light, rest and an encounter's
// distance go on following the place. Pure.
import { methodOfArea } from './areas.ts';
import { isPointToPoint, modeById, type Mode } from './modes.ts';
import { WAY_NAMES, type WayOfExploring } from './wayOfExploring.ts';

export type ExploringChoice = WayOfExploring | 'pointToPoint';

/** The choices by name. */
export const CHOICE_NAMES: Readonly<Record<ExploringChoice, string>> = { ...WAY_NAMES, pointToPoint: 'Point to point' };

const ORDER: readonly ExploringChoice[] = ['dungeon', 'pointToPoint', 'wilderness', 'waterborne'];

/** The row's four choices, in its order. */
export const EXPLORING_CHOICES = ORDER.map((value) => ({ value, label: CHOICE_NAMES[value] }));

/** The three that are a place's own way: a split party's groups each have theirs, and the expedition has one method. */
export const WAY_CHOICES = EXPLORING_CHOICES.filter((c) => c.value !== 'pointToPoint');

/** Whether the expedition's method (`current`, its mode id) is point to point: the app's own, or the setting's marked for it. */
export function playsPointToPoint(current: string, modes: readonly Mode[]): boolean {
  return isPointToPoint(current) || modeById(modes, current)?.id === methodOfArea('pointToPoint', modes);
}

/** The choice in force for the group shown: Point to point by the expedition's method while the party is together, else its place's way. */
export function choiceNow(way: WayOfExploring, groupLabel: string | null, method: { current: string; modes: readonly Mode[] } | null): ExploringChoice {
  return method && groupLabel === null && playsPointToPoint(method.current, method.modes) ? 'pointToPoint' : way;
}
