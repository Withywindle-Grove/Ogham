// Turn the undead's words and roll (loop 9a, RC-9 #987; spec magic-tab-read-and-cast, The bento's Turn the undead
// tile and The screens' Turn; 84-B1, 84-I1): the tile's value, the targets line, the toast and the roll on the device.
// Pure; the screens (`turnUndead.tsx`) draw them.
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

/** The die's sides ("d20" has 20); null for a die the words don't give as a number of sides. */
export const sidesOf = (die: string | null): number | null => {
  const n = die ? /d(\d+)/iu.exec(die)?.[1] : undefined;
  return n && Number(n) > 1 ? Number(n) : null;
};

/** The targets a roll meets: a number it reaches, and every automatic result; in the table's column order. */
export const metBy = (rolled: number, turning: Pick<Turning, 'targets'>) => (turning.targets ?? []).filter((t) => ('roll' in t ? rolled >= t.roll : true));

/**
 * Turn's toast (spec, The screens: "Rolled 11: turns 2 HD and 3 HD"): the roll and the targets it meets, an automatic
 * one with the pack's word ("1 HD (S)"); "turns nothing" when it meets none. With no matrix, the roll alone: the GM
 * reads it against the book.
 */
export function turnToastText(rolled: number, turning: Pick<Turning, 'targets'>): string {
  if (turning.targets === null) return `Rolled ${rolled}`;
  const met = metBy(rolled, turning).map((t) => ('roll' in t ? t.column : `${t.column} (${t.auto})`));
  if (met.length === 0) return `Rolled ${rolled}: turns nothing`;
  const list = met.length === 1 ? met[0]! : `${met.slice(0, -1).join(', ')} and ${met.at(-1)!}`;
  return `Rolled ${rolled}: turns ${list}`;
}

/** One roll of a die of `sides`, on the device (spec: Turn rolls the turning die), 1 to `sides`. */
export const rollOn = (sides: number, random: () => number = Math.random) => Math.min(sides, 1 + Math.floor(random() * sides));

