// What the reminder card hands to a check's table pop-up (split from ReminderCard.tsx, #2368).
import type { ReadTable, TableRow } from '../modules/expedition/tables.ts';
import type { ResolvedLoad } from '../modules/expedition/encounterPlay.ts';

/** What the card needs to open a check's table in its pop-up (sf-5; page 44, EN2). */
export interface CardRoll {
  /** The line whose table's pop-up is open; null when none is. */
  openKey: string | null;
  /** The pop-up's X: nothing recorded, and the check waits on its card. */
  onClose: () => void;
  /** The setting's tables, by id. */
  tables: ReadonlyMap<string, ReadTable>;
  /** A row's one-line description (its note, or its stat block's). */
  describe: (row: TableRow) => string | null;
  /** The rows whose encounter is resolved (#2368). */
  loadResolved?: ResolvedLoad;
}
