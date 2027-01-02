// The highest level of a character (#2635; page 124, frames 124-2a to 2c, approved 2027-01-01; clw-3 to clw-5): the
// class's last level, or the kindred's own limit in that class when it is lower. Creation's Starting level, the player's
// Experience and the GM's Give a level read it here and say the same line. The GM may go over a kindred's limit, never
// over the class's last level: the class has no figures there.
import { raceClassLimit } from '../library/classLimits.ts';
import { aOrAn } from './patrons.ts';

export interface HighestLevel {
  level: number;
  /** Whose limit it is. */
  by: 'kindred' | 'class';
  /** "Level 8 is the highest for a Bog folk Lantern Warden." */
  words: string;
}

const isLevel = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1;

/**
 * The highest level at this class and kindred (the kindred as the character plays it); null when neither sets one. A
 * character whom the GM took over the kindred's limit (`level`) has only the class's left once it is there.
 */
export function highestLevelOf(
  { klass, classIds, className, race, raceName }: { klass: Record<string, unknown> | null | undefined; /** Every id the class goes by, its own first: a kindred's table may name one from before a rename. */ classIds: readonly string[]; className: string | null; race: Record<string, unknown> | null | undefined; raceName: string | null },
  level = 0,
): HighestLevel | null {
  const last = isLevel(klass?.maxLevel) ? klass.maxLevel : null;
  const limit = classIds.map((id) => raceClassLimit(race, id)).find((found) => found.closedBy === null)?.maxLevel ?? null;
  const named = className ?? 'character of this class';
  const words = (top: number, who: string) => `Level ${top} is the highest for ${aOrAn(who)}.`;
  if (isLevel(limit) && (last === null || (limit < last && level < last))) return { level: limit, by: 'kindred', words: words(limit, [raceName, named].filter(Boolean).join(' ')) };
  return last === null ? null : { level: last, by: 'class', words: words(last, named) };
}

/** An XP table with no row above the highest level, so nothing shows a next level that cannot come. */
export function tableToHighest(table: Record<string, unknown> | null, highest: HighestLevel | null): Record<string, unknown> | null {
  if (!table || !highest || !Array.isArray(table.levels)) return table;
  return { ...table, levels: table.levels.filter((r) => typeof (r as { level?: unknown } | null)?.level !== 'number' || (r as { level: number }).level <= highest.level) };
}

/** What the figures hold of it: the highest level, the class's XP table as the sheets read it, and the whole table. */
export function highestFigures(who: Parameters<typeof highestLevelOf>[0], level: number, wholeXpTable: Record<string, unknown> | null) {
  const highest = highestLevelOf(who, level);
  return { highest, wholeXpTable, xpTable: tableToHighest(wholeXpTable, highest) };
}
