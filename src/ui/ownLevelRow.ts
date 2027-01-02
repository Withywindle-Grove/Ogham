// The row of a level table that is the character's own (fx2-18), for every part that prints a book's table in a
// character's rules: the spread (SpreadReader), the open book and an entry (BookBlocks), and a pop-up (RuleText; #2530).
import { plainLinks } from '../modules/library/linkMarks.ts';

/** Said after the own row's first cell, never shown: the row is bold. */
export const YOUR_LEVEL = ', your level';

/** A table as either reader of rule text gives it: `die` and `byRoll` both say that it is rolled on. */
interface LevelTable {
  die?: string | null;
  byRoll?: true;
  columns: readonly string[];
  rows: readonly (readonly string[])[];
}

/** A level as a table's first cell gives it: "3", "1 to 4", "1-4", "1–4", "9+"; null for anything else. */
function levelSpan(cell: string): [number, number] | null {
  const words = plainLinks(cell).trim();
  let m = /^(\d+)$/.exec(words);
  if (m) return [Number(m[1]), Number(m[1])];
  m = /^(\d+)\s*(?:to|-|–|—)\s*(\d+)$/.exec(words);
  if (m) return [Number(m[1]), Number(m[2])];
  m = /^(\d+)\s*\+$/.exec(words);
  if (m) return [Number(m[1]), Infinity];
  return null;
}

/**
 * The row of a level table that holds the character's level (fx2-18: "the character's row bold"): a table, not rolled
 * on (no die), whose first column is headed by the level ("Level") and whose every first cell reads as a level or a
 * span of levels. The first row that holds it; null for any other table, or without a level.
 */
export function ownLevelRow(table: LevelTable, level: number | undefined): number | null {
  if (level === undefined || table.die || table.byRoll) return null;
  if (!/\blevels?\b/i.test(plainLinks(table.columns[0] ?? ''))) return null;
  const spans = table.rows.map((row) => levelSpan(row[0] ?? ''));
  if (spans.length === 0 || spans.some((s) => s === null)) return null;
  const found = spans.findIndex((s) => s !== null && level >= s[0] && level <= s[1]);
  return found < 0 ? null : found;
}
