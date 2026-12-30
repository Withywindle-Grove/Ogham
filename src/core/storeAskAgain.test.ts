// @vitest-environment jsdom
// A read of the campaign store that got no answer is asked again by itself (#2317). Seen on the test project, 27 Dec
// 2026: the database stopped the players' Scene's read at its limit of 8 s, and the page kept the old place until the
// next change or a tap on Try again. Purpose, in plain words:
//   1. A change, a read with no answer, then an answer: the new content shows with no tap and no other change.
//   2. A change heard while the failing read is out waits in the same way: no read is sent at once.
//   3. The waits are about 1, 3 and 8 s, each with a random part, so devices that failed together do not come back
//      together; after the last one nothing is asked until the next change, which starts them anew.
//   4. Try again, and a tap shown at once, read at once as before, also when asked while the failing read is out.
//   5. A hidden or an offline screen asks nothing; its return reads at once.
//   6. A clear (sign-out), a screen closed and a refusal stop a waiting read.
//   7. It holds for each of two slices of a store on its own (the Scene, the Player tab, the Pack and the GM's Scene are
//      all slices of this one store).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { campaignStore, clearCampaignStores, TICK_SETTLE, type StoreAnswer, type StoreReader } from './campaignStore.ts';
import { ASK_AGAIN_AFTER } from './storeAskAgain.ts';
import type { Db } from './supabase.ts';

/** The whole wait at each step when the random part is in its middle. */
const [FIRST, SECOND, THIRD] = ASK_AGAIN_AFTER as unknown as [number, number, number];
/** Longer than every wait together, at their longest. */
const LONG = 60_000;

let hears: ((payload: unknown) => void)[] = [];
const db = {
  channel: () => {
    const channel = {
      on: (_kind: string, _options: unknown, hear: (payload: unknown) => void) => (hears.push(hear), channel),
      subscribe: () => channel,
    };
    return channel;
  },
  removeChannel: async () => 'ok',
} as unknown as Db;
/** The campaign changed: its row ticks, and the settle passes. */
function changed(tick: number) {
  for (const hear of hears) hear({ new: { tick, user_id: null } });
  vi.advanceTimersByTime(TICK_SETTLE);
}

/** A read function the test answers, oldest unanswered call first. */
function handRead() {
  const out: ((answer: StoreAnswer<string>) => void)[] = [];
  let sent = 0;
  const reader: StoreReader<string> = () => ((sent += 1), new Promise((done) => out.push(done)));
  const answer = async (with_: StoreAnswer<string>) => {
    out.shift()!(with_);
    for (let i = 0; i < 4; i += 1) await Promise.resolve();
  };
  return { reader, answer, sent: () => sent };
}

let random = 0.5;
let hidden = false;
let online = true;
beforeEach(() => {
  vi.useFakeTimers();
  [hears, random, hidden, online] = [[], 0.5, false, true];
  vi.spyOn(Math, 'random').mockImplementation(() => random);
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => (hidden ? 'hidden' : 'visible'));
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online);
});
afterEach(() => {
  clearCampaignStores(db, null);
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/** The store with its Scene shown at "the jetty", and a change's read out. */
async function changeOut() {
  const store = campaignStore(db, 'sam', 'reed');
  const read = handRead();
  const stop = store.subscribe('scene', read.reader, () => undefined);
  await read.answer({ value: 'the jetty', tick: 1 });
  changed(2);
  expect(read.sent()).toBe(2);
  return { store, read, stop };
}

describe('a read with no answer is asked again by itself (#2317)', () => {
  // Purpose 1.
  it('shows the new content with no tap and no other change', async () => {
    const { store, read } = await changeOut();
    await read.answer(null);
    expect(store.snapshot('scene')).toEqual({ status: 'read', value: 'the jetty', failed: true });
    vi.advanceTimersByTime(FIRST - 1);
    expect(read.sent()).toBe(2);
    vi.advanceTimersByTime(1);
    expect(read.sent()).toBe(3);
    // The Error line stands until an answer comes.
    expect(store.snapshot('scene').failed).toBe(true);
    await read.answer({ value: 'the cove', tick: 2 });
    expect(store.snapshot('scene')).toEqual({ status: 'read', value: 'the cove', failed: false });
    vi.advanceTimersByTime(LONG);
    expect(read.sent()).toBe(3);
  });

  // Purpose 1: the same for the first read of all, with nothing on the screen yet.
  it('asks again for a first read with no answer', async () => {
    const store = campaignStore(db, 'sam', 'reed');
    const read = handRead();
    store.subscribe('scene', read.reader, () => undefined);
    await read.answer(null);
    vi.advanceTimersByTime(FIRST);
    await read.answer({ value: 'the jetty', tick: 1 });
    expect(store.snapshot('scene')).toEqual({ status: 'read', value: 'the jetty', failed: false });
  });

  // Purpose 2.
  it('sends no read at once for a change heard while the failing read was out', async () => {
    const { store, read } = await changeOut();
    changed(3);
    await read.answer(null);
    expect(read.sent()).toBe(2);
    vi.advanceTimersByTime(FIRST);
    expect(read.sent()).toBe(3);
    await read.answer({ value: 'the cove', tick: 3 });
    expect(store.snapshot('scene').value).toBe('the cove');
  });

  // Purpose 2: with an answer, the change is read at once, as before.
  it('still reads at once for a change heard while a read that answers was out', async () => {
    const { read } = await changeOut();
    changed(3);
    await read.answer({ value: 'the cove', tick: 2 });
    expect(read.sent()).toBe(3);
  });

  // Purpose 3.
  it('waits longer each time, then stops until the next change', async () => {
    const { read } = await changeOut();
    let sent = 2;
    for (const wait of [FIRST, SECOND, THIRD]) {
      await read.answer(null);
      vi.advanceTimersByTime(wait - 1);
      expect(read.sent()).toBe(sent);
      vi.advanceTimersByTime(1);
      expect(read.sent()).toBe((sent += 1));
    }
    await read.answer(null);
    vi.advanceTimersByTime(LONG);
    expect(read.sent()).toBe(sent);
    changed(9);
    expect(read.sent()).toBe((sent += 1));
    await read.answer(null);
    vi.advanceTimersByTime(FIRST);
    expect(read.sent()).toBe(sent + 1);
  });

  // Purpose 3: a change heard during the last of the reads is not lost: the waits start anew for it.
  it('starts the waits anew for a change heard during the last read', async () => {
    const { read } = await changeOut();
    for (const wait of ASK_AGAIN_AFTER) {
      await read.answer(null);
      vi.advanceTimersByTime(wait);
    }
    expect(read.sent()).toBe(5);
    changed(9);
    await read.answer(null);
    expect(read.sent()).toBe(5);
    vi.advanceTimersByTime(FIRST);
    expect(read.sent()).toBe(6);
  });

  // Purpose 3.
  it('spreads each wait at random from half of it to half more', async () => {
    const { read } = await changeOut();
    random = 0;
    await read.answer(null);
    vi.advanceTimersByTime(FIRST / 2 - 1);
    expect(read.sent()).toBe(2);
    vi.advanceTimersByTime(1);
    expect(read.sent()).toBe(3);
    random = 0.999;
    await read.answer(null);
    vi.advanceTimersByTime(SECOND * 1.4);
    expect(read.sent()).toBe(3);
    vi.advanceTimersByTime(SECOND * 0.1);
    expect(read.sent()).toBe(4);
  });

  // Purpose 4.
  it('Try again reads at once and starts the waits anew', async () => {
    const { store, read } = await changeOut();
    await read.answer(null);
    vi.advanceTimersByTime(FIRST);
    await read.answer(null);
    // The second wait is out: Try again takes its place, so it never comes on top.
    store.refresh('scene');
    expect(read.sent()).toBe(4);
    await read.answer(null);
    vi.advanceTimersByTime(FIRST);
    expect(read.sent()).toBe(5);
    await read.answer({ value: 'the cove', tick: 2 });
    vi.advanceTimersByTime(LONG);
    expect(read.sent()).toBe(5);
  });

  // Purpose 3: a change heard while nothing is out is read at once, and takes the place of the wait that was running.
  it('reads at once for a change heard during a wait, and starts the waits anew', async () => {
    const { read } = await changeOut();
    await read.answer(null);
    vi.advanceTimersByTime(FIRST);
    await read.answer(null);
    changed(3);
    expect(read.sent()).toBe(4);
    // The old wait's end sends nothing while this read is out.
    vi.advanceTimersByTime(SECOND);
    expect(read.sent()).toBe(4);
    await read.answer(null);
    vi.advanceTimersByTime(FIRST);
    expect(read.sent()).toBe(5);
  });

  // Purpose 4.
  it('a Try again, or the read a tap asks for, made while the failing read is out is sent at once after it', async () => {
    const { store, read } = await changeOut();
    store.refresh('scene');
    await read.answer(null);
    expect(read.sent()).toBe(3);
    const tap = store.afterRead('scene', { ask: true });
    await read.answer(null);
    expect(read.sent()).toBe(4);
    await read.answer({ value: 'the cove', tick: 2 });
    expect(await tap).toMatchObject({ answer: { value: 'the cove' } });
  });

  // Purpose 5.
  it('asks nothing while the screen is hidden or the device is offline, and reads at once on the return', async () => {
    const { read } = await changeOut();
    hidden = true;
    await read.answer(null);
    vi.advanceTimersByTime(LONG);
    expect(read.sent()).toBe(2);
    hidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
    expect(read.sent()).toBe(3);
    online = false;
    window.dispatchEvent(new Event('offline'));
    await read.answer(null);
    vi.advanceTimersByTime(LONG);
    expect(read.sent()).toBe(3);
    online = true;
    window.dispatchEvent(new Event('online'));
    expect(read.sent()).toBe(4);
  });

  // Purpose 6.
  it('a clear, a closed screen and a refusal stop a waiting read', async () => {
    const closed = await changeOut();
    await closed.read.answer(null);
    closed.stop();
    vi.advanceTimersByTime(LONG);
    expect(closed.read.sent()).toBe(2);
    clearCampaignStores(db, null);

    const out = await changeOut();
    await out.read.answer(null);
    clearCampaignStores(db, null);
    vi.advanceTimersByTime(LONG);
    expect(out.read.sent()).toBe(2);

    const refused = await changeOut();
    await refused.read.answer(null);
    vi.advanceTimersByTime(FIRST);
    await refused.read.answer('refused');
    vi.advanceTimersByTime(LONG);
    expect(refused.read.sent()).toBe(3);
    expect(refused.store.snapshot('scene').status).toBe('refused');
  });

  // Purpose 7.
  it('asks again for the slice that got no answer alone', async () => {
    const { store, read } = await changeOut();
    const pack = handRead();
    store.subscribe('pack', pack.reader, () => undefined);
    await pack.answer({ value: 'a lantern', tick: 2 });
    await read.answer(null);
    vi.advanceTimersByTime(FIRST);
    expect([read.sent(), pack.sent()]).toEqual([3, 1]);
  });
});
