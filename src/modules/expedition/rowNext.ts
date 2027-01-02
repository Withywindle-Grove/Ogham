// A table row's `next` (07 Tables; ga-2, fi-8, fi-8b): which table it opens by where the party is or by the column rolled.
// Read and followed for tables.ts, which adds the other ways a row leads to a table. Pure.
import type { TableLookup } from './tables.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Where a row's `next` points: one table, or the table of the party's region (07 `{ "regional": true }`, fi-8). */
type NextTable = { tableId: string } | 'regional';

/**
 * A row's next table (07 `next`): the party's region's (fi-8); by terrain (ga-2: a terrain's id or class id → table id, in
 * the pack's order); by the column rolled (fi-8b); and the default.
 */
export interface RowNext {
  regional: boolean;
  byTerrain: { key: string; tableId: string }[];
  byColumn: { column: string; to: NextTable }[];
  default: string | null;
}

/** Where the party is, for a row's next table: the terrain's id and its class (07 Terrain), and the region's own table. */
export interface TerrainKey {
  id: string | null;
  classId: string | null;
  /** The region's table in `wildEncounters.regionalTables` (#1997); none: the region isn't known, or has no table. */
  regionTable?: string | null;
}

/** A row's `next`, read leniently: entries that aren't text are left out; null when nothing is left. */
export function readNext(value: unknown): RowNext | null {
  if (!isRecord(value)) return null;
  const idOf = (id: unknown) => (typeof id === 'string' && id.trim() ? id.trim() : null);
  const regional = value.regional === true;
  const byTerrain = Object.entries(isRecord(value.byTerrain) ? value.byTerrain : {}).flatMap(([key, id]) => {
    const tableId = idOf(id);
    return key.trim() && tableId ? [{ key: key.trim(), tableId }] : [];
  });
  const byColumn = Object.entries(isRecord(value.byColumn) ? value.byColumn : {}).flatMap(([key, target]): RowNext['byColumn'] => {
    const tableId = idOf(target);
    const to = isRecord(target) && target.regional === true ? 'regional' : tableId ? { tableId } : null;
    return key.trim() && to ? [{ column: key.trim(), to }] : [];
  });
  const fallback = idOf(value.default);
  return regional || byTerrain.length > 0 || byColumn.length > 0 || fallback ? { regional, byTerrain, byColumn, default: fallback } : null;
}

/**
 * The table a row's `next` opens (ga-2): the current terrain's (its id first, then its class), else the default; a
 * table the setting rules don't have is passed over. Null when none of them is a table.
 */
export function nextByTerrain(next: RowNext, terrain: TerrainKey | null, known: TableLookup): string | null {
  const keyed = (key: string | null) => (key ? next.byTerrain.find((b) => b.key.toLowerCase() === key.toLowerCase()) : undefined);
  const picked = terrain ? (keyed(terrain.id) ?? keyed(terrain.classId)) : undefined;
  return (picked ? known(picked.tableId) : null) ?? (next.default ? known(next.default) : null);
}

/**
 * The table a row's `next` opens in the column rolled: the party's region's where the row or the column says `regional`
 * (fi-8, fi-8b), the column's own table, else by terrain and the default. Null where the region's table is asked for and
 * the region isn't known or has none: another table in its place would be a guess (#1997).
 */
export function nextInColumn(next: RowNext, column: string | null, ground: TerrainKey | null, known: TableLookup): string | null {
  const to = column === null ? undefined : next.byColumn.find((c) => c.column.toLowerCase() === column.toLowerCase())?.to;
  if (next.regional || to === 'regional') return ground?.regionTable ? known(ground.regionTable) : null;
  return (to ? known(to.tableId) : null) ?? nextByTerrain(next, ground, known);
}
