// Which row a change is on, and which request made it: what a command answers and a toast's Undo is given.
import type { Database } from './database.types.ts';

/**
 * The one row a change is on: its table and id, as the log keeps them (`events.target_table`, `target_id`). The table
 * is one the database has, by name, so a misspelt one is a type error rather than an Undo that finds nothing.
 */
export interface ChangeTarget {
  table: keyof Database['public']['Tables'];
  id: string;
  /**
   * The request that made the change, on a row a command answered: toasts stand side by side (std-49), so an older one's
   * Undo must find its own change and not a newer one of the same kind on the row.
   */
  request?: string;
}
