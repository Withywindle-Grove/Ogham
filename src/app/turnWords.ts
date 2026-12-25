// Turn the undead's words (loop 9a, RC-9 #987; 84-B1, 84-I1): the tile's value and the targets line. The app rolls
// nothing: the player rolls at the table (mgt-30, #2133). Pure; the screens (`turnUndead.tsx`) draw them.
import type { Turning } from '../modules/characters/turning.ts';

/** A Hit Dice column's number alone ("2 HD" reads 2), for the tile's value; null for a label of other words. */
const hitDiceOf = (column: string): string | null => /^\s*(\d+(?:\s*[-–+]\s*\d*)?)\s*(?:HD|Hit Dice)?\s*$/iu.exec(column)?.[1]?.replace(/\s+/gu, '') ?? null;

/**
 * The tile's value (84-B1): the Hit Dice the turner affects by a roll, "1 to 4 Hit Dice by a roll", one column "2 Hit
 * Dice by a roll"; columns the pack labels in other words keep its words ("Shades to Wights by a roll"). With no matrix,
 * "By a roll"; with a matrix but no target at the turner's level, "None at your level".
 */
export function reachWords(turning: Pick<Turning, 'targets' | 'reach'>): string {
  if (turning.targets === null) return 'By a roll';
  if (!turning.reach) return 'None at your level';
  const { from, to } = turning.reach;
  const [a, b] = [hitDiceOf(from), hitDiceOf(to)];
  if (a !== null && b !== null) return a === b ? `${a} Hit Dice by a roll` : `${a} to ${b} Hit Dice by a roll`;
  return from === to ? `${from} by a roll` : `${from} to ${to} by a roll`;
}

/** The targets in words, "2 HD: 5+, 3 HD: 9+" (a comma, never a middle dot: words rule 11), an automatic result as the pack writes it ("1 HD: S"); '' with none. */
export const targetsWords = (turning: Pick<Turning, 'targets'>): string =>
  (turning.targets ?? []).map((t) => ('roll' in t ? `${t.column}: ${t.roll}+` : `${t.column}: ${t.auto}`)).join(', ');
