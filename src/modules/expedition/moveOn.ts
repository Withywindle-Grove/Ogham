// Moving on between linked spots, its words (plan dec-7-linked-spots-screens.md piece 4a; mc-41, mc-41a; mockup
// december/01 frames 11, 12, 13, F2, F2b). Pure: the parts in src/ui/MoveOnParts.tsx draw what these say.

import type { Barrier, RouteWay } from '../library/routes.ts';
import type { Chance } from './modes.ts';
import { chainOf, checkChanceWords, oldIdsOf, placeCheckOf, type ChainEntry, type RuleSwitch } from './placeRules.ts';

/** "1 turn", "3 turns", "0 turns": a whole amount and its unit, in words. */
export function timeWords(value: number, unit: string): string {
  const one = unit.trim().toLowerCase().replace(/s$/, '');
  return `${value} ${one}${value === 1 ? '' : 's'}`;
}

/** A way's own time ("1 turn"). */
export const wayTimeWords = (way: Pick<RouteWay, 'value' | 'unit'>): string => timeWords(way.value, way.unit);

/** A place's name inside a sentence: a leading "The" is lower-cased ("by way of the breakwater"), the rest as written. */
export function inSentence(name: string): string {
  return name.replace(/^The /, 'the ');
}

/** "the breakwater’s" for a name, inside a sentence. */
const possessive = (name: string) => `${inSentence(name)}’${/s$/i.test(name) ? '' : 's'}`;

/**
 * How long the move takes, on the sheet's Takes line: the way's time, then any obstacle's extra turns and the whole
 * ("2 turns, and 2 more for the obstacle: 4 turns."). A way counted in another unit keeps its own and adds the turns
 * without a sum ("2 hours, and 1 turn more for the obstacle.").
 */
export function takesWords(way: Pick<RouteWay, 'value' | 'unit'>, barrier: Pick<Barrier, 'extraTurns'> | null): string {
  const base = wayTimeWords(way);
  const extra = barrier?.extraTurns ?? 0;
  // A way with no time (SB10): the obstacle's turns alone, or none.
  if (way.value === 0) return extra === 0 ? 'No time given.' : `${timeWords(extra, 'turn')} for the obstacle.`;
  if (extra === 0) return `${base}.`;
  if (way.unit === 'turn') return `${base}, and ${extra} more for the obstacle: ${timeWords(way.value + extra, 'turn')}.`;
  return `${base}, and ${timeWords(extra, 'turn')} more for the obstacle.`;
}

/**
 * The name an obstacle is shown by (pf-12f): its own `name`, else the name of the place its crossing passes
 * (`through`), else none, and the heading is "Obstacle" alone. The GM's: a player learns it only after a No (dp-5, 4b).
 */
export function obstacleNameOf(barrier: Pick<Barrier, 'name'>, throughName?: string | null): string | null {
  return barrier.name || throughName?.trim() || null;
}

/** The obstacle block's first line, before the book's note: "2 turns more." (empty when it takes no more time). */
export function obstacleExtraWords(barrier: Pick<Barrier, 'extraTurns'>): string {
  return barrier.extraTurns > 0 ? `${timeWords(barrier.extraTurns, 'turn')} more.` : '';
}

/** A check a move asks for, as the sheet names it. */
export interface MoveCheck {
  /** Never an id (p2p-18, `checkNameOf`). */
  name: string;
  chance: Chance | null;
  /**
   * The name of the table it always rolls, for a check that is a roll on its table (p2p-19, `rollsItsTable`): the Then
   * line reads "a roll on <it>". Absent or null for a check with a chance.
   */
  roll?: string | null;
}

/**
 * The place an obstacle's crossing passes (`barrier.through`), when it has a check of its own: its name and its chance
 * ("with the breakwater’s chance", frame 13), read by piece 3's `placeCheckOf`. A `through` stored before an Update
 * renamed the place finds the place that lists it in `replaces` now (#555), by the one rename reader (`oldIdsOf`), as
 * ways and `opensAfter` do. Null when the place isn't in the entries, or the check `placeCheckOf` finds is a place's it
 * sits in rather than its own (that one is the move's check already).
 */
export function throughCheckOf(entries: readonly ChainEntry[], packId: string, throughId: string | null, switches: readonly RuleSwitch[]): { placeName: string; chance: Chance | null } | null {
  if (!throughId) return null;
  const inPack = entries.filter((e) => e.packId === packId);
  const place = inPack.find((e) => e.entryId === throughId) ?? inPack.find((e) => oldIdsOf(inPack, e).includes(throughId));
  if (!place) return null;
  const found = placeCheckOf(chainOf(entries, packId, place.entryId), switches);
  return found && !found.none && found.owner.entryId === place.entryId ? { placeName: found.owner.name, chance: found.check.chance } : null;
}

/**
 * The sheet's Then line: the check the move asks for, with its chance ("Encounter check, 1 in 6."); where the way
 * passes a place with its own check (an obstacle's `through`, read by `placeCheckOf` on that place), that place's
 * chance ("Encounter check, with the breakwater’s chance: 2 in 6."). A check that is a roll on its table (p2p-19)
 * reads "a roll on Encounters in the harbour." (page 24, WY1a). The words name the die, for `DiceWords`. Null with no
 * check. The list has no foot line naming the check (p2p-17; page 24, WY1d).
 */
export function thenWords(check: MoveCheck | null, through?: { placeName: string; chance: Chance | null } | null): string | null {
  if (!check) return null;
  const passing = through ? checkChanceWords(through.chance) : null;
  if (through && passing) return `${check.name}, with ${possessive(through.placeName)} chance: ${passing}.`;
  const chance = checkChanceWords(check.chance);
  if (chance) return `${check.name}, ${chance}.`;
  return check.roll ? `a roll on ${check.roll}.` : `${check.name}.`;
}
