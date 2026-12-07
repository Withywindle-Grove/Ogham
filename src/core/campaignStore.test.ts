// @vitest-environment jsdom
// Seam 2 of docs/specs/performance-store.md (The store): the campaign store in memory, with a stand-in database that
// only carries the tick channel, and read functions the test answers by hand.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from './supabase.ts';
import { campaignStore, clearCampaignStores, TICK_SETTLE, type StoreAnswer, type StoreReader } from './campaignStore.ts';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});

/** A stand-in database: its tick channel, which the test ticks, and whether anyone listens on it. */
function tickingDb() {
  const open = new Set<{ handler: (payload?: unknown) => void; filter: string; table: string }>();
  const db = {
    channel: () => {
      const watcher = { handler: (() => undefined) as (payload?: unknown) => void, filter: '', table: '' };
      const channel = {
        on(_kind: string, options: { table: string; filter: string }, handler: (payload?: unknown) => void) {
          watcher.handler = handler;
          watcher.filter = options.filter;
          watcher.table = options.table;
          return channel;
        },
        subscribe() {
          open.add(watcher);
          return channel;
        },
        watcher,
      };
      return channel;
    },
    removeChannel: async (channel: { watcher: never }) => {
      open.delete(channel.watcher);
      return 'ok';
    },
  } as unknown as Db;
  return {
    db,
    /**
     * The campaign's row ticks to `tick` (no number: a payload without one); `personal`: the person's own row. Then the
     * settle passes, unless `settle` is false.
     */
    tick(tick?: number, personal = false, settle = true) {
      for (const w of [...open]) w.handler({ new: { tick, user_id: personal ? 'person' : null } });
      if (settle) vi.advanceTimersByTime(TICK_SETTLE);
    },
    listeners: () => [...open],
  };
}

/** A read function the test answers: each call waits until `answer(i, …)`. */
function handRead<T>() {
  const calls: ((answer: StoreAnswer<T>) => void)[] = [];
  const reader: StoreReader<T> = () => new Promise((done) => calls.push(done));
  return { reader, calls, answer: async (i: number, answer: StoreAnswer<T>) => (calls[i]!(answer), await Promise.resolve(), await Promise.resolve()) };
}

let seen: Db[] = [];
afterEach(() => {
  for (const db of seen) clearCampaignStores(db, null);
  seen = [];
  vi.useRealTimers();
});
function storeOn(db: Db, user = 'kit', campaign = 'camp-1') {
  seen.push(db);
  return campaignStore(db, user, campaign);
}

describe('the campaign store (seam 2)', () => {
  it('reads a screen once when it is first shown, and holds the answer', async () => {
    // Purpose: opening a screen makes one read, and its answer is what the screen shows.
    const { db } = tickingDb();
    const read = handRead<string>();
    const store = storeOn(db);
    const stop = store.subscribe('scene', read.reader, () => undefined);
    expect(read.calls).toHaveLength(1);
    expect(store.snapshot('scene')).toMatchObject({ status: 'unread', value: null, failed: false });
    await read.answer(0, { value: 'the jetty', tick: 3 });
    expect(store.snapshot('scene')).toMatchObject({ status: 'read', value: 'the jetty', failed: false });
    stop();
  });

  it('keeps one read at a time per screen, and ticks during a read make one more read, not one per tick', async () => {
    // Purpose: a burst of ticks while a read is out folds into one more read (pa-2: one read at a time per screen).
    const ticks = tickingDb();
    const read = handRead<string>();
    const store = storeOn(ticks.db);
    const stop = store.subscribe('scene', read.reader, () => undefined);
    ticks.tick(4);
    ticks.tick(5);
    ticks.tick(6);
    expect(read.calls).toHaveLength(1);
    await read.answer(0, { value: 'old', tick: 3 });
    expect(read.calls).toHaveLength(2);
    await read.answer(1, { value: 'new', tick: 6 });
    expect(read.calls).toHaveLength(2);
    expect(store.snapshot('scene').value).toBe('new');
    stop();
  });

  it('lets a burst of ticks settle into one read', async () => {
    // Purpose: a command of several requests, a tick each, reads once (the settle), and not before the settle passes.
    const ticks = tickingDb();
    const read = handRead<string>();
    const store = storeOn(ticks.db);
    const stop = store.subscribe('scene', read.reader, () => undefined);
    await read.answer(0, { value: 'before', tick: 1 });
    ticks.tick(2, false, false);
    ticks.tick(3, false, false);
    expect(read.calls).toHaveLength(1);
    vi.advanceTimersByTime(TICK_SETTLE - 1);
    ticks.tick(4, false, false);
    expect(read.calls).toHaveLength(1);
    // Never pushed back: the first tick's settle reads for all three.
    vi.advanceTimersByTime(1);
    expect(read.calls).toHaveLength(2);
    await read.answer(1, { value: 'after', tick: 4 });
    vi.advanceTimersByTime(TICK_SETTLE);
    expect(read.calls).toHaveLength(2);
    stop();
  });

  it('reads nothing more for a tick the last answer already covers', async () => {
    // Purpose: the tick of a change the read already saw costs no request (2 or fewer per tap, pa-6).
    const ticks = tickingDb();
    const read = handRead<string>();
    const store = storeOn(ticks.db);
    const stop = store.subscribe('scene', read.reader, () => undefined);
    ticks.tick(7);
    await read.answer(0, { value: 'seen', tick: 7 });
    expect(read.calls).toHaveLength(1);
    ticks.tick(7);
    expect(read.calls).toHaveLength(1);
    ticks.tick(8);
    expect(read.calls).toHaveLength(2);
    // A person's own row has its own count: it always reads.
    await read.answer(1, { value: 'later', tick: 8 });
    ticks.tick(undefined, true);
    expect(read.calls).toHaveLength(3);
    stop();
  });

  it('listens on the campaign\'s ticks only while a screen is shown', async () => {
    // Purpose: the store hears ticks of its own campaign, and stops listening when nothing shows it.
    const ticks = tickingDb();
    const read = handRead<string>();
    const store = storeOn(ticks.db, 'kit', 'camp-9');
    const stop = store.subscribe('scene', read.reader, () => undefined);
    expect(ticks.listeners()).toMatchObject([{ table: 'campaign_ticks', filter: 'campaign_id=eq.camp-9' }]);
    stop();
    expect(ticks.listeners()).toHaveLength(0);
  });

  it('empties the screen on a refused read', async () => {
    // Purpose: a refusal (no right) leaves nothing of what was read before (pst-5, ⚑ 6).
    const ticks = tickingDb();
    const read = handRead<string>();
    const store = storeOn(ticks.db);
    const stop = store.subscribe('scene', read.reader, () => undefined);
    await read.answer(0, { value: 'a secret place', tick: 1 });
    ticks.tick(2);
    await read.answer(1, 'refused');
    expect(store.snapshot('scene')).toEqual({ status: 'refused', value: null, failed: false });
    stop();
  });

  it('keeps the last content when a read gets no answer, and says so until one comes', async () => {
    // Purpose: a server that does not answer never empties the screen (pst-4); the next answer clears the mark.
    const ticks = tickingDb();
    const read = handRead<string>();
    const store = storeOn(ticks.db);
    const stop = store.subscribe('scene', read.reader, () => undefined);
    await read.answer(0, { value: 'the jetty', tick: 1 });
    ticks.tick(2);
    await read.answer(1, null);
    expect(store.snapshot('scene')).toEqual({ status: 'read', value: 'the jetty', failed: true });
    store.refresh('scene');
    await read.answer(2, { value: 'the cove', tick: 2 });
    expect(store.snapshot('scene')).toEqual({ status: 'read', value: 'the cove', failed: false });
    stop();
  });

  it('a read that throws is no answer, not a refusal', async () => {
    // Purpose: a network error keeps the last content (the two are told apart, ⚑ 6).
    const { db } = tickingDb();
    let calls = 0;
    const store = storeOn(db);
    const reader: StoreReader<string> = () => (++calls === 1 ? Promise.resolve({ value: 'kept', tick: 1 }) : Promise.reject(new Error('cut')));
    const stop = store.subscribe('scene', reader, () => undefined);
    await Promise.resolve();
    await Promise.resolve();
    store.refresh('scene');
    for (let i = 0; i < 5; i++) await Promise.resolve();
    expect(store.snapshot('scene')).toEqual({ status: 'read', value: 'kept', failed: true });
    stop();
  });

  it('reads again at once when the device wakes, before a tap can be made', async () => {
    // Purpose: a tablet that slept asks for fresh data in the same moment it comes back (pa-2).
    const { db } = tickingDb();
    const read = handRead<string>();
    const store = storeOn(db);
    const stop = store.subscribe('scene', read.reader, () => undefined);
    await read.answer(0, { value: 'before the nap', tick: 1 });
    window.dispatchEvent(new Event('online'));
    // Synchronously, in the wake's own event: nothing (a tap) can come between.
    expect(read.calls).toHaveLength(2);
    // A second wake signal of the same return (focus after visible) adds no read.
    window.dispatchEvent(new Event('focus'));
    expect(read.calls).toHaveLength(2);
    stop();
  });

  it('tells each screen\'s reader of a change, and shows the last content at once when a screen comes back', async () => {
    // Purpose: switching away and back shows what was read, then reads again (ticks went unheard meanwhile).
    const { db } = tickingDb();
    const read = handRead<string>();
    const store = storeOn(db);
    let told = 0;
    const stop = store.subscribe('scene', read.reader, () => (told += 1));
    await read.answer(0, { value: 'the jetty', tick: 1 });
    expect(told).toBe(1);
    stop();
    const again = store.subscribe('scene', read.reader, () => undefined);
    expect(store.snapshot('scene').value).toBe('the jetty');
    expect(read.calls).toHaveLength(2);
    again();
  });

  it('sign-out clears every store of the device, and an answer that comes after is dropped', async () => {
    // Purpose: nothing one person read stays in memory after they sign out (hard rule 5).
    const { db } = tickingDb();
    const read = handRead<string>();
    const store = storeOn(db);
    const stop = store.subscribe('scene', read.reader, () => undefined);
    await read.answer(0, { value: 'kit\'s scene', tick: 1 });
    store.refresh('scene');
    clearCampaignStores(db, null);
    expect(store.snapshot('scene')).toEqual({ status: 'unread', value: null, failed: false });
    await read.answer(1, { value: 'late', tick: 2 });
    expect(store.snapshot('scene').value).toBe(null);
    stop();
  });

  it('another person signing in clears the one before\'s store, and keeps their own', async () => {
    // Purpose: one person's data never shows to another on a shared tablet.
    const { db } = tickingDb();
    const read = handRead<string>();
    const kit = storeOn(db, 'kit');
    const sam = storeOn(db, 'sam');
    const stopKit = kit.subscribe('scene', read.reader, () => undefined);
    const stopSam = sam.subscribe('scene', read.reader, () => undefined);
    await read.answer(0, { value: 'kit\'s', tick: 1 });
    await read.answer(1, { value: 'sam\'s', tick: 1 });
    clearCampaignStores(db, 'sam');
    expect(kit.snapshot('scene').value).toBe(null);
    expect(sam.snapshot('scene').value).toBe('sam\'s');
    expect(campaignStore(db, 'kit', 'camp-1')).not.toBe(kit);
    expect(campaignStore(db, 'sam', 'camp-1')).toBe(sam);
    stopKit();
    stopSam();
  });

  it('keeps one store per campaign and person', () => {
    // Purpose: two campaigns, or two people, never share a store.
    const { db } = tickingDb();
    seen.push(db);
    expect(campaignStore(db, 'kit', 'camp-1')).toBe(campaignStore(db, 'kit', 'camp-1'));
    expect(campaignStore(db, 'kit', 'camp-1')).not.toBe(campaignStore(db, 'kit', 'camp-2'));
    expect(campaignStore(db, 'kit', 'camp-1')).not.toBe(campaignStore(db, 'sam', 'camp-1'));
  });
});
