import { describe, expect, it } from 'vitest';
import { TAP_LIMIT } from './commandQueue.ts';
import { deadlockFetch, RESEND_WITHIN } from './deadlockFetch.ts';

const REST = 'https://example.test/rest/v1/';
const json = (body: unknown, status: number) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const deadlock = () => json({ code: '40P01', message: 'deadlock detected' }, 500);
const saved = () => json([{ id: 'line-1' }], 201);

/** A stand-in that gives these answers in turn (the last one from then on), and keeps what it was sent. */
function scripted(answers: (() => Response | Promise<Response>)[]) {
  const sent: { url: string; init?: RequestInit }[] = [];
  const base = (async (input: RequestInfo | URL, init?: RequestInit) => {
    sent.push({ url: String(input), init });
    return answers[Math.min(sent.length, answers.length) - 1]!();
  }) as typeof globalThis.fetch;
  return { base, sent };
}
const noWait = { wait: async () => undefined };
const write = { method: 'POST', body: '{"qty":1}', headers: { 'x-grimoire-command': 'tag' } };

describe('deadlockFetch: a request the database stopped as a deadlock’s loser is sent again', () => {
  // Purpose: a save that lost to another save goes through on the next try, sent exactly as before (its request id too).
  it('sends a stopped write again, the same, and gives back the answer that came', async () => {
    const { base, sent } = scripted([deadlock, saved]);
    const answer = await deadlockFetch(base, noWait)(`${REST}rpc/split_inventory_line`, write);
    expect(await answer.json()).toEqual([{ id: 'line-1' }]);
    expect(sent).toEqual([
      { url: `${REST}rpc/split_inventory_line`, init: write },
      { url: `${REST}rpc/split_inventory_line`, init: write },
    ]);
  });

  // Purpose: a request that always loses ends, after four tries, with the database's own answer, still readable.
  it('stops after four tries and gives back the refusal', async () => {
    const { base, sent } = scripted([deadlock]);
    const answer = await deadlockFetch(base, noWait)(`${REST}actors`, write);
    expect(sent).toHaveLength(4);
    expect(await answer.json()).toEqual({ code: '40P01', message: 'deadlock detected' });
  });

  // Purpose: any other refusal is the database's answer, given back at the first try and still readable: one with
  // words of its own, one of the same status, and one that is no JSON.
  it.each([
    ['a refusal of rights', () => json({ code: '42501', message: 'no' }, 403), '{"code":"42501","message":"no"}'],
    ['another fault with the same status', () => json({ code: 'XX000', message: 'deadlock detected' }, 500), '{"code":"XX000","message":"deadlock detected"}'],
    ['a server’s page', () => new Response('<h1>Bad gateway</h1>', { status: 502 }), '<h1>Bad gateway</h1>'],
  ])('sends nothing again after %s', async (_what, refusal, words) => {
    const { base, sent } = scripted([refusal, saved]);
    const answer = await deadlockFetch(base, noWait)(`${REST}actors`, write);
    expect(sent).toHaveLength(1);
    expect(await answer.text()).toBe(words);
  });

  // Purpose: a write with no answer may have changed the database, so it is never sent again here.
  it('sends nothing again when no answer came', async () => {
    const { base, sent } = scripted([() => Promise.reject(new TypeError('Failed to fetch')), saved]);
    await expect(deadlockFetch(base, noWait)(`${REST}actors`, write)).rejects.toThrow('Failed to fetch');
    expect(sent).toHaveLength(1);
  });

  // Purpose: a tap cancelled at its limit while it waits for its next try is not sent again.
  it('sends nothing again once the request is cancelled', async () => {
    const { base, sent } = scripted([deadlock, saved]);
    const tap = new AbortController();
    const answer = await deadlockFetch(base, { wait: async () => tap.abort() })(`${REST}actors`, { ...write, signal: tap.signal });
    expect(sent).toHaveLength(1);
    expect(answer.status).toBe(500);
  });

  // Purpose: a tap cancelled while its second try is on its way ends there, as any cancelled request does.
  it('sends nothing more when the request is cancelled during a next try', async () => {
    const { base, sent } = scripted([deadlock, () => Promise.reject(new DOMException('Stopped.', 'AbortError')), saved]);
    const { signal } = new AbortController();
    await expect(deadlockFetch(base, noWait)(`${REST}actors`, { ...write, signal })).rejects.toThrow('Stopped.');
    expect(sent).toHaveLength(2);
  });

  // Purpose: a tap that says "not saved" at its limit never lands after that: its last try leaves early enough to have
  // the database's whole 8 seconds before the limit. A save with no limit keeps its four tries.
  it('sends a request that can be cancelled again only while its try still ends before the limit of a tap', async () => {
    expect(RESEND_WITHIN + 8_000).toBeLessThanOrEqual(TAP_LIMIT);
    const lost = async (signal?: AbortSignal) => {
      const { base, sent } = scripted([deadlock]);
      let clock = 0;
      // Each loss and the wait after it take 1.2 seconds.
      const options = { now: () => clock, wait: async () => void (clock += 1_200) };
      expect((await deadlockFetch(base, options)(`${REST}actors`, { ...write, signal })).status).toBe(500);
      return sent.length;
    };
    expect(await lost(new AbortController().signal)).toBe(2);
    expect(await lost()).toBe(4);
  });

  // Purpose: only the database's own requests are looked at; sign-in and files go through untouched.
  it('leaves requests to other services alone', async () => {
    const { base, sent } = scripted([deadlock, saved]);
    expect((await deadlockFetch(base, noWait)('https://example.test/auth/v1/token', write)).status).toBe(500);
    expect(sent).toHaveLength(1);
  });
});
