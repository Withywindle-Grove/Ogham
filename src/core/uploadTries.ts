// A picture sent to Storage is tried again when it was lost on the way (ticket #2015): on 23 Dec 2026 a few pictures of
// an import were lost, different ones each time. The one loss measured (TEST, WebKit on Windows): the browser sent on a
// connection it already had open, had to send the picture again, and could not wind its body back to do so. Each try
// here is a whole new request with a new body. Only for a send that is safe to repeat: `upsert`, the same file at the
// same place; and the save of a pack, whose request the database knows again (#2206). A refusal (not yours, wrong type,
// too large) is never sent again: it would be refused again. The waits grow, since a busy server or a rate limit needs a
// pause, and a try at once only adds to the load.
//
// The storage client can't cancel an upload, so one past its limit is left to itself while the next is sent. Should
// both land, they hold the same picture at the same place.

import { sizeRefused, storageRefused, typeRefused } from './files.ts';

/** What Storage answered when a send failed. With no status, no answer came (`StorageUnknownError`). */
export interface SendError {
  message?: string;
  status?: number;
  statusCode?: string | number;
}

export interface UploadTriesOptions {
  /** The pauses before the second, third and fourth try (ms). */
  waits?: readonly number[];
  /** The clock; the tests give their own. */
  wait?: (ms: number) => Promise<void>;
  /** Is the device online? Offline, a failed send is not tried again. */
  online?: () => boolean;
}

const WAITS = [1000, 3000, 9000];
/** A send that ran out of time is tried once more only: each such try costs its whole limit. */
const SLOW_TRIES = 2;

const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
const isOnline = () => typeof navigator === 'undefined' || navigator.onLine !== false;

/** How long one send may take: half a minute, and a second more for each 50 KB, so a slow line that works isn't cut. */
export const uploadLimit = (bytes: number): number => 30_000 + Math.ceil(bytes / 50_000) * 1000;

/**
 * Whether the same send could work a moment later: no answer came, or the server was busy, slow or limiting. Storage
 * often answers 400 and gives the real status in `statusCode`, so that is read first when it is a number. A 409 or a
 * 423 is a clash with another send at the same place, such as one of ours that ran out of time and still landed.
 */
export function worthAnotherTry(error: SendError): boolean {
  if (storageRefused(error) || typeRefused(error) || sizeRefused(error)) return false;
  const told = Number(error.statusCode);
  const status = error.statusCode !== undefined && Number.isFinite(told) ? told : error.status;
  if (status === undefined) return true;
  return status >= 500 || [408, 409, 423, 429].includes(status);
}

/**
 * Sends until it is in, is refused, or has had its tries. Gives back the last error, or null when it is in. `bytes` sets
 * each send's time limit; null, none: a send that is only slow is waited for, and never has a second one beside it.
 */
export async function sendWithTries<E extends SendError>(send: () => Promise<{ error: E | null }>, bytes: number | null, options: UploadTriesOptions = {}): Promise<E | SendError | null> {
  const { waits = WAITS, wait = sleep, online = isOnline } = options;
  let slow = 0;
  for (let attempt = 0; ; attempt += 1) {
    const error = await inTime(send, bytes === null ? null : uploadLimit(bytes));
    if (error === null) return null;
    if (error === TOO_SLOW) slow += 1;
    const pause = waits[attempt];
    if (pause === undefined || slow >= SLOW_TRIES || !worthAnotherTry(error) || !online()) return error;
    await wait(pause);
  }
}

const TOO_SLOW: SendError = { message: 'The upload took too long.' };

/** One send's error, or `TOO_SLOW` once its limit, if it has one, has passed; a send that throws gave no answer. */
async function inTime<E extends SendError>(send: () => Promise<{ error: E | null }>, limit: number | null): Promise<E | SendError | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<SendError>((done) => {
    if (limit !== null) timer = setTimeout(() => done(TOO_SLOW), limit);
  });
  try {
    return await Promise.race([send().then((sent) => sent.error), late]);
  } catch (error) {
    return { message: error instanceof Error ? error.message : String(error) };
  } finally {
    clearTimeout(timer);
  }
}
