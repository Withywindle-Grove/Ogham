// A table that a stored row names. A check's result and a reminder keep the id of the table's row in the library, so a
// player who reads the row learns nothing of the pack's own id, which is often the printed title (hard rule 5; the
// Scene's final review, N3; private.table_row_id). A row stored before keeps the pack's id. The GM's app works with the
// pack's id: `withPackTable` puts it back where the setting is at hand.
interface TableEntry {
  /** The row in the library, as the setting read keeps it (`CampaignEntry`). */
  entryId?: string;
  kind: string;
  packEntryId: string;
}

/** The row with its table by the pack's id; as it is with no table, no setting read yet, or a table the setting lacks. */
export function withPackTable<T extends { tableId: string | null }>(row: T, setting: { all: readonly TableEntry[]; ownEntries?: readonly TableEntry[] } | null): T {
  if (!row.tableId || !setting) return row;
  const entry = [setting.all, setting.ownEntries ?? []].flatMap((from) => from.find((e) => e.kind === 'table' && e.entryId === row.tableId) ?? [])[0];
  return entry ? { ...row, tableId: entry.packEntryId } : row;
}
