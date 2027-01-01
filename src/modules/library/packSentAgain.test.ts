// The save of a pack that gets no answer is sent again (library.ts, sendSave; ticket #2206). That the database saves it
// once: supabase/tests/db-2206-update-sent-again.test.ts. Invented content only.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createDb } from '../../core/supabase.ts';
import { importPack } from './library.ts';
import type { ReadPack } from './packFile.ts';

const PACK: ReadPack = {
  meta: { name: 'The Reed Weir', version: '1', kind: 'setting', formatVersion: 2, source: '', notes: '', extra: {} },
  entries: [{ kind: 'item', packEntryId: 'reed-hook', name: 'Reed hook', data: { id: 'reed-hook', name: 'Reed hook' } }],
  counts: {},
  warnings: [],
  problems: [],
};
const answer = (status: number, body: unknown) => () => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
const lost = () => Promise.reject(new TypeError('Failed to fetch'));

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Imports the pack over a connection that gives these answers in turn (the last one from then on). */
async function importOver(...answers: (() => Promise<Response>)[]) {
  const sends: { headers: unknown; body: unknown }[] = [];
  vi.stubGlobal('fetch', (_url: string, init: RequestInit) => {
    sends.push({ headers: Object.fromEntries(new Headers(init.headers)), body: init.body });
    return answers[Math.min(sends.length, answers.length) - 1]!();
  });
  const saving = importPack.run(createDb({ supabaseUrl: 'http://localhost', supabasePublishableKey: 'key' }), { id: 'gm', roles: {} }, { pack: PACK });
  // Past every pause (1, 3 and 9 seconds) and the slow answer. Not "all timers": the sign-in's own timer never ends.
  await vi.advanceTimersByTimeAsync(700_000);
  return { result: await saving, sends };
}

// Purpose: a save lost on the way goes through at the next try, and it is the very same request, header and all: the
// database knows it again only by the request id and the part that its header carries.
it('sends a save that got no answer again, the same to the letter', async () => {
  const { result, sends } = await importOver(lost, answer(200, 'pack-weir'));
  expect(result).toEqual({ ok: true, value: 'pack-weir' });
  expect(sends).toHaveLength(2);
  expect(sends[1]).toEqual(sends[0]);
  expect(sends[0]!.headers).toHaveProperty('x-grimoire-command');
});

// Purpose: a line that stays down ends after four sends, and the result says that no answer came, not that nothing was saved.
it('gives up after four sends, and says that no answer came', async () => {
  const { result, sends } = await importOver(lost);
  expect(result).toMatchObject({ ok: false, noAnswer: true, message: "Couldn't save the setting rules. Check your connection and try again." });
  expect(sends).toHaveLength(4);
});

// Purpose: a save on a slow line is waited for, never sent a second time beside the first: a send that the app gave up
// could still land after the person was told that it failed. Ten minutes is past any limit of a picture's upload this size.
it('waits for a slow answer and sends nothing beside it', async () => {
  const slow = () => new Promise<Response>((done) => setTimeout(() => void answer(200, 'pack-weir')().then(done), 600_000));
  const { result, sends } = await importOver(slow);
  expect(result).toEqual({ ok: true, value: 'pack-weir' });
  expect(sends).toHaveLength(1);
});

// Purpose: offline, a second send can't work, so the person hears at once.
it('sends nothing again while the device is offline', async () => {
  vi.stubGlobal('navigator', { onLine: false });
  const { result, sends } = await importOver(lost);
  expect(result.ok).toBe(false);
  expect(sends).toHaveLength(1);
});

// Purpose: an answer is final, a refusal and a stop at the time limit too: asked again, they would only cost time.
it.each([
  ['a refusal', 403, { code: '42501', message: 'denied' }],
  ["a gateway's fault", 502, { message: 'Bad gateway' }],
  ['a stop at the time limit', 500, { code: '57014', message: 'canceling statement due to statement timeout' }],
])('sends a save once when the answer is %s', async (_what, status, body) => {
  const { result, sends } = await importOver(answer(status, body));
  expect(result.ok).toBe(false);
  expect(sends).toHaveLength(1);
});
