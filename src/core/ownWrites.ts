// This device's own writes, for the screens that reload on a new log line (performance review 2026-12-06, fix A2).
// A command's log lines come back over the live connection a moment after the command itself has answered. Screens
// used to reload for each burst of those lines, two times and more for one tap. Now a logged command tells the
// screens the moment it has answered (`onOwnWrite`; they reload once for it), and the lines that carry its request
// id are known as its own (`isOwnRequest`), so they need no reload of their own. A line with any other id, or
// none (another device, another tab, the database's own work), reloads as before.

// Request ids of commands this page has run, newest last. A session runs far fewer than this between reloads.
const KEPT = 500;
const own = new Set<string>();
const listeners = new Set<(tables: readonly string[] | null) => void>();
// What the screens reloaded for at each own command's answer: its tables, or null for everything (fix A1).
const reloaded = new Map<string, Set<string> | null>();

/** A logged command starts under this request id. */
export function noteOwnRequest(requestId: string): void {
  own.delete(requestId);
  own.add(requestId);
  if (own.size > KEPT) {
    const oldest = own.values().next().value!;
    own.delete(oldest);
    reloaded.delete(oldest);
  }
}

/**
 * The command failed, or its answer never came: its lines, if the database did write them, reload the screens like
 * anyone's. (A lost answer: the screens reloaded before the write was in, so its lines must not be passed over.)
 */
export function forgetOwnRequest(requestId: string): void {
  own.delete(requestId);
  reloaded.delete(requestId);
}

/** Was this request id one of this page's own commands? */
export function isOwnRequest(requestId: unknown): boolean {
  return typeof requestId === 'string' && own.has(requestId);
}

/**
 * A logged command has answered (done or failed): what it changed is in the database now. `tables` are the tables it
 * wrote, when the device knows them all (`runCommand`); null, or nothing, means "not known": every screen part reloads.
 */
export function ownWriteDone(requestId?: string, tables: readonly string[] | null = null): void {
  if (requestId !== undefined && own.has(requestId)) reloaded.set(requestId, tables ? new Set(tables) : null);
  for (const listener of [...listeners]) listener(tables);
}

/**
 * A log line of one of this page's own commands came back: do the screens still owe a reload for its table? No when
 * the answer's reload covered that table (or everything). Yes, once, when the command wrote a table the device did not
 * know of: the parts that read it reload now, late and not never.
 */
export function ownLineOwesReload(requestId: string, table: string | undefined): boolean {
  if (!reloaded.has(requestId)) return false;
  const tables = reloaded.get(requestId);
  if (!tables) return false;
  if (table === undefined) return true;
  if (tables.has(table)) return false;
  tables.add(table);
  return true;
}

/** Calls `listener` each time one of this page's logged commands has answered, with its tables (null: not known). Returns a function that stops it. */
export function onOwnWrite(listener: (tables: readonly string[] | null) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
