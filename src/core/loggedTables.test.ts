import { describe, expect, it } from 'vitest';
import { LOGGED_TABLES } from './loggedTables.ts';

// Every migration's text, by file name (Vite reads them; the app's type check has no Node types).
const MIGRATIONS = import.meta.glob<string>('../../supabase/migrations/*.sql', { query: '?raw', import: 'default', eager: true });

/** The tables whose newest `log_change` trigger in the migrations runs after insert, update and delete, on every column. */
function fullyLoggedInMigrations(): string[] {
  const kinds = new Map<string, string>();
  for (const file of Object.keys(MIGRATIONS).sort()) {
    const sql = MIGRATIONS[file]!;
    // "after insert or update of a, b on public.t" is caught too: its events then hold the column list and never equal the full set.
    const found = /(?:create trigger log_change\s+after\s+([a-z_,\s]+?)\s+on\s+public\.([a-z_]+))|(?:drop trigger (?:if exists )?log_change on public\.([a-z_]+))/gi;
    for (const match of sql.matchAll(found)) {
      if (match[2]) kinds.set(match[2], match[1]!.toLowerCase().split(/\s+or\s+/).map((kind: string) => kind.trim()).sort().join(','));
      else kinds.delete(match[3]!);
    }
  }
  return [...kinds].filter(([, kind]) => kind === 'delete,insert,update').map(([table]) => table).sort();
}

describe('the tables a screen part may reload for', () => {
  // A part that reloads only for the tables it names stays stale when a change to one of them brings no log line.
  // So the list holds exactly the tables whose every insert, update and delete is logged, as the migrations say.
  it('are exactly the tables the database logs on every insert, update and delete', () => {
    expect([...LOGGED_TABLES].sort()).toEqual(fullyLoggedInMigrations());
  });
});
