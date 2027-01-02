// The database connection's `fetch`: a request that the database stopped as a deadlock's loser is sent again (#1512).
//
// Two saves at one moment can each hold a row that the other waits for. After about a second the database stops one
// of them ("deadlock detected", 40P01). A request under /rest/v1/ is one transaction, so the stopped one changed
// nothing, and the same request can be sent again: a write too, and one step of a command that makes several. It goes
// out as it was, with its request id and part (eventTags.ts). Only that answer is tried again: a request with no
// answer, or any other refusal, may have changed the database or would be refused again, and goes back as it is.
//
// This hides a deadlock from the person, not its cause: the database still counts it (pg_stat_database), and requests
// that lock their rows in one order never meet it (#2183).

type Fetch = typeof globalThis.fetch;

export interface DeadlockFetchOptions {
  /** Waits before a next try; the tests wait no time. */
  wait?: (ms: number) => Promise<void>;
  /** The clock (ms); the tests set it. */
  now?: () => number;
}

/** Postgres's code for a deadlock's loser. */
const DEADLOCK = '40P01';
/** How many times a request is sent at most. */
const TRIES = 4;
/**
 * A request that its caller may cancel is sent again only this soon after its first send (ms). A tap is "not saved" at
 * TAP_LIMIT (commandQueue.ts, pst-9; choiceSaves.ts), and a cancel does not stop a request that the database has: it
 * ends by itself within the 8 seconds of a signed-in person's request. Sent later than this, it could land after that.
 * (A move of the clock and an Undo have 30 seconds, for a step of many days; the ones shown at once take far less.)
 */
export const RESEND_WITHIN = 2_000;
/** The wait before the next try (ms), longer each time, and up to as much again, so two losers don't meet again. */
const WAIT = 100;

const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** Whether this answer says that the database stopped the request as a deadlock's loser. The answer stays unread. */
async function stoppedByDeadlock(response: Response): Promise<boolean> {
  if (response.ok) return false;
  const error = (await response.clone().json().catch(() => null)) as { code?: unknown } | null;
  return error?.code === DEADLOCK;
}

/** Wraps a `fetch` so a database request stopped as a deadlock's loser is sent again, a few times at most. */
export function deadlockFetch(base: Fetch, options: DeadlockFetchOptions = {}): Fetch {
  const wait = options.wait ?? sleep;
  const now = options.now ?? Date.now;
  return (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    // A Request object's body can be sent once only; supabase-js sends an address and options.
    if ((typeof input !== 'string' && !(input instanceof URL)) || !String(input).includes('/rest/v1/')) return base(input, init);
    const signal = init?.signal;
    const first = now();
    for (let attempt = 1; ; attempt += 1) {
      const response = await base(input, init);
      if (attempt >= TRIES || !(await stoppedByDeadlock(response))) return response;
      await wait(WAIT * attempt + Math.floor(Math.random() * WAIT * attempt));
      if (signal && (signal.aborted || now() - first > RESEND_WITHIN)) return response;
      // This answer is dropped: let go of its body.
      void response.body?.cancel().catch(() => undefined);
    }
  }) as Fetch;
}
