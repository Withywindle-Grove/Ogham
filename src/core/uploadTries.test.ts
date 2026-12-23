// Trying a lost upload again (uploadTries.ts, ticket #2015). In plain words:
//   * a send lost for the connection or the server is tried again after a pause, and the pauses grow;
//   * a refusal is sent once only;
//   * a send with no answer at all is given up at a time limit that grows with the file, and tried once more;
//   * offline, nothing is sent again.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sendWithTries, uploadLimit, worthAnotherTry, type SendError } from './uploadTries.ts';

/** A send that gives these answers in turn (null: it went in), and the pauses taken between them. */
function sender(...answers: (SendError | null)[]) {
  const pauses: number[] = [];
  let sends = 0;
  const send = () => Promise.resolve({ error: answers[Math.min(sends++, answers.length - 1)]! });
  const wait = (ms: number) => {
    pauses.push(ms);
    return Promise.resolve();
  };
  return { send, pauses, options: { wait, online: () => true }, sends: () => sends };
}

const LOST: SendError = { message: 'Failed to fetch' };
const BUSY: SendError = { message: 'SlowDown', status: 503, statusCode: '503' };

describe('a lost upload is tried again', () => {
  // Purpose: one lost send, then one that works: the picture is in, after one pause.
  it('works on the second try', async () => {
    const s = sender(LOST, null);
    expect(await sendWithTries(s.send, 1000, s.options)).toBeNull();
    expect(s.sends()).toBe(2);
    expect(s.pauses).toEqual([1000]);
  });

  // Purpose: a server that stays busy is asked four times, with pauses that grow, and then its own error comes back.
  it('gives up after four tries, each pause longer', async () => {
    const s = sender(BUSY);
    expect(await sendWithTries(s.send, 1000, s.options)).toBe(BUSY);
    expect(s.sends()).toBe(4);
    expect(s.pauses).toEqual([1000, 3000, 9000]);
  });

  // Purpose: a send that throws in place of answering counts as lost, and is tried again.
  it('tries again after a send that throws', async () => {
    let sends = 0;
    const send = () => (sends++ === 0 ? Promise.reject(new Error('gone')) : Promise.resolve({ error: null }));
    expect(await sendWithTries(send, 1000, { wait: () => Promise.resolve(), online: () => true })).toBeNull();
    expect(sends).toBe(2);
  });

  // Purpose: a refusal would be refused again, so it is sent once and never waits.
  it('sends a refusal once', async () => {
    const refused = { message: 'new row violates row-level security policy', status: 400, statusCode: '403' };
    const s = sender(refused, null);
    expect(await sendWithTries(s.send, 1000, s.options)).toBe(refused);
    expect(s.sends()).toBe(1);
    expect(s.pauses).toEqual([]);
  });

  // Purpose: with the device offline another try can't work, so none is made.
  it('stops when the device is offline', async () => {
    const s = sender(LOST, null);
    expect(await sendWithTries(s.send, 1000, { ...s.options, online: () => false })).toBe(LOST);
    expect(s.sends()).toBe(1);
  });
});

describe('which failures are worth another try', () => {
  // Purpose: no answer, a busy server, a timeout and a rate limit are tried again; every refusal is not, also when
  // Storage wraps it in a 400 and gives the real status beside it.
  it.each<[string, SendError, boolean]>([
    ['no answer', LOST, true],
    ['a rate limit', { status: 429 }, true],
    ['a rate limit inside a 400', { status: 400, statusCode: '429' }, true],
    ['a lock', { status: 423, statusCode: 'ResourceLocked' }, true],
    ['a clash inside a 400', { status: 400, statusCode: '409' }, true],
    ["the database's timeout", { status: 544, statusCode: '544' }, true],
    ['a throttled server, named by a word', { status: 503, statusCode: 'SlowDown' }, true],
    ['not the owner', { status: 403 }, false],
    ['not the owner, inside a 400', { status: 400, statusCode: '403' }, false],
    ['a wrong type', { status: 415, statusCode: '415' }, false],
    ['too large', { status: 413, statusCode: 'EntityTooLarge' }, false],
    ['too large, told in words only', { message: 'The object exceeded the maximum allowed size' }, false],
    ['not the owner, told in words only', { message: 'new row violates row-level security policy' }, false],
    ['a signed-out person', { status: 401, statusCode: 'InvalidJWT' }, false],
  ])('%s', (_name, error, again) => {
    expect(worthAnotherTry(error)).toBe(again);
  });
});

describe('the time limit', () => {
  afterEach(() => vi.useRealTimers());

  // Purpose: a slow line that still works isn't cut: a 3 MB map gets a minute and a half, a small picture half a minute.
  it('grows with the file', () => {
    expect(uploadLimit(0)).toBe(30_000);
    expect(uploadLimit(3_000_000)).toBe(90_000);
  });

  // Purpose: an upload that never answers is given up at its limit and tried once more, not four times.
  it('gives up a send that never answers, after two tries', async () => {
    vi.useFakeTimers();
    let sends = 0;
    const send = () => {
      sends += 1;
      return new Promise<{ error: null }>(() => undefined);
    };
    const done = sendWithTries(send, 0, { online: () => true });
    await vi.advanceTimersByTimeAsync(29_999);
    expect(sends).toBe(1);
    await vi.advanceTimersByTimeAsync(1 + 1000);
    expect(sends).toBe(2);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(await done).toEqual({ message: 'The upload took too long.' });
    expect(sends).toBe(2);
  });

  // Purpose: a send that hangs once and then works is in.
  it('is in when the second try works', async () => {
    vi.useFakeTimers();
    let sends = 0;
    const send = () => (sends++ === 0 ? new Promise<{ error: null }>(() => undefined) : Promise.resolve({ error: null }));
    const done = sendWithTries(send, 0, { online: () => true });
    await vi.advanceTimersByTimeAsync(31_000);
    expect(await done).toBeNull();
  });
});
