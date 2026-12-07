// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { READS_AT_ONCE, readsChanged, sharedReadFetch } from './readFetch.ts';

const REST = 'https://example.test/rest/v1/';

/** A stand-in for the browser's fetch: each call waits until the test answers it. */
function slowFetch() {
  const calls: { url: string; init?: RequestInit; answer: (response: Response) => void; fail: (error: unknown) => void }[] = [];
  const fetch = ((input: RequestInfo | URL, init?: RequestInit) =>
    new Promise<Response>((answer, fail) => {
      calls.push({ url: String(input), init, answer, fail });
    })) as typeof globalThis.fetch;
  return { fetch, calls };
}

/** A stand-in that answers each call at once from a list (a Response, or an error to throw). */
function scripted(answers: (Response | Error)[]) {
  let at = 0;
  const urls: string[] = [];
  const fetch = (async (input: RequestInfo | URL) => {
    urls.push(String(input));
    const next = answers[Math.min(at, answers.length - 1)]!;
    at += 1;
    if (!(next instanceof Response)) throw next;
    return next.clone();
  }) as typeof globalThis.fetch;
  return { fetch, urls };
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const noWait = { wait: async () => undefined, online: () => true };

describe('sharedReadFetch: equal reads in flight share one request', () => {
  // Two screen parts that ask for the same rows at the same moment cost the server one request, and each gets the answer.
  it('sends one request for two equal reads in flight, and gives each its own readable answer', async () => {
    const base = slowFetch();
    const fetch = sharedReadFetch(base.fetch, noWait);
    const first = fetch(`${REST}campaigns?select=name&id=eq.1`, { headers: { authorization: 'Bearer a' } });
    const second = fetch(`${REST}campaigns?select=name&id=eq.1`, { headers: { authorization: 'Bearer a' } });
    expect(base.calls).toHaveLength(1);
    base.calls[0]!.answer(json([{ name: 'Fen' }]));
    expect(await (await first).json()).toEqual([{ name: 'Fen' }]);
    expect(await (await second).json()).toEqual([{ name: 'Fen' }]);
  });

  // A read for other columns, another row or as another person is a different read and is never answered from this one.
  it('does not share reads that differ in address or in a header', async () => {
    const base = slowFetch();
    const fetch = sharedReadFetch(base.fetch, noWait);
    void fetch(`${REST}campaigns?select=name`, { headers: { authorization: 'Bearer a' } });
    void fetch(`${REST}campaigns?select=settings`, { headers: { authorization: 'Bearer a' } });
    void fetch(`${REST}campaigns?select=name`, { headers: { authorization: 'Bearer b' } });
    expect(base.calls).toHaveLength(3);
  });

  // Once a read has been answered, the next equal read asks the server again: nothing is kept after the answer.
  it('asks again after the first read was answered', async () => {
    const base = slowFetch();
    const fetch = sharedReadFetch(base.fetch, noWait);
    const first = fetch(`${REST}actors?select=id`);
    base.calls[0]!.answer(json([]));
    await first;
    void fetch(`${REST}actors?select=id`);
    expect(base.calls).toHaveLength(2);
  });

  // A read started after this device wrote something must see the write, so it never joins a read sent before it.
  it('does not let a read join one that was sent before a write', async () => {
    const base = slowFetch();
    const fetch = sharedReadFetch(base.fetch, noWait);
    void fetch(`${REST}actors?select=hp_current`);
    void fetch(`${REST}actors?id=eq.1`, { method: 'PATCH', body: '{}' });
    void fetch(`${REST}actors?select=hp_current`);
    expect(base.calls.map((c) => c.init?.method ?? 'GET')).toEqual(['GET', 'PATCH', 'GET']);
  });

  // A read sent after a write was answered must see the write: it never joins a read sent while the write ran, which
  // the database may have answered from the rows before it (found in review of #680).
  it('does not let a read sent after a write was answered join one sent while the write ran', async () => {
    const base = slowFetch();
    const fetch = sharedReadFetch(base.fetch, noWait);
    const write = fetch(`${REST}rpc/turn_next`, { method: 'POST', body: '{}' });
    void fetch(`${REST}campaign_clocks?select=turn`);
    base.calls[0]!.answer(json({}));
    await write;
    void fetch(`${REST}campaign_clocks?select=turn`);
    expect(base.calls).toHaveLength(3);
  });

  // A write that fails may still have reached the database: reads after it are fresh too.
  it('does not let a read sent after a write failed join one sent while the write ran', async () => {
    const base = slowFetch();
    const fetch = sharedReadFetch(base.fetch, noWait);
    const write = fetch(`${REST}actors?id=eq.1`, { method: 'PATCH', body: '{}' });
    void fetch(`${REST}actors?select=hp_current`);
    base.calls[0]!.fail(new TypeError('Failed to fetch'));
    await expect(write).rejects.toThrow('Failed to fetch');
    void fetch(`${REST}actors?select=hp_current`);
    expect(base.calls).toHaveLength(3);
  });

  // Coming back to the app (the screen unlocked, the connection back): what changed meanwhile brought no live update,
  // so the reload must be a fresh request and never joins one that hangs from before (found in review of #680).
  it.each([
    ['visibilitychange', () => document.dispatchEvent(new Event('visibilitychange'))],
    ['focus', () => window.dispatchEvent(new Event('focus'))],
    ['online', () => window.dispatchEvent(new Event('online'))],
  ])('does not let a read sent after the app came back (%s) join one sent before', (_name, comeBack) => {
    const base = slowFetch();
    const fetch = sharedReadFetch(base.fetch, noWait);
    void fetch(`${REST}places?select=id`);
    comeBack();
    void fetch(`${REST}places?select=id`);
    expect(base.calls).toHaveLength(2);
  });

  // A request that has hung for seconds (a dropped connection) is not waited for a second time.
  it('does not let a read join a request older than five seconds', () => {
    const base = slowFetch();
    let clock = 1000;
    const fetch = sharedReadFetch(base.fetch, { ...noWait, now: () => clock });
    void fetch(`${REST}places?select=id`);
    clock += 4000;
    void fetch(`${REST}places?select=id`);
    expect(base.calls).toHaveLength(1);
    clock += 2000;
    void fetch(`${REST}places?select=id`);
    expect(base.calls).toHaveLength(2);
  });

  // A count of rows (HEAD) is passed on as it is: not shared, and it is no write.
  it('passes a HEAD request on, and reads still share across it', () => {
    const base = slowFetch();
    const fetch = sharedReadFetch(base.fetch, noWait);
    void fetch(`${REST}actors?select=id`);
    void fetch(`${REST}actors?select=id`, { method: 'HEAD' });
    void fetch(`${REST}actors?select=id`, { method: 'HEAD' });
    void fetch(`${REST}actors?select=id`);
    expect(base.calls).toHaveLength(3);
  });

  // A read started after a live update arrived (someone else's change) must see it, so it never joins an older read.
  it('does not let a read join one that was sent before a live update arrived', async () => {
    const base = slowFetch();
    const fetch = sharedReadFetch(base.fetch, noWait);
    void fetch(`${REST}places?select=id`);
    readsChanged();
    void fetch(`${REST}places?select=id`);
    expect(base.calls).toHaveLength(2);
  });

  // Writes, database functions, sign-in and files go through untouched: only plain reads of rows are shared.
  it('passes on everything that is not a plain read of rows, one request each', async () => {
    const base = slowFetch();
    const fetch = sharedReadFetch(base.fetch, noWait);
    void fetch(`${REST}rpc/purse_add`, { method: 'POST', body: '{}' });
    void fetch(`${REST}rpc/purse_add`, { method: 'POST', body: '{}' });
    void fetch('https://example.test/auth/v1/user');
    void fetch('https://example.test/auth/v1/user');
    void fetch('https://example.test/storage/v1/object/a.png');
    void fetch('https://example.test/storage/v1/object/a.png');
    expect(base.calls).toHaveLength(6);
  });

  // A read its caller may stop (an abort signal) stays its own request, so stopping it stops nobody else's.
  it('does not share a read that carries an abort signal', async () => {
    const base = slowFetch();
    const fetch = sharedReadFetch(base.fetch, noWait);
    void fetch(`${REST}actors?select=id`, { signal: new AbortController().signal });
    void fetch(`${REST}actors?select=id`, { signal: new AbortController().signal });
    expect(base.calls).toHaveLength(2);
  });

  // When the shared request fails, every reader is told, and the next read starts afresh.
  it('fails every reader of a shared read that could not be sent, then starts afresh', async () => {
    const base = slowFetch();
    const fetch = sharedReadFetch(base.fetch, { ...noWait, tries: 1 });
    const first = fetch(`${REST}actors?select=id`);
    const second = fetch(`${REST}actors?select=id`);
    base.calls[0]!.fail(new TypeError('Failed to fetch'));
    await expect(first).rejects.toThrow('Failed to fetch');
    await expect(second).rejects.toThrow('Failed to fetch');
    void fetch(`${REST}actors?select=id`);
    expect(base.calls).toHaveLength(2);
  });
});

describe('sharedReadFetch: a read that fails for the server or the network is tried again', () => {
  // A busy server (503) or a dropped connection on a read is tried again, so one bad moment doesn't stop a screen.
  it('tries a read again after a 503, then after a network error, and gives the good answer', async () => {
    const base = scripted([json({ message: 'busy' }, 503), new TypeError('Failed to fetch'), json([{ id: 1 }])]);
    const waits: number[] = [];
    const fetch = sharedReadFetch(base.fetch, { wait: async (ms) => void waits.push(ms), online: () => true });
    const answer = await fetch(`${REST}character_play?select=pins`);
    expect(answer.status).toBe(200);
    expect(await answer.json()).toEqual([{ id: 1 }]);
    expect(base.urls).toHaveLength(3);
    expect(waits).toHaveLength(2);
    expect(waits[1]).toBeGreaterThan(waits[0]!);
  });

  // Three tries in all: after that the caller gets the failure, so a real outage still shows its message.
  it('gives the last failure after three tries', async () => {
    const base = scripted([json({}, 504)]);
    const fetch = sharedReadFetch(base.fetch, noWait);
    expect((await fetch(`${REST}actors?select=id`)).status).toBe(504);
    expect(base.urls).toHaveLength(3);
  });

  // Too many requests (429) is the server asking for a pause: the read waits and tries again.
  it('tries again after a 429', async () => {
    const base = scripted([json({}, 429), json([])]);
    const fetch = sharedReadFetch(base.fetch, noWait);
    expect((await fetch(`${REST}actors?select=id`)).status).toBe(200);
  });

  // An answer that says the request itself is wrong or refused (400, 401, 403, 404, 406) or that the database gave up
  // on it (500) is final: asking again would give the same answer and add load.
  it.each([400, 401, 403, 404, 406, 500])('does not try again after a %i', async (status) => {
    const base = scripted([json({}, status), json([])]);
    const fetch = sharedReadFetch(base.fetch, noWait);
    expect((await fetch(`${REST}actors?select=id`)).status).toBe(status);
    expect(base.urls).toHaveLength(1);
  });

  // A write is never sent twice by this layer: a command that is tried again keeps its own request id (commands.ts).
  it('never tries a write or a database function again', async () => {
    const base = scripted([json({}, 503)]);
    const fetch = sharedReadFetch(base.fetch, noWait);
    expect((await fetch(`${REST}actors?id=eq.1`, { method: 'PATCH', body: '{}' })).status).toBe(503);
    expect((await fetch(`${REST}rpc/purse_spend`, { method: 'POST', body: '{}' })).status).toBe(503);
    expect(base.urls).toHaveLength(2);
  });

  // A device that is offline is told at once: waiting and trying again would only delay the offline message.
  it('does not try again while the device is offline', async () => {
    const base = scripted([new TypeError('Failed to fetch'), json([])]);
    const fetch = sharedReadFetch(base.fetch, { wait: async () => undefined, online: () => false });
    await expect(fetch(`${REST}actors?select=id`)).rejects.toThrow('Failed to fetch');
    expect(base.urls).toHaveLength(1);
  });

  // A read its caller stopped is not tried again.
  it('does not try again a read that was stopped by its caller', async () => {
    const stop = new AbortController();
    const base = scripted([new DOMException('Aborted', 'AbortError'), json([])]);
    const fetch = sharedReadFetch(base.fetch, noWait);
    stop.abort();
    await expect(fetch(`${REST}actors?select=id`, { signal: stop.signal })).rejects.toThrow('Aborted');
    expect(base.urls).toHaveLength(1);
  });
});

describe('sharedReadFetch: a device sends at most a set number of reads at once (ticket #724, pa-7)', () => {
  const read = (i: number) => `${REST}actors?select=id&id=eq.${i}`;
  const settle = () => new Promise<void>((done) => setTimeout(done, 0));

  // The cap's number is one named constant, so the P0 baseline's choice is made in one place.
  it('caps reads at READS_AT_ONCE by default', async () => {
    const base = slowFetch();
    const fetch = sharedReadFetch(base.fetch, noWait);
    for (let i = 0; i < READS_AT_ONCE + 3; i += 1) void fetch(read(i));
    await settle();
    expect(base.calls).toHaveLength(READS_AT_ONCE);
  });

  // Reads past the cap wait their turn, are sent in the order they were asked, and every one of them is answered.
  it('holds reads past the cap, sends them in order as slots free, and answers them all', async () => {
    const base = slowFetch();
    const fetch = sharedReadFetch(base.fetch, { ...noWait, atOnce: 2 });
    const answers = [0, 1, 2, 3, 4].map((i) => fetch(read(i)));
    await settle();
    expect(base.calls.map((c) => c.url)).toEqual([read(0), read(1)]);
    for (let answered = 0; answered < 5; answered += 1) {
      base.calls[answered]!.answer(json([{ id: answered }]));
      await settle();
    }
    expect(base.calls.map((c) => c.url)).toEqual([0, 1, 2, 3, 4].map(read));
    const bodies = await Promise.all(answers.map(async (a) => (await a).json()));
    expect(bodies).toEqual([0, 1, 2, 3, 4].map((id) => [{ id }]));
  });

  // A read that fails, or could not be sent, frees its place, so the reads behind it are not stuck.
  it('frees the place of a read that failed', async () => {
    const base = slowFetch();
    const fetch = sharedReadFetch(base.fetch, { ...noWait, atOnce: 1, tries: 1 });
    const first = fetch(read(0));
    const second = fetch(read(1));
    await settle();
    base.calls[0]!.fail(new TypeError('Failed to fetch'));
    await expect(first).rejects.toThrow('Failed to fetch');
    await settle();
    expect(base.calls).toHaveLength(2);
    base.calls[1]!.answer(json([]));
    expect((await second).status).toBe(200);
  });

  // A read waiting for its turn that its caller stops leaves the queue: it is never sent and takes no place.
  it('drops a waiting read that its caller stopped, and sends the next one in its place', async () => {
    const base = slowFetch();
    const fetch = sharedReadFetch(base.fetch, { ...noWait, atOnce: 1 });
    const stop = new AbortController();
    void fetch(read(0));
    const stopped = fetch(read(1), { signal: stop.signal });
    const third = fetch(read(2));
    stop.abort();
    await expect(stopped).rejects.toThrow('stopped');
    base.calls[0]!.answer(json([]));
    await settle();
    expect(base.calls.map((c) => c.url)).toEqual([read(0), read(2)]);
    base.calls[1]!.answer(json([]));
    expect((await third).status).toBe(200);
  });

  // Equal reads in flight share one request, and so one place: the cap counts requests sent, not readers.
  it('counts a shared read once', async () => {
    const base = slowFetch();
    const fetch = sharedReadFetch(base.fetch, { ...noWait, atOnce: 2 });
    void fetch(read(0));
    void fetch(read(0));
    void fetch(read(1));
    await settle();
    expect(base.calls.map((c) => c.url)).toEqual([read(0), read(1)]);
  });

  // A tap's command, a write and a database function go out at once, never behind reads waiting their turn.
  it('never holds a write or a database function behind reads', async () => {
    const base = slowFetch();
    const fetch = sharedReadFetch(base.fetch, { ...noWait, atOnce: 1 });
    void fetch(read(0));
    void fetch(read(1));
    void fetch(`${REST}rpc/run_command`, { method: 'POST', body: '{}' });
    void fetch(`${REST}actors`, { method: 'PATCH', body: '{}' });
    void fetch(`${REST}rpc/scene_pieces?campaign=eq.1`);
    await settle();
    expect(base.calls.map((c) => c.url)).toEqual([read(0), `${REST}rpc/run_command`, `${REST}actors`, `${REST}rpc/scene_pieces?campaign=eq.1`]);
  });

  // A read waiting while its next try waits frees its place, so a slow retry does not hold up other reads.
  it('frees the place while a failed read waits for its next try', async () => {
    let release: () => void = () => undefined;
    const base = slowFetch();
    const fetch = sharedReadFetch(base.fetch, { ...noWait, atOnce: 1, wait: () => new Promise<void>((done) => (release = done)) });
    const first = fetch(read(0));
    const second = fetch(read(1));
    await settle();
    base.calls[0]!.answer(json([], 503));
    await settle();
    expect(base.calls.map((c) => c.url)).toEqual([read(0), read(1)]);
    base.calls[1]!.answer(json([]));
    expect((await second).status).toBe(200);
    release();
    await settle();
    base.calls[2]!.answer(json([]));
    expect((await first).status).toBe(200);
  });
});
