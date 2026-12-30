// This device's own writes, for the screens that reload on a new log line (performance review 2026-12-06, fix A2).
// A command's log lines come back over the live connection a moment after the command itself has answered. Screens
// used to reload for each burst of those lines, two times and more for one tap. Now a logged command tells the
// screens the moment it has answered (`onOwnWrite`; they reload once for it), and the lines that carry its request
// id are known as its own (`isOwnRequest`), so they need no reload of their own. A line with any other id, or
// none (another device, another tab, the database's own work), reloads as before.

// Request ids of commands this page has run, newest last. A session runs far fewer than this between reloads.
const KEPT = 500;
const own = new Set<string>();
const listeners = new Set<(requestId?: string, table?: string) => void>();

/** How long after a logged command starts, or answers, a change of the campaign may still be its own (ms). */
export const OWN_WRITE_LATELY = 5000;
let newest = -Infinity;
/** Whether this device wrote just now: the person waits for what their own tap changed (#2318; storeFirst.ts). */
export const wroteLately = (): boolean => Math.abs(Date.now() - newest) < OWN_WRITE_LATELY;

/** A logged command starts under this request id. */
export function noteOwnRequest(requestId: string): void {
  newest = Date.now();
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

/**
 * A logged command has answered (done or failed): what it changed is in the database now. `table`: the table of the row
 * it wrote, from a command that says it (`Command.wrote`).
 */
export function ownWriteDone(requestId?: string, table?: string): void {
  newest = Date.now();
  for (const listener of [...listeners]) listener(requestId, table);
}

/**
 * Calls `listener` each time one of this page's logged commands has answered, with its request id and the table it
 * says it wrote. Returns a function that stops it.
 */
export function onOwnWrite(listener: (requestId?: string, table?: string) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Runs a command under a new request id and calls `answered` the moment that command's answer reloads the screens: in
 * the same draw as the campaign's own reload, so the reads behind run once (#1194). A draw can come between the answer
 * and the caller's next line (a tap shown at once wakes its slice's listeners), so a count raised after the await
 * would run them all a second time. Says whether it happened: a command refused before it was sent, one that logs
 * nothing, or a tap the queue gave up on at its limit (its late answer reloads only the screens) never answers here,
 * and its caller reloads as before.
 */
export async function runAnswered<T>(run: (requestId: string) => Promise<T>, answered: () => void): Promise<{ value: T; answered: boolean }> {
  const requestId = crypto.randomUUID();
  let seen = false;
  const stop = onOwnWrite((id) => {
    if (id !== requestId) return;
    seen = true;
    answered();
  });
  try {
    return { value: await run(requestId), answered: seen };
  } finally {
    stop();
  }
}
