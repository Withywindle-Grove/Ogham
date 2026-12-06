// This device's own writes, for the screens that reload on a new log line (performance review 2026-12-06, fix A2).
// A command's log lines come back over the live connection a moment after the command itself has answered. Screens
// used to reload for each burst of those lines, two times and more for one tap. Now a logged command tells the
// screens the moment it has answered (`onOwnWrite`; they reload once for it), and the lines that carry its request
// id are known as its own (`isOwnRequest`), so they need no reload of their own. A line with any other id, or
// none (another device, another tab, the database's own work), reloads as before.

// Request ids of commands this page has run, newest last. A session runs far fewer than this between reloads.
const KEPT = 500;
const own = new Set<string>();
const listeners = new Set<() => void>();

/** A logged command starts under this request id. */
export function noteOwnRequest(requestId: string): void {
  own.delete(requestId);
  own.add(requestId);
  if (own.size > KEPT) own.delete(own.values().next().value!);
}

/**
 * The command failed, or its answer never came: its lines, if the database did write them, reload the screens like
 * anyone's. (A lost answer: the screens reloaded before the write was in, so its lines must not be passed over.)
 */
export function forgetOwnRequest(requestId: string): void {
  own.delete(requestId);
}

/** Was this request id one of this page's own commands? */
export function isOwnRequest(requestId: unknown): boolean {
  return typeof requestId === 'string' && own.has(requestId);
}

/** A logged command has answered (done or failed): what it changed is in the database now. */
export function ownWriteDone(): void {
  for (const listener of [...listeners]) listener();
}

/** Calls `listener` each time one of this page's logged commands has answered. Returns a function that stops it. */
export function onOwnWrite(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
