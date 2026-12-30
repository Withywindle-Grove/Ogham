// The turn's distance (DT1 of docs/specs/dungeon-turn.md; P-1, dxa-6; 82-1, 82-12): how far a group goes in one turn
// of a mode whose movement is `perStep` (07, Movement). The group's slowest member with a known speed (its movement,
// `movementOf`) through the pack's `formula`, or its `familiarFormula` when the GM marks the turn familiar ground. A rate
// is shown as the pack gives it, never cut (82-12, 999 ft), and whole, rounded down (hard rule 8). A formula written in
// words, or no member with a speed, gives no figure and the words to show. Pure; the GM's dungeon map reads it.
import type { PerStepMovement } from './modes.ts';
import { perDayFor, type Traveller } from './travel.ts';

/** The app's words when there is no figure to show. */
export const TURN_DISTANCE_WORDS = {
  noSpeed: 'No speed for anyone in the group',
  setSpeed: 'Set a speed on a character.',
} as const;

export type TurnDistance =
  | {
      kind: 'figure';
      /** Whole, never below 0, never capped. */
      distance: number;
      /** The pack's unit ("ft"). */
      unit: string;
      /** The member who sets the pace. */
      slowest: Traveller & { speed: number };
      /** Whether the familiar formula gave the figure (false when the turn is marked but the pack gives no familiar formula). */
      familiar: boolean;
    }
  | { kind: 'none'; words: string };

/** The turn's distance for a group; null for a mode with no `perStep` movement. */
export function turnDistance(perStep: PerStepMovement | null, members: readonly Traveller[], familiar: boolean): TurnDistance | null {
  if (!perStep) return null;
  const familiarFormula = familiar ? perStep.familiarFormula : null;
  const useFamiliar = familiarFormula !== null;
  const formula = familiarFormula ?? perStep.formula;
  const known = members.filter((m): m is Traveller & { speed: number } => m.speed !== null);
  if (!known.length) return { kind: 'none', words: TURN_DISTANCE_WORDS.noSpeed };
  const slowest = known.reduce((a, b) => (b.speed < a.speed ? b : a));
  const distance = perDayFor(formula, slowest.speed);
  if (distance === null) return { kind: 'none', words: formula };
  return { kind: 'figure', distance: Math.max(0, distance), unit: perStep.unit, slowest, familiar: useFamiliar };
}

/** "100 ft a turn", or null where there is no figure. */
export function distanceFigure(distance: TurnDistance | null): string | null {
  return distance?.kind === 'figure' ? `${distance.distance} ${distance.unit} a turn` : null;
}

/** The words where there is no figure: what is missing and how to fix it, or the pack's own words. */
export function distanceWords(distance: TurnDistance | null): string | null {
  if (distance?.kind !== 'none') return null;
  return distance.words === TURN_DISTANCE_WORDS.noSpeed ? `${distance.words}. ${TURN_DISTANCE_WORDS.setSpeed}` : distance.words;
}
