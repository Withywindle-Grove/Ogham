// Which of a pack's tables the players may read because of the part they stand in (#553; ds4-Fd, Francis, 4 Dec 2026:
// "Any table in a rules part is readable by players, unless it is marked GM-only. Toolkit and adventure tables stay the
// GM's"). The reader writes the mark `"gmOnly": false` on such a table, and the database has one rule for who reads a
// table: that mark, and never a table of rumours (private.library_read; fs-1, rm-3). Read alike by the importer and the
// checker. The tables stored before got the mark from supabase/migrations/20270102002240_gaps_1633_553_players_reads.sql.
//
// A table in a rules part stays the GM's while it says anything of its own in `gmOnly`, and while it holds something that
// players may not read: opened, that would reach them (hard rule 5), and left out of it, the GM would lose it. A pack
// opens such a table with its own `"gmOnly": false`, and the importer then says what it leaves out. Pure.
import { isRumoursTable } from './rumours.ts';
import { partOf, readParts } from './supplementParts.ts';

type Table = Record<string, unknown>;
const isRecord = (value: unknown): value is Table => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The uses of a thing's own table: its words are for the one who holds the thing, once its true name is known (07; public.item_table). */
const ITEM_USES = ['treasure.itemUse', 'treasure.itemFound', 'treasure.itemReference'];
const isItemTable = (table: Table) => [table.uses, table.use].flat().some((use) => typeof use === 'string' && ITEM_USES.includes(use));

/** Whether a mark for the GM stands anywhere in this: in a row, or in a part of one. */
const hasMark = (value: unknown): boolean =>
  Array.isArray(value) ? value.some(hasMark) : isRecord(value) && (value.gmOnly !== undefined || Object.values(value).some(hasMark));

/** The ids of a file's rules parts, as the app reads its parts everywhere (and stores them, for the migration to read). */
const rulesParts = (parts: unknown): Set<string> => new Set(readParts(parts).parts.filter((p) => p.kind === 'rules').map((p) => p.id));

/** What a table holds that players may not read, in words; null when nothing. */
export function keptInTable(table: Table): string | null {
  if (isRumoursTable(table)) return 'it is a table of rumours';
  if (table.provenance !== undefined) return 'it has a provenance';
  if (table.playerView !== undefined) return 'it has a title of its own for players';
  if (Array.isArray(table.rows) && table.rows.some((row) => isRecord(row) && row.treasure !== undefined)) return 'a row of it holds treasure';
  if (isItemTable(table)) return "it is a thing's own table";
  if (Object.entries(table).some(([key, value]) => key !== 'gmOnly' && hasMark(value))) return 'a part of it is marked for the GM';
  return null;
}

/** The tables of a pack file that stand in a rules part and say nothing of who reads them. */
export function tablesInRulesParts(file: unknown): Table[] {
  if (!isRecord(file) || !Array.isArray(file.tables)) return [];
  const rules = rulesParts(file.parts);
  return file.tables.filter(isRecord).filter((table) => table.gmOnly === undefined && rules.has(partOf(table)));
}

/** The pack file with `"gmOnly": false` on each table that its part opens to players; the same file when there is none. */
export function withOpenTables<File>(file: File): File {
  const open = new Set<unknown>(tablesInRulesParts(file).filter((table) => keptInTable(table) === null));
  if (open.size === 0) return file;
  // The casts: a table opens only out of a file whose `tables` is a list, and only a record is in `open`.
  return { ...file, tables: (file as { tables: unknown[] }).tables.map((table) => (open.has(table) ? { ...(table as Table), gmOnly: false } : table)) };
}
