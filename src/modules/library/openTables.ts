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

/**
 * Whether a GM reference panel reaches players (07 7c-18; 11 G-247, built by LR-10 #1054; private.panel_open_to_players
 * in the database): unless it carries `"gmOnly": true`. Read fail-closed: only a panel with no `gmOnly`, or `false`, is
 * open; any other value (`"true"`, 1) keeps it the GM's (hard rule 5).
 */
export function panelOpenToPlayers(panel: unknown): boolean {
  return isRecord(panel) && (panel.gmOnly === undefined || panel.gmOnly === false);
}

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** The tables that a piece names in its `tableId` and `tableRef` fields, at any depth, each without the name of a pack before it. */
function namedTables(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(namedTables);
  if (!isRecord(value)) return [];
  return Object.entries(value).flatMap(([key, held]) =>
    (key === 'tableId' || key === 'tableRef') && typeof held === 'string' ? [held.replace(/^.*:/, '').trim()] : namedTables(held),
  );
}

/** Whether a top-level panel stays the GM's: a list there hides only the fields it names, and one that names `entries` hides its words (as `panelClosed`, gearRules.ts). */
const topPanelClosed = (panel: unknown): boolean =>
  isRecord(panel) && Array.isArray(panel.gmOnly) ? panel.gmOnly.includes('entries') : !panelOpenToPlayers(panel);

/**
 * The ids of the tables that a GM-only panel of the file names (Francis, 2 Jan 2027: "Keep these three closed"): at the
 * top level, in a rules set, and in what an optional rule changes. A rules set that lists `gmReference` keeps all its
 * panels, and one that lists `byOption` keeps those of its optional rules. Not read: a link in a panel's words, a patch,
 * and a panel of another pack.
 */
export function tablesOfGmPanels(file: unknown): Set<string> {
  if (!isRecord(file)) return new Set();
  const ofSets = list(file.rulesSets).filter(isRecord).flatMap((rules) => {
    const kept = list(rules.gmOnly);
    const closed = (piece: Table, whole: boolean) => list(piece.gmReference).filter((panel) => whole || !panelOpenToPlayers(panel));
    const overrides = isRecord(rules.byOption) ? Object.values(rules.byOption).filter(isRecord) : [];
    const ofOptions = kept.includes('byOption') || kept.includes('gmReference');
    return [...closed(rules, kept.includes('gmReference')), ...overrides.flatMap((piece) => closed(piece, ofOptions))];
  });
  return new Set(namedTables([...ofSets, ...list(file.gmReference).filter(topPanelClosed)]));
}

/** Why a table of a rules part stays the GM's, in words; null when nothing keeps it. `ofGmPanels`: what tablesOfGmPanels answers. */
export function keptInTable(table: Table, ofGmPanels: ReadonlySet<string>): string | null {
  if (isRumoursTable(table)) return 'it is a table of rumours';
  if (table.provenance !== undefined) return 'it has a provenance';
  if (table.playerView !== undefined) return 'it has a title of its own for players';
  if (Array.isArray(table.rows) && table.rows.some((row) => isRecord(row) && row.treasure !== undefined)) return 'a row of it holds treasure';
  if (isItemTable(table)) return "it is a thing's own table";
  if (Object.entries(table).some(([key, value]) => key !== 'gmOnly' && hasMark(value))) return 'a part of it is marked for the GM';
  if (typeof table.id === 'string' && ofGmPanels.has(table.id.trim())) return 'a GM-only panel names it';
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
  const ofGmPanels = tablesOfGmPanels(file);
  const open = new Set<unknown>(tablesInRulesParts(file).filter((table) => keptInTable(table, ofGmPanels) === null));
  if (open.size === 0) return file;
  // The casts: a table opens only out of a file whose `tables` is a list, and only a record is in `open`.
  return { ...file, tables: (file as { tables: unknown[] }).tables.map((table) => (open.has(table) ? { ...(table as Table), gmOnly: false } : table)) };
}
