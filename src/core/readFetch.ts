// The database connection's `fetch` (performance review 2026-12-06, fixes A3 step 1 and A10). Two things, for plain
// reads of rows only (a GET under /rest/v1/ that is not a database function):
//
// 1. Equal reads in flight share one request. Many screen parts ask for the same rows at the same moment (one "Next
//    turn" read the campaign's row 26 times); those that are equal to the letter (address and every header) and in
//    flight together are sent once, and each reader gets its own copy of the answer. Nothing is kept once the answer
//    is in, so no reader ever gets an answer older than its own question could have had: a read never joins one that
//    was sent before a write of this device was answered, before a live update arrived, or before the app came back
//    (visible, focused, online: changes made meanwhile bring no live update), and never one older than a few seconds.
// 2. A read that fails for the server or the network is tried again, three tries in all: a busy server (502, 503,
//    504), "too many requests" (429) or a request that could not be sent, so one bad moment doesn't stop a screen.
//    Never a write or a database function: a command tried again keeps its own request id (commands.ts), and that
//    is the caller's to do; a deadlock's loser alone is sent again, by deadlockFetch.ts, below this one. (Not the
//    failure of 5 December: that was a database function stopped at its time limit.)
// 3. At most READS_AT_ONCE row reads are sent at the same time (ticket #724, pa-7); the rest wait their turn and go
//    in the order they were asked. A screen still on today's path sends a burst of reads on open; the cap keeps seven
//    devices from sending them all at once. Writes and database functions (commands among them) never wait: fetch
//    cannot tell a command from a read function, and a tap is never held behind reads.
//
// Everything else (writes, database functions, sign-in, files) passes through untouched. What a person may read is
// unchanged: a read is shared only with a read that carries the same sign-in.

type Fetch = typeof globalThis.fetch;

export interface ReadFetchOptions {
  /** How many times a read is sent at most (3). */
  tries?: number;
  /** Waits before a next try; the tests wait no time. */
  wait?: (ms: number) => Promise<void>;
  /** Is the device online? Offline, a failed read is not tried again. */
  online?: () => boolean;
  /** The clock (ms); the tests set it. */
  now?: () => number;
  /** How many row reads are sent at the same time at most (READS_AT_ONCE). */
  atOnce?: number;
}

/**
 * How many row reads one device sends at the same time (ticket #724). Proposed from P0's baseline (seven devices,
 * 7 Dec: a player's Scene sends 189 requests on its first open, and the slowest single read took 1.6 s in that
 * burst): 6, the number a browser keeps open to one server over HTTP/1.1, so a device is never slower than a browser
 * of that kind, and seven devices send at most 42 reads at once. Francis may move it (the ticket's ⚑).
 */
export const READS_AT_ONCE = 6;

/** Statuses that say "not now": the read is worth another try. 500 is left out: the database gave its answer. */
const TRY_AGAIN = new Set([429, 502, 503, 504]);
/** The wait before the second and the third try (ms), with up to a third more added so a burst doesn't return as one. */
const WAITS = [300, 900];

// Raised when a write is sent and again when it is answered, by every live update and when the app comes back; a
// read joins only reads of the same count.
let changes = 0;
/** A read joins no request older than this (ms): a request that hangs on a dropped connection is not waited for twice. */
const JOIN_FOR = 5000;

/** A live update arrived (or something else changed the rows): reads sent from now on join no earlier read. */
export function readsChanged(): void {
  changes += 1;
}

// Coming back to the app (A12): the screens reload because changes made meanwhile never arrived as live updates, so
// those reloads must be fresh requests. Listened for here, at start, so it runs before any screen's own listener.
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', readsChanged);
  window.addEventListener('focus', readsChanged);
  window.addEventListener('online', readsChanged);
}

const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
const isOnline = () => typeof navigator === 'undefined' || navigator.onLine !== false;

/** A plain read of rows: a GET of a table under /rest/v1/, not a database function. */
function isRowRead(url: string, method: string): boolean {
  return method === 'GET' && url.includes('/rest/v1/') && !url.includes('/rest/v1/rpc/');
}

/** What makes two reads equal: the address and every header, in a fixed order. */
function readKey(url: string, init: RequestInit | undefined): string {
  const headers: string[] = [];
  new Headers(init?.headers).forEach((value, name) => headers.push(`${name}:${value}`));
  return `${changes}\n${url}\n${headers.sort().join('\n')}`;
}

/**
 * Wraps a `fetch` so equal row reads in flight share one request, a failed row read is tried again, and at most
 * READS_AT_ONCE row reads are sent at the same time.
 */
export function sharedReadFetch(base: Fetch, options: ReadFetchOptions = {}): Fetch {
  const tries = options.tries ?? 3;
  const wait = options.wait ?? sleep;
  const online = options.online ?? isOnline;
  const now = options.now ?? Date.now;
  const atOnce = options.atOnce ?? READS_AT_ONCE;
  const inFlight = new Map<string, { answer: Promise<Response>; since: number }>();

  // The cap: how many reads are being sent, and the reads waiting their turn, first asked first.
  let sending = 0;
  const waiting: (() => void)[] = [];
  /** Waits for a place to send a read. A caller that stops a waiting read takes it out of the line. */
  const waitForPlace = (signal: AbortSignal | null | undefined): Promise<void> =>
    new Promise<void>((go, stop) => {
      const turn = () => {
        signal?.removeEventListener('abort', leave);
        go();
      };
      const leave = () => {
        const at = waiting.indexOf(turn);
        if (at >= 0) waiting.splice(at, 1);
        stop(new DOMException('The read was stopped.', 'AbortError'));
      };
      if (signal?.aborted) return leave();
      signal?.addEventListener('abort', leave, { once: true });
      waiting.push(turn);
    });
  /**
   * Sends a read now if a place is free (in this same turn, so nothing changes for a device under the cap). A freed
   * place passes straight to the read first in line, so a read asked later never slips in ahead of it.
   */
  const sendCapped = (input: RequestInfo | URL, init: RequestInit | undefined): Promise<Response> => {
    const send = (): Promise<Response> => {
      let answer: Promise<Response>;
      try {
        answer = base(input, init);
      } catch (error) {
        answer = Promise.reject(error);
      }
      return answer.finally(() => {
        const next = waiting.shift();
        if (next) next();
        else sending -= 1;
      });
    };
    if (sending < atOnce) {
      sending += 1;
      return send();
    }
    return waitForPlace(init?.signal).then(send);
  };

  const withTries = async (input: RequestInfo | URL, init: RequestInit | undefined): Promise<Response> => {
    for (let attempt = 1; ; attempt += 1) {
      const last = attempt >= tries;
      try {
        const response = await sendCapped(input, init);
        if (last || !TRY_AGAIN.has(response.status)) return response;
        // This answer is dropped: let go of its body.
        void response.body?.cancel().catch(() => undefined);
      } catch (error) {
        if (last || init?.signal?.aborted || !online()) throw error;
      }
      const ms = WAITS[Math.min(attempt - 1, WAITS.length - 1)]!;
      await wait(ms + Math.floor(Math.random() * (ms / 3)));
      if (init?.signal?.aborted) throw new DOMException('The read was stopped.', 'AbortError');
    }
  };

  return (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const method = (init?.method ?? 'GET').toUpperCase();
    // A Request object carries its own method and body; supabase-js sends an address and options, so one is passed on.
    if (typeof input !== 'string' && !(input instanceof URL)) return base(input, init);
    const url = String(input);
    if (!isRowRead(url, method)) {
      if (method === 'GET' || method === 'HEAD') return base(input, init);
      // A write (or a database function, which may write). Reads sent after it must not join a read sent before it;
      // and reads sent after its answer must not join a read sent while it ran, which may hold the rows from before.
      changes += 1;
      try {
        return await base(input, init);
      } finally {
        changes += 1;
      }
    }
    // A read its caller may stop stays its own request.
    if (init?.signal) return withTries(input, init);
    const key = readKey(url, init);
    let shared = inFlight.get(key);
    if (!shared || now() - shared.since > JOIN_FOR) {
      const mine: { answer: Promise<Response>; since: number } = {
        since: now(),
        answer: withTries(input, init).finally(() => {
          if (inFlight.get(key) === mine) inFlight.delete(key);
        }),
      };
      // Each reader reads its own copy; the answer itself is never read. Once every reader has its copy (they take it
      // in this same turn; no one can join after the answer), its body is let go, so it isn't held twice.
      void mine.answer.then(
        (response) => setTimeout(() => void response.body?.cancel().catch(() => undefined), 0),
        () => undefined,
      );
      inFlight.set(key, mine);
      shared = mine;
    }
    return (await shared.answer).clone();
  }) as Fetch;
}
