// @vitest-environment jsdom
// Seam 2 of docs/specs/performance-store.md (The store): the campaign store in memory, with a stand-in database that
// only carries the tick channel, and read functions the test answers by hand.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mayBeOld } from './comingBack.ts';
import type { Db } from './supabase.ts';
import { CATCHING_UP_AFTER, campaignStore, clearCampaignStores, TICK_SETTLE, type StoreAnswer, type StoreReader } from './campaignStore.ts';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});

/** How long the stand-in's channel takes to join (ms). */
const JOIN = 100;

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
        subscribe(onStatus?: (status: string) => void) {
          open.add(watcher);
          setTimeout(() => onStatus?.('SUBSCRIBED'), JOIN);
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

  it('reads once more when the network went for a moment after the wake’s read was sent', async () => {
    // Purpose: a tablet often wakes, loses the network and gets it back within a second. An answer asked for before the
    // loss may be old, so one more read follows it, and the content does not stay marked as from before (#2687).
    vi.useFakeTimers();
    const { db } = tickingDb();
    const read = handRead<string>();
    const store = storeOn(db);
    const stop = store.subscribe('scene', read.reader, () => undefined);
    await read.answer(0, { value: 'before the nap', tick: 1 });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(read.calls).toHaveLength(2);
    vi.advanceTimersByTime(50);
    window.dispatchEvent(new Event('offline'));
    vi.advanceTimersByTime(50);
    window.dispatchEvent(new Event('online'));
    await read.answer(1, { value: 'asked before the loss', tick: 1 });
    expect(mayBeOld(store.readAt('scene'))).toBe(true);
    expect(read.calls).toHaveLength(3);
    await read.answer(2, { value: 'asked after it', tick: 1 });
    expect(mayBeOld(store.readAt('scene'))).toBe(false);
    expect(read.calls).toHaveLength(3);
    stop();
  });

  it('listens on the ticks afresh once per return, however many events the return fires', async () => {
    // Purpose: one return opens one new tick channel, not one per event (#1602), and a tick on it still reads (A12).
    vi.useFakeTimers();
    const ticks = tickingDb();
    const joined = vi.spyOn(ticks.db, 'channel');
    const read = handRead<string>();
    const store = storeOn(ticks.db);
    const stop = store.subscribe('scene', read.reader, () => undefined);
    await read.answer(0, { value: 'before the nap', tick: 1 });
    for (let back = 1; back <= 2; back += 1) {
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('focus'));
      window.dispatchEvent(new Event('online'));
      await read.answer(back, { value: 'back', tick: 1 + back });
      vi.advanceTimersByTime(60_000);
      expect(joined).toHaveBeenCalledTimes(1 + back);
      expect(ticks.listeners()).toHaveLength(1);
      expect(read.calls).toHaveLength(1 + back);
    }
    ticks.tick(9);
    expect(read.calls).toHaveLength(4);
    stop();
  });

  it('hears a tick at every moment between a return and its new channel', async () => {
    // Purpose: a change made while the rejoin waits or joins is read, once (#1602; review of PR 1622, Important 1).
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const ticks = tickingDb();
    const read = handRead<string>();
    const store = storeOn(ticks.db);
    const stop = store.subscribe('scene', read.reader, () => undefined);
    await read.answer(0, { value: 'before the nap', tick: 1 });
    window.dispatchEvent(new Event('focus'));
    await read.answer(1, { value: 'back', tick: 2 });
    // The rejoin still waits (150 ms).
    ticks.tick(3, false, false);
    vi.advanceTimersByTime(149);
    expect(ticks.listeners()).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(read.calls).toHaveLength(3);
    await read.answer(2, { value: 'a door opens', tick: 3 });
    // The new channel joins (100 ms): both hear the tick, and one read answers it.
    expect(ticks.listeners()).toHaveLength(2);
    ticks.tick(4);
    expect(read.calls).toHaveLength(4);
    vi.advanceTimersByTime(60_000);
    expect(read.calls).toHaveLength(4);
    expect(ticks.listeners()).toHaveLength(1);
    vi.restoreAllMocks();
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

  it('tells a watcher of what a screen shows at each answer, and the watch sends no read of its own', async () => {
    // Purpose (review of PR 1381, finding 2): a part that only looks at another tab's slice is drawn again when that
    // slice answers, and looking at it never adds a read (the perf gate).
    vi.useFakeTimers();
    const { db } = tickingDb();
    const read = handRead<string>();
    const store = storeOn(db);
    let told = 0;
    const stopWatch = store.watchShown('pack', () => (told += 1));
    expect(read.calls).toHaveLength(0);
    const stop = store.subscribe('pack', read.reader, () => undefined);
    expect(read.calls).toHaveLength(1);
    await read.answer(0, { value: 'two crowns', tick: 1 });
    expect(told).toBe(1);
    expect(store.snapshot<string>('pack').value).toBe('two crowns');
    stop();
    stopWatch();
    expect(read.calls).toHaveLength(1);
  });

  describe('catching up after 1 s (pst-3, P8)', () => {
    it('says a screen is catching up only once a read with last content has been out for 1 s, and not after its answer', async () => {
      // Purpose: a quick read shows nothing; a read still out after 1 s marks the screen catching up, until it answers.
      const ticks = tickingDb();
      const read = handRead<string>();
      const store = storeOn(ticks.db);
      let told = 0;
      const stop = store.subscribe('scene', read.reader, () => undefined);
      const stopWatch = store.watchReads('scene', () => (told += 1));
      await read.answer(0, { value: 'the jetty', tick: 1 });
      ticks.tick(2);
      vi.advanceTimersByTime(CATCHING_UP_AFTER - 1);
      expect(store.catchingUp('scene')).toBe(false);
      vi.advanceTimersByTime(1);
      expect(store.catchingUp('scene')).toBe(true);
      expect(told).toBe(1);
      await read.answer(1, { value: 'the cove', tick: 2 });
      expect(store.catchingUp('scene')).toBe(false);
      expect(told).toBe(2);
      stopWatch();
      stop();
    });

    it('never says so for the first read, with nothing yet to show', async () => {
      // Purpose: the first open has its own Opening…; the pill is only for last content shown while fresh data comes.
      const { db } = tickingDb();
      const read = handRead<string>();
      const store = storeOn(db);
      const stop = store.subscribe('scene', read.reader, () => undefined);
      vi.advanceTimersByTime(CATCHING_UP_AFTER * 3);
      expect(store.catchingUp('scene')).toBe(false);
      stop();
    });

    it('does not say so for a read that answers within the second', async () => {
      // Purpose: nothing shows for the first second (pst-3), so quick reads stay silent.
      const ticks = tickingDb();
      const read = handRead<string>();
      const store = storeOn(ticks.db);
      const stop = store.subscribe('scene', read.reader, () => undefined);
      await read.answer(0, { value: 'the jetty', tick: 1 });
      ticks.tick(2);
      vi.advanceTimersByTime(500);
      await read.answer(1, { value: 'the cove', tick: 2 });
      vi.advanceTimersByTime(CATCHING_UP_AFTER * 2);
      expect(store.catchingUp('scene')).toBe(false);
      stop();
    });

    it('counts the second from the first read when one more read follows it at once', async () => {
      // Purpose: a tick during a read makes one more read; the wait runs on across both, so the pill does not blink.
      const ticks = tickingDb();
      const read = handRead<string>();
      const store = storeOn(ticks.db);
      const stop = store.subscribe('scene', read.reader, () => undefined);
      await read.answer(0, { value: 'the jetty', tick: 1 });
      ticks.tick(2);
      vi.advanceTimersByTime(600);
      ticks.tick(3);
      await read.answer(1, { value: 'the cove', tick: 2 });
      expect(read.calls).toHaveLength(3);
      vi.advanceTimersByTime(CATCHING_UP_AFTER - 600 - TICK_SETTLE);
      expect(store.catchingUp('scene')).toBe(true);
      await read.answer(2, { value: 'the reeds', tick: 3 });
      expect(store.catchingUp('scene')).toBe(false);
      stop();
    });

    it('gives way to no answer and to a refusal', async () => {
      // Purpose: a read that ends without an answer, or refused, is no longer catching up (the Error line or the
      // emptied screen takes over).
      const ticks = tickingDb();
      const read = handRead<string>();
      const store = storeOn(ticks.db);
      const stop = store.subscribe('scene', read.reader, () => undefined);
      await read.answer(0, { value: 'the jetty', tick: 1 });
      ticks.tick(2);
      vi.advanceTimersByTime(CATCHING_UP_AFTER);
      expect(store.catchingUp('scene')).toBe(true);
      await read.answer(1, null);
      expect(store.catchingUp('scene')).toBe(false);
      store.refresh('scene');
      vi.advanceTimersByTime(CATCHING_UP_AFTER);
      expect(store.catchingUp('scene')).toBe(true);
      await read.answer(2, 'refused');
      expect(store.catchingUp('scene')).toBe(false);
      stop();
    });

    it('leaves the snapshot alone while it waits, so the screens do not draw again for it', async () => {
      // Purpose: the wait is its own signal; the screen's slice stays the same object until its content changes.
      const ticks = tickingDb();
      const read = handRead<string>();
      const store = storeOn(ticks.db);
      const stop = store.subscribe('scene', read.reader, () => undefined);
      await read.answer(0, { value: 'the jetty', tick: 1 });
      const before = store.snapshot('scene');
      ticks.tick(2);
      vi.advanceTimersByTime(CATCHING_UP_AFTER);
      expect(store.snapshot('scene')).toBe(before);
      stop();
    });

    it('gives each read with no answer its own time, a second one in a row too, and tells the watchers', async () => {
      // Purpose: a screen can tell a no answer that came after the device was back online from one before (pst-4).
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: 1000 });
      const ticks = tickingDb();
      const read = handRead<string>();
      const store = storeOn(ticks.db);
      let told = 0;
      const stop = store.subscribe('scene', read.reader, () => undefined);
      const stopWatch = store.watchReads('scene', () => (told += 1));
      expect(store.noAnswerAt('scene')).toBe(0);
      await read.answer(0, { value: 'the jetty', tick: 1 });
      store.refresh('scene');
      await read.answer(1, null);
      const first = store.noAnswerAt('scene');
      expect(first).toBeGreaterThan(0);
      expect(told).toBe(1);
      const snapshot = store.snapshot('scene');
      // Less than the shortest wait before the store asks again by itself (storeAskAgain.ts).
      vi.advanceTimersByTime(400);
      store.refresh('scene');
      await read.answer(2, null);
      expect(store.noAnswerAt('scene')).toBeGreaterThan(first);
      expect(told).toBe(2);
      // The slice itself is unchanged: still the last content, marked failed.
      expect(store.snapshot('scene')).toBe(snapshot);
      stopWatch();
      stop();
    });

    it('a clear forgets the wait', async () => {
      // Purpose: sign-out leaves no pill behind.
      const ticks = tickingDb();
      const read = handRead<string>();
      const store = storeOn(ticks.db);
      const stop = store.subscribe('scene', read.reader, () => undefined);
      await read.answer(0, { value: 'the jetty', tick: 1 });
      ticks.tick(2);
      vi.advanceTimersByTime(CATCHING_UP_AFTER);
      store.clear();
      expect(store.catchingUp('scene')).toBe(false);
      stop();
    });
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

describe('taps shown at once on the store (perf P7a, seam 2)', () => {
  const minus = (n: number) => (value: unknown) => (value as number) - n;

  it("shows a tap's change at once, and a read's answer never overwrites it while it waits", async () => {
    // Purpose: the coin drops the moment the player taps, and a read already on its way does not put it back.
    const { db } = tickingDb();
    const read = handRead<number>();
    const store = storeOn(db);
    const stop = store.subscribe('pack', read.reader, () => undefined);
    await read.answer(0, { value: 20, tick: 1 });
    store.predict('pack', minus(5));
    expect(store.snapshot('pack').value).toBe(15);
    store.refresh('pack');
    await read.answer(1, { value: 30, tick: 2 });
    expect(store.snapshot('pack').value).toBe(25);
    stop();
  });

  it('keeps an agreed change over a read sent before the answer, and ends it with the first read sent after', async () => {
    // Purpose: once saved, the value does not flip back while an older read lands; the next fresh read holds it.
    const { db } = tickingDb();
    const read = handRead<number>();
    const store = storeOn(db);
    const stop = store.subscribe('pack', read.reader, () => undefined);
    await read.answer(0, { value: 20, tick: 1 });
    const held = store.predict('pack', minus(5));
    store.refresh('pack'); // a read out before the answer, read before the spend landed
    held.keep();
    await read.answer(1, { value: 20, tick: 2 });
    expect(store.snapshot('pack').value).toBe(15);
    store.refresh('pack'); // the first read sent after the answer
    await read.answer(2, { value: 15, tick: 3 });
    expect(store.snapshot('pack').value).toBe(15);
    store.refresh('pack');
    await read.answer(3, { value: 15, tick: 4 });
    expect(store.snapshot('pack').value).toBe(15);
    stop();
  });

  it('puts the value back at once when a tap is dropped, and tells the screen', async () => {
    // Purpose: a refused or unanswered tap shows the last value read again, with no wait.
    const { db } = tickingDb();
    const read = handRead<number>();
    const store = storeOn(db);
    let told = 0;
    const stop = store.subscribe('pack', read.reader, () => (told += 1));
    await read.answer(0, { value: 20, tick: 1 });
    const held = store.predict('pack', minus(5));
    const before = told;
    held.drop();
    expect(store.snapshot('pack').value).toBe(20);
    expect(told).toBe(before + 1);
    stop();
  });

  it('gives the answer of the first read sent after a mark, not one already out', async () => {
    // Purpose: a queued tap's version comes from a read that started after the tap before it answered.
    const { db } = tickingDb();
    const read = handRead<number>();
    const store = storeOn(db);
    const stop = store.subscribe('scene', read.reader, () => undefined);
    const mark = store.readsSent();
    const after = store.afterRead('scene', { after: mark });
    let got: unknown = 'waiting';
    void after.then((answer) => (got = answer));
    await read.answer(0, { value: 7, tick: 1 }); // sent before the mark
    expect(got).toBe('waiting');
    store.refresh('scene');
    await read.answer(1, { value: 8, tick: 2 });
    expect(got).toEqual({ seq: 2, answer: { value: 8, tick: 2 } });
    stop();
  });

  it('adds no read while one waits for a read after a mark, on a tick the last answer covers', async () => {
    // Purpose: option (b) adds no read: waiting for a read sends none of its own, so the request count stays as today.
    const ticks = tickingDb();
    const read = handRead<number>();
    const store = storeOn(ticks.db);
    const stop = store.subscribe('scene', read.reader, () => undefined);
    await read.answer(0, { value: 7, tick: 5 });
    void store.afterRead('scene');
    ticks.tick(5);
    expect(read.calls).toHaveLength(1);
    stop();
  });

  it('sends a read when asked, and ends the wait with a refusal as an answer', async () => {
    // Purpose: pst-5's check reads the slice, and a refused read says the thing was taken away.
    const { db } = tickingDb();
    const read = handRead<number>();
    const store = storeOn(db);
    const stop = store.subscribe('scene', read.reader, () => undefined);
    await read.answer(0, { value: 7, tick: 1 });
    const asked = store.afterRead('scene', { ask: true });
    expect(read.calls).toHaveLength(2);
    await read.answer(1, 'refused');
    await expect(asked).resolves.toEqual({ seq: 2, answer: 'refused' });
    stop();
  });

  it('ends every wait with null and drops every change on a clear, or a wait on an abort', async () => {
    // Purpose: sign-out, or a tap's ten seconds running out, never leaves a wait hanging.
    const { db } = tickingDb();
    const read = handRead<number>();
    const store = storeOn(db);
    const stop = store.subscribe('scene', read.reader, () => undefined);
    await read.answer(0, { value: 7, tick: 1 });
    const stopped = new AbortController();
    const aborted = store.afterRead('scene', { signal: stopped.signal });
    stopped.abort();
    await expect(aborted).resolves.toBeNull();
    store.predict('scene', minus(1));
    const waiting = store.afterRead('scene');
    store.clear();
    await expect(waiting).resolves.toBeNull();
    expect(store.snapshot('scene')).toMatchObject({ status: 'unread', value: null });
    await expect(store.afterRead('never-shown')).resolves.toBeNull();
    stop();
  });
});

// SB-4 (#882; docs/specs/speed-batch.md, SB-4 and Seam 2): a player's open reads the Scene's, the Player tab's and the
// Pack tab's slices together; after it, ticks read the shown slices only, and a slice not shown reads when it is.
describe('slices read ahead at the open (SB-4)', () => {
  it('starts the three reads before any of them answers', async () => {
    // Purpose: no slice's read waits for another's answer at the open.
    const { db } = tickingDb();
    const [scene, tab, pack] = [handRead<string>(), handRead<string>(), handRead<string>()];
    const store = storeOn(db);
    const stop = store.subscribe('scene', scene.reader, () => undefined);
    store.readAhead('tab', tab.reader);
    store.readAhead('pack', pack.reader);
    expect([scene.calls.length, tab.calls.length, pack.calls.length]).toEqual([1, 1, 1]);
    await scene.answer(0, { value: 'the jetty', tick: 1 });
    stop();
  });

  it('shows a slice read ahead at once when its screen is shown, and reads nothing more for it', async () => {
    // Purpose: a tab's first visit after the open has its content and sends no read of its own.
    const { db } = tickingDb();
    const [scene, tab] = [handRead<string>(), handRead<string>()];
    const store = storeOn(db);
    const stopScene = store.subscribe('scene', scene.reader, () => undefined);
    store.readAhead('tab', tab.reader);
    await tab.answer(0, { value: 'rope and lamp', tick: 1 });
    const stopTab = store.subscribe('tab', tab.reader, () => undefined);
    expect(store.snapshot('tab')).toMatchObject({ status: 'read', value: 'rope and lamp' });
    expect(store.fromBefore('tab')).toBe(false);
    expect(tab.calls).toHaveLength(1);
    stopTab();
    stopScene();
  });

  it('waits for a read ahead still out when its screen is shown, rather than sending a second', async () => {
    // Purpose: a tab tapped before its read ahead answers takes that answer; the open sends each read once.
    const { db } = tickingDb();
    const [scene, tab] = [handRead<string>(), handRead<string>()];
    const store = storeOn(db);
    const stopScene = store.subscribe('scene', scene.reader, () => undefined);
    store.readAhead('tab', tab.reader);
    const stopTab = store.subscribe('tab', tab.reader, () => undefined);
    expect(tab.calls).toHaveLength(1);
    await tab.answer(0, { value: 'rope', tick: 1 });
    expect(store.snapshot('tab').value).toBe('rope');
    expect(tab.calls).toHaveLength(1);
    stopTab();
    stopScene();
  });

  it('reads only the shown slice on a tick, and a slice not shown when it is, with its last content at once', async () => {
    // Purpose: reading ahead adds no read a tap; a hidden slice catches up when shown (the per-tap counts do not rise).
    const ticks = tickingDb();
    const [scene, pack] = [handRead<string>(), handRead<string>()];
    const store = storeOn(ticks.db);
    const stopScene = store.subscribe('scene', scene.reader, () => undefined);
    store.readAhead('pack', pack.reader);
    await scene.answer(0, { value: 'the jetty', tick: 1 });
    await pack.answer(0, { value: 'rope', tick: 1 });
    ticks.tick(2);
    expect(scene.calls).toHaveLength(2);
    expect(pack.calls).toHaveLength(1);
    await scene.answer(1, { value: 'the mill', tick: 2 });
    const stopPack = store.subscribe('pack', pack.reader, () => undefined);
    expect(store.snapshot('pack')).toMatchObject({ status: 'read', value: 'rope' });
    expect(pack.calls).toHaveLength(2);
    await pack.answer(1, { value: 'rope and lamp', tick: 2 });
    expect(store.snapshot('pack').value).toBe('rope and lamp');
    stopPack();
    stopScene();
  });

  it('reads a slice read ahead again when shown after every screen closed, as the ticks went unheard', async () => {
    // Purpose: content read ahead is never shown as current after a while nobody listened (back to the campaigns list).
    const { db } = tickingDb();
    const [scene, tab] = [handRead<string>(), handRead<string>()];
    const store = storeOn(db);
    const stopScene = store.subscribe('scene', scene.reader, () => undefined);
    store.readAhead('tab', tab.reader);
    await tab.answer(0, { value: 'rope', tick: 1 });
    stopScene();
    const stopTab = store.subscribe('tab', tab.reader, () => undefined);
    expect(store.snapshot('tab').value).toBe('rope');
    expect(tab.calls).toHaveLength(2);
    stopTab();
  });

  it('reads ahead only a slice never read, and once', async () => {
    // Purpose: every part of a screen that shows the Scene asks to read ahead; only the first ask sends a read.
    const { db } = tickingDb();
    const [scene, tab] = [handRead<string>(), handRead<string>()];
    const store = storeOn(db);
    const stopScene = store.subscribe('scene', scene.reader, () => undefined);
    store.readAhead('tab', tab.reader);
    store.readAhead('tab', tab.reader);
    expect(tab.calls).toHaveLength(1);
    await tab.answer(0, { value: 'rope', tick: 1 });
    store.readAhead('tab', tab.reader);
    expect(tab.calls).toHaveLength(1);
    // A screen already shown is never read ahead: its own read covers it.
    store.readAhead('scene', scene.reader);
    expect(scene.calls).toHaveLength(1);
    stopScene();
  });

  it('reads a slice whose read ahead got no answer when it is shown', async () => {
    // Purpose: a read ahead that failed costs nothing more until the tab is shown, which reads it as before.
    const { db } = tickingDb();
    const [scene, tab] = [handRead<string>(), handRead<string>()];
    const store = storeOn(db);
    const stopScene = store.subscribe('scene', scene.reader, () => undefined);
    store.readAhead('tab', tab.reader);
    await tab.answer(0, null);
    store.readAhead('tab', tab.reader);
    expect(tab.calls).toHaveLength(1);
    const stopTab = store.subscribe('tab', tab.reader, () => undefined);
    expect(tab.calls).toHaveLength(2);
    stopTab();
    stopScene();
  });
});
