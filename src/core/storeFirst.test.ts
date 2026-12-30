// @vitest-environment jsdom
// The small reads that a change brings first (#2318, #2336; src/core/storeFirst.ts), on the campaign store, with reads the
// test answers by hand. A whole answer here is { place, ways, items }; the small read leaves out the ways and the items.
// Purpose, in plain words:
//   1. A change sends the small read at once, and its content shows before the whole read is sent. The whole read follows
//      after a random wait of 0.5 to 2 s when something else changed, never later than 3 s after the first change, however
//      many changes come.
//   2. No whole read is sent when only the clock changed; only what a move changes is read when only the place did. The
//      content is then complete: it goes to the device copy, and a change it covers sends nothing.
//   3. The ways of the old place never stand under the new one, also when an answer was read a change later.
//   4. What is taken back is gone with the small answer, and an older whole answer that comes late does not put it back.
//   5. The whole read goes at once, with no small one, where somebody waits: a wake, Try again, the person's own row, a
//      tap shown at once, a wait for a read, a write of this device.
//   6. A small answer ends no tap's prediction, counts as no read, and goes to no device copy by itself.
//   7. A refused small read empties the screen and the device copy, stops the waiting whole read, and drops one still out.
//   8. Sign-out, and a screen closed, stop a small read that is out and a whole one that waits.
//   9. A small read with no answer, or one that does not say what changed, changes no Error line: the whole read follows.
//      That holds too when a whole read, sent before the change, was still out and answers later: the page never rests on it.
//  10. A complete answer of the very tick of the small one on the screen takes that one's pieces, so a screen that reads
//      something beside such a piece reads it once for a change; an answer of a later tick takes none.
//  11. A read that somebody asks for (Try again, a return to the app) takes no pieces either, though nothing changed: what
//      the screen reads beside them is read again, as it may be that very read that failed.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { campaignStore, clearCampaignStores, TICK_SETTLE, type StoreAnswer, type StoreReader } from './campaignStore.ts';
import { RETURN_WINDOW } from './comingBack.ts';
import { registerStoreCopy,type StoreCopy } from './storeCopy.ts';
import { WHOLE_WAIT, type SmallAnswer } from './storeFirst.ts';
import { noteOwnRequest, OWN_WRITE_LATELY } from './ownWrites.ts';
import type { Db } from './supabase.ts';

interface Page {
  place: string;
  ways: string | null;
  items: string;
}
const page = (place: string, ways: string | null, items = 'rope'): Page => ({ place, ways, items });

let hears: ((payload: unknown) => void)[] = [];
const db = {
  channel: () => {
    const channel = { on: (_kind: string, _options: unknown, hear: (payload: unknown) => void) => (hears.push(hear), channel), subscribe: () => channel };
    return channel;
  },
  removeChannel: async () => 'ok',
} as unknown as Db;
/** The campaign's row ticks (or the person's own, `mine`), and the settle passes. */
function changed(tick: number, mine = false) {
  for (const hear of hears) hear({ new: { tick, user_id: mine ? 'sam' : null } });
  vi.advanceTimersByTime(TICK_SETTLE);
}

/** Reads the test answers, the oldest unanswered one of each kind first. */
function handReads() {
  const out = { whole: [] as ((a: StoreAnswer<Page>) => void)[], now: [] as ((a: SmallAnswer | 'refused' | null) => void)[], moved: [] as ((a: SmallAnswer | 'refused' | null) => void)[] };
  const sent = { whole: 0, now: 0, moved: 0 };
  const small = (kind: 'now' | 'moved') => () => ((sent[kind] += 1), new Promise<SmallAnswer | 'refused' | null>((done) => out[kind].push(done)));
  const reader: StoreReader<Page> = Object.assign(() => ((sent.whole += 1), new Promise<StoreAnswer<Page>>((done) => out.whole.push(done))), {
    first: {
      now: small('now'),
      moved: small('moved'),
      over: (whole: unknown, now: unknown, moved: { sent: unknown } | null, placeChanged: boolean) => {
        const place = now as string;
        const elsewhere = placeChanged || place !== (whole as Page).place;
        const value = { ...(whole as Page), place, ways: moved ? (moved.sent as string) : elsewhere ? null : (whole as Page).ways };
        return { value, kept: value, lacks: elsewhere && !moved };
      },
      keep: (shown: Page, value: Page) => void keeps.push([shown, value]),
    },
  });
  const settle = async () => {
    for (let i = 0; i < 6; i += 1) await Promise.resolve();
  };
  return {
    reader,
    sent,
    whole: async (value: Page | 'refused' | null, tick = 0) => (out.whole.shift()!(value === null || value === 'refused' ? value : { value, tick, kept: value }), settle()),
    now: async (place: string | 'refused' | null, tick = 0, { placeAt = 1, restAt = 1 }: { placeAt?: number | null; restAt?: number | null } = {}) =>
      (out.now.shift()!(place === null || place === 'refused' ? place : { tick, placeAt, restAt, sent: place }), settle()),
    moved: async (ways: string | null, tick = 0, { placeAt = 1, restAt = 1 } = {}) => (out.moved.shift()!(ways === null ? null : { tick, placeAt, restAt, sent: ways }), settle()),
  };
}

/** Each value that took pieces from the small answer on the screen: [that answer, the value]. */
let keeps: [Page, Page][] = [];
let random = 0.5;
let written: { value: unknown; tick: number }[] = [];
let dropped = 0;
beforeEach(() => {
  vi.useFakeTimers();
  [hears, keeps, random, written, dropped] = [[], [], 0.5, [], 0];
  vi.spyOn(Math, 'random').mockImplementation(() => random);
  registerStoreCopy({
    read: async () => [],
    write: async ({ value, tick }: { value: unknown; tick: number }) => void written.push({ value, tick }),
    dropCampaign: async () => void (dropped += 1),
  } as unknown as StoreCopy);
});
afterEach(() => {
  clearCampaignStores(db, null);
  registerStoreCopy(null as unknown as StoreCopy);
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/** The store with its Scene shown at the jetty, read whole at tick 1, and copied. */
async function atTheJetty() {
  const store = campaignStore(db, 'sam', 'reed');
  const read = handReads();
  const stop = store.subscribe('scene', read.reader, () => undefined);
  await read.whole(page('the jetty', 'to the wreck'), 1);
  await vi.advanceTimersByTimeAsync(5000);
  written = [];
  return { store, read, stop, shows: () => store.snapshot<Page>('scene').value };
}
const MIDDLE = (WHOLE_WAIT.least + WHOLE_WAIT.most) / 2;

describe('when the content was read (#2687)', () => {
  // Purpose: what a screen says is "as last seen" goes by the whole answer, by when its read was sent. A small answer over
  // it, and a whole read with no answer, leave the time as it was: the items under them are still the old ones.
  it('is when the whole answer was asked for, and a small answer or no answer leaves it', async () => {
    const { store, read } = await atTheJetty();
    const first = store.readAt('scene');
    expect(first).toBe(Date.now() - 5000);
    changed(2);
    await read.now('the cove', 2, { placeAt: 2, restAt: 2 });
    expect(store.readAt('scene')).toBe(first);
    await vi.advanceTimersByTimeAsync(MIDDLE);
    await read.whole(null);
    expect(store.readAt('scene')).toBe(first);
    store.refresh('scene');
    const asked = Date.now();
    await vi.advanceTimersByTimeAsync(40);
    await read.whole(page('the cove', 'to the jetty'), 2);
    expect(store.readAt('scene')).toBe(asked);
  });

  // Purpose: when only the clock changed, the small answer makes the content whole again, so it is as new as that answer.
  it('is when the small read was sent, where that one made the content whole', async () => {
    const { store, read } = await atTheJetty();
    changed(2);
    const asked = Date.now();
    await vi.advanceTimersByTimeAsync(40);
    await read.now('the jetty', 2);
    expect(store.readAt('scene')).toBe(asked);
  });

  // Purpose: a small read that hangs while a whole one is asked for and answered comes in late. The items are that whole
  // answer's, so the content does not become older again, and "as last seen" does not stay.
  it('never goes back when a small read sent before the whole one answers after it', async () => {
    const { store, read } = await atTheJetty();
    changed(2);
    await vi.advanceTimersByTimeAsync(300);
    store.refresh('scene');
    const asked = Date.now();
    await vi.advanceTimersByTimeAsync(40);
    await read.whole(page('the jetty', 'to the wreck'), 2);
    await read.now('the jetty', 3);
    expect(store.readAt('scene')).toBe(asked);
    changed(3);
    expect(read.sent).toEqual({ whole: 2, now: 1, moved: 0 });
  });
});

describe('a change brings the small read first (#2318)', () => {
  // Purpose 1.
  it('shows the small answer before the whole read is sent, and sends that one after the random wait', async () => {
    const { read, shows } = await atTheJetty();
    changed(2);
    expect(read.sent).toEqual({ whole: 1, now: 1, moved: 0 });
    await read.now('the cove', 2, { placeAt: 2, restAt: 2 });
    expect(shows()).toEqual(page('the cove', null));
    vi.advanceTimersByTime(MIDDLE - 1);
    expect(read.sent.whole).toBe(1);
    vi.advanceTimersByTime(1);
    expect(read.sent.whole).toBe(2);
    await read.whole(page('the cove', 'to the jetty', 'rope and lamp'), 2);
    expect(shows()).toEqual(page('the cove', 'to the jetty', 'rope and lamp'));
    vi.advanceTimersByTime(60_000);
    expect(read.sent).toEqual({ whole: 2, now: 1, moved: 0 });
  });

  // Purpose 1: the ends of the random wait, so that seven devices do not ask together.
  it.each([
    [0, WHOLE_WAIT.least],
    [0.999999, WHOLE_WAIT.most],
  ])('waits by the random part %s', async (part, wait) => {
    const { read } = await atTheJetty();
    random = part;
    changed(2);
    await read.now('the cove', 2, { restAt: 2 });
    vi.advanceTimersByTime(wait - 5);
    expect(read.sent.whole).toBe(1);
    vi.advanceTimersByTime(10);
    expect(read.sent.whole).toBe(2);
  });

  // Purpose 1.
  it('is not pushed past 3 s after the first change by more changes, nor by a slow small read', async () => {
    const { read } = await atTheJetty();
    random = 0.999999;
    changed(2);
    vi.advanceTimersByTime(1500);
    changed(3);
    expect(read.sent.now).toBe(1);
    await read.now('the cove', 2, { restAt: 2 });
    // The change heard meanwhile sends one more small read.
    expect(read.sent.now).toBe(2);
    await read.now('the mill', 3, { restAt: 3 });
    vi.advanceTimersByTime(WHOLE_WAIT.fromFirstChange - 1500 - TICK_SETTLE + 1);
    expect(read.sent.whole).toBe(2);
  });

  // Purpose 6: a prediction made while the small read is out stands over its answer, and the whole read then goes at once.
  it("ends no tap's prediction, counts as no read and is not copied", async () => {
    const { store, read, shows } = await atTheJetty();
    const [sent, answered] = [store.readsSent(), store.answeredSeq('scene')];
    changed(2);
    const held = store.predict('scene', (value) => ({ ...(value as Page), items: 'rope, one used' }));
    held.keep();
    await read.now('the cove', 2, { restAt: 2 });
    expect(shows()).toEqual(page('the cove', null, 'rope, one used'));
    expect(store.answeredSeq('scene')).toBe(answered);
    expect(store.readsSent()).toBe(sent + 1);
    expect(read.sent.whole).toBe(2);
    await vi.advanceTimersByTimeAsync(5000);
    expect(written).toEqual([]);
    await read.whole(page('the cove', 'to the jetty', 'less rope'), 2);
    expect(shows()).toEqual(page('the cove', 'to the jetty', 'less rope'));
  });

  // Purpose 5.
  it.each([
    ['a wake', () => window.dispatchEvent(new Event('focus'))],
    ['Try again', (store: ReturnType<typeof campaignStore>) => store.refresh('scene')],
    ["the person's own row", () => changed(9, true)],
    ['a tap shown at once', (store: ReturnType<typeof campaignStore>) => (store.predict('scene', (v) => v), changed(2))],
    ['a wait for a read', (store: ReturnType<typeof campaignStore>) => (void store.afterRead('scene'), changed(2))],
    ['a write of this device', () => (noteOwnRequest('mine'), changed(2))],
  ])('reads the whole at once for %s', async (_what, does) => {
    vi.advanceTimersByTime(OWN_WRITE_LATELY * 2);
    const { store, read } = await atTheJetty();
    does(store);
    expect(read.sent).toEqual({ whole: 2, now: 0, moved: 0 });
  });

  // Purpose 5: each of those ends the wait of a whole read that a change asked for.
  it('sends one whole read, not two, when Try again comes while one waits', async () => {
    const { store, read } = await atTheJetty();
    changed(2);
    await read.now('the cove', 2, { restAt: 2 });
    store.refresh('scene');
    expect(read.sent.whole).toBe(2);
    await read.whole(page('the cove', 'to the jetty'), 2);
    vi.advanceTimersByTime(60_000);
    expect(read.sent.whole).toBe(2);
  });

  // Purpose 9.
  it('changes nothing when the small read gets no answer: the whole read follows and tells', async () => {
    const { store, read, shows } = await atTheJetty();
    changed(2);
    await read.now(null);
    expect(store.snapshot('scene')).toMatchObject({ status: 'read', failed: false });
    expect(shows()).toEqual(page('the jetty', 'to the wreck'));
    vi.advanceTimersByTime(MIDDLE);
    expect(read.sent.whole).toBe(2);
    await read.whole(null);
    expect(store.snapshot('scene').failed).toBe(true);
  });
  it('does not rest on a whole answer older than a change whose small read got no answer', async () => {
    const { store, read, shows } = await atTheJetty();
    store.refresh('scene');
    changed(2);
    expect(read.sent).toEqual({ whole: 2, now: 1, moved: 0 });
    await read.now(null);
    await read.whole(page('the jetty', 'to the wreck'), 1);
    vi.advanceTimersByTime(60_000);
    expect(read.sent).toEqual({ whole: 3, now: 1, moved: 0 });
    await read.whole(page('the cove', 'to the jetty'), 2);
    expect(shows()).toEqual(page('the cove', 'to the jetty'));
    vi.advanceTimersByTime(60_000);
    expect(read.sent).toEqual({ whole: 3, now: 1, moved: 0 });
  });
  it('waits for a small read that is still out when an older whole answer comes', async () => {
    const { store, read, shows } = await atTheJetty();
    store.refresh('scene');
    changed(2);
    await read.whole(page('the jetty', 'to the wreck'), 1);
    await read.now('the jetty', 2);
    expect(shows()).toEqual(page('the jetty', 'to the wreck'));
    vi.advanceTimersByTime(60_000);
    expect(read.sent).toEqual({ whole: 2, now: 1, moved: 0 });
  });
  it('still sends the whole read after a small answer that does not say what changed', async () => {
    const { read } = await atTheJetty();
    changed(2);
    await read.now('the jetty', 2, { placeAt: null, restAt: null });
    vi.advanceTimersByTime(MIDDLE);
    expect(read.sent.whole).toBe(2);
  });
});

describe('what is taken back stays away (#2318; hard rule 5)', () => {
  // Purpose 4. A whole read was sent before the GM took the place back; the small one after it answers first.
  it('keeps the newer small answer over an older whole answer that comes late, and reads the whole again', async () => {
    const { store, read, shows } = await atTheJetty();
    store.refresh('scene');
    changed(3);
    await read.now('nowhere', 3, { placeAt: 3, restAt: 3 });
    expect(shows()).toEqual(page('nowhere', null));
    await read.whole(page('the jetty', 'to the wreck', 'rope and lamp'), 2);
    expect(shows()).toEqual(page('nowhere', null, 'rope and lamp'));
    await vi.advanceTimersByTimeAsync(MIDDLE);
    expect(written).toEqual([]);
    expect(read.sent.whole).toBe(3);
    await read.whole(page('nowhere', 'none', 'rope and lamp'), 3);
    expect(shows()).toEqual(page('nowhere', 'none', 'rope and lamp'));
  });

  // Purpose 4: and an older small answer does not go over a newer whole one.
  it('drops a small answer that is older than the whole one', async () => {
    const { store, read, shows } = await atTheJetty();
    changed(2);
    store.refresh('scene');
    await read.whole(page('nowhere', 'none'), 3);
    await read.now('the cove', 2, { placeAt: 2, restAt: 2 });
    expect(shows()).toEqual(page('nowhere', 'none'));
    vi.advanceTimersByTime(60_000);
    expect(read.sent).toEqual({ whole: 2, now: 1, moved: 0 });
  });

  // Purpose 7.
  it('empties the screen and the device copy when the small read is refused, and sends no waiting whole read', async () => {
    const { store, read } = await atTheJetty();
    changed(2);
    await read.now('the cove', 2, { restAt: 2 });
    changed(3);
    await read.now('refused');
    expect(store.snapshot('scene')).toEqual({ status: 'refused', value: null, failed: false });
    expect(dropped).toBe(1);
    vi.advanceTimersByTime(60_000);
    expect(read.sent.whole).toBe(1);
  });
  it('drops a whole answer that was sent before the refusal, and tells who waits for it', async () => {
    const { store, read } = await atTheJetty();
    changed(2);
    store.refresh('scene');
    const waited = store.afterRead('scene', { after: 0 });
    await read.now('refused');
    expect((await waited)?.answer).toBe('refused');
    await read.whole(page('the jetty', 'to the wreck'), 1);
    expect(store.snapshot('scene')).toEqual({ status: 'refused', value: null, failed: false });
    await vi.advanceTimersByTimeAsync(5000);
    expect(written).toEqual([]);
  });

  // Purpose 8.
  it('shows nothing after a sign-out, and sends no waiting whole read', async () => {
    const { store, read } = await atTheJetty();
    changed(2);
    clearCampaignStores(db, null);
    await read.now('the cove', 2, { restAt: 2 });
    expect(store.snapshot('scene').status).toBe('unread');
    vi.advanceTimersByTime(60_000);
    expect(read.sent.whole).toBe(1);
  });
  it('sends no waiting whole read after a sign-out or a screen closed, and a screen shown again reads the whole', async () => {
    const { store, read, stop } = await atTheJetty();
    changed(2);
    await read.now('the cove', 2, { restAt: 2 });
    stop();
    vi.advanceTimersByTime(60_000);
    expect(read.sent.whole).toBe(1);
    const again = store.subscribe('scene', read.reader, () => undefined);
    expect(read.sent).toEqual({ whole: 2, now: 1, moved: 0 });
    await read.whole(page('the cove', 'to the jetty'), 2);
    changed(3);
    await read.now('the mill', 3, { restAt: 3 });
    clearCampaignStores(db, null);
    vi.advanceTimersByTime(60_000);
    expect(read.sent.whole).toBe(2);
    again();
  });
});

describe('no whole read when nothing in it changed (#2336)', () => {
  // Purpose 2: a turn.
  it('sends nothing more when only the clock changed, and keeps the complete answer on the device', async () => {
    const { store, read, shows } = await atTheJetty();
    changed(2);
    await read.now('the jetty', 2);
    expect(shows()).toEqual(page('the jetty', 'to the wreck'));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(read.sent).toEqual({ whole: 1, now: 1, moved: 0 });
    expect(written).toEqual([{ value: page('the jetty', 'to the wreck'), tick: 2 }]);
    changed(2);
    expect(read.sent.now).toBe(1);
    expect(store.snapshot('scene').failed).toBe(false);
  });

  // Purposes 2 and 3: a move.
  it('reads only what a move changes, and shows no ways until then', async () => {
    const { read, shows } = await atTheJetty();
    changed(2);
    await read.now('the cove', 2, { placeAt: 2 });
    expect(shows()).toEqual(page('the cove', null));
    expect(read.sent).toEqual({ whole: 1, now: 1, moved: 1 });
    await read.moved('to the jetty', 2, { placeAt: 2 });
    expect(shows()).toEqual(page('the cove', 'to the jetty'));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(read.sent).toEqual({ whole: 1, now: 1, moved: 1 });
    expect(written).toEqual([{ value: page('the cove', 'to the jetty'), tick: 2 }]);
    // The next turn takes the new content as its ground.
    changed(3);
    await read.now('the cove', 3, { placeAt: 2 });
    expect(shows()).toEqual(page('the cove', 'to the jetty'));
    expect(read.sent).toEqual({ whole: 1, now: 2, moved: 1 });
  });

  // Purposes 2 and 3: a second move before the ways of the first are read. The answer holds the second place's ways, and
  // the page still shows the first place: they do not stand under it, though no tick is heard for the second move.
  it('does not show the ways of a place the page does not show yet', async () => {
    const { read, shows } = await atTheJetty();
    changed(2);
    await read.now('the cove', 2, { placeAt: 2 });
    await read.moved('to the cove', 3, { placeAt: 3 });
    expect(shows()).toEqual(page('the cove', null));
    expect(read.sent).toEqual({ whole: 1, now: 2, moved: 1 });
    await read.now('the mill', 3, { placeAt: 3 });
    expect(shows()).toEqual(page('the mill', 'to the cove'));
    vi.advanceTimersByTime(60_000);
    expect(read.sent).toEqual({ whole: 1, now: 2, moved: 1 });
  });

  // Purposes 2 and 3: the page shows another place, though the numbers say that none changed: the ways are read, and an
  // answer without them is not taken for a complete one.
  it('reads the ways when they are missing, whatever the numbers say', async () => {
    const { read, shows } = await atTheJetty();
    changed(2);
    await read.now('the cove', 2);
    expect(read.sent).toEqual({ whole: 1, now: 1, moved: 1 });
    await vi.advanceTimersByTimeAsync(5000);
    expect(written).toEqual([]);
    await read.moved('to the jetty', 2);
    expect(shows()).toEqual(page('the cove', 'to the jetty'));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(read.sent).toEqual({ whole: 1, now: 1, moved: 1 });
  });

  // Purpose 10.
  it('hands on the pieces of the small answer to the complete one of the same tick, and to no later one', async () => {
    const { read, shows } = await atTheJetty();
    changed(2);
    await read.now('the cove', 2, { placeAt: 2 });
    const small = shows();
    await read.moved('to the jetty', 2, { placeAt: 2 });
    expect(keeps).toHaveLength(1);
    expect(keeps[0]![0]).toBe(small);
    expect(keeps[0]![1]).toBe(shows());
    changed(3);
    await read.now('the cove', 3, { placeAt: 2, restAt: 3 });
    const next = shows();
    vi.advanceTimersByTime(MIDDLE);
    await read.whole(page('the cove', 'to the jetty', 'rope and lamp'), 3);
    expect(keeps).toHaveLength(2);
    expect(keeps[1]![0]).toBe(next);
    changed(4);
    await read.now('the cove', 4, { placeAt: 2, restAt: 4 });
    vi.advanceTimersByTime(MIDDLE);
    await read.whole(page('the mill', 'to the cove'), 5);
    expect(keeps).toHaveLength(2);
  });

  // Purpose 11: before the whole answer came, after it, and after a complete answer with no whole read.
  it.each(['Try again', 'the return to the app'])('takes no piece of the small answer for a read asked by %s', async (what) => {
    const { store, read } = await atTheJetty();
    const ask = () => {
      if (what === 'Try again') return store.refresh('scene');
      // Two returns this near each other would count as one (comingBack.ts).
      vi.advanceTimersByTime(RETURN_WINDOW);
      document.dispatchEvent(new Event('visibilitychange'));
    };
    changed(2);
    await read.now('the cove', 2, { placeAt: 2, restAt: 2 });
    ask();
    await read.whole(page('the cove', 'to the jetty'), 2);
    expect(keeps).toEqual([]);
    changed(3);
    await read.now('the mill', 3, { placeAt: 3, restAt: 3 });
    vi.advanceTimersByTime(MIDDLE);
    await read.whole(page('the mill', 'to the cove'), 3);
    expect(keeps).toHaveLength(1);
    ask();
    await read.whole(page('the mill', 'to the cove'), 3);
    expect(keeps).toHaveLength(1);
    changed(4);
    await read.now('the mill', 4, { placeAt: 3, restAt: 3 });
    expect(keeps).toHaveLength(2);
    ask();
    await read.whole(page('the mill', 'to the cove'), 4);
    expect(keeps).toHaveLength(2);
  });

  // Purpose 2: the clock moving on between the two reads changes neither.
  it('takes the ways that were read after a turn', async () => {
    const { read, shows } = await atTheJetty();
    changed(2);
    await read.now('the cove', 2, { placeAt: 2 });
    await read.moved('to the jetty', 3, { placeAt: 2 });
    expect(shows()).toEqual(page('the cove', 'to the jetty'));
  });

  // Purpose 2: a change of the rest and then a turn: the turn's answer alone must not end the wait for the whole read.
  it('still reads the whole when something else changed before a turn', async () => {
    const { read } = await atTheJetty();
    changed(2);
    await read.now('the jetty', 2, { restAt: 2 });
    changed(3);
    await read.now('the jetty', 3, { restAt: 2 });
    vi.advanceTimersByTime(MIDDLE);
    expect(read.sent).toEqual({ whole: 2, now: 2, moved: 0 });
  });

  // Purpose 9.
  it('reads the whole when what a move changes gets no answer', async () => {
    const { read, shows } = await atTheJetty();
    changed(2);
    await read.now('the cove', 2, { placeAt: 2 });
    await read.moved(null);
    expect(shows()).toEqual(page('the cove', null));
    vi.advanceTimersByTime(MIDDLE);
    expect(read.sent.whole).toBe(2);
  });

  // Purpose 5: somebody waits for a read by the time the small answer is in: it is not left waiting.
  it('reads the whole at once when a wait began while the small read was out', async () => {
    const { store, read } = await atTheJetty();
    changed(2);
    const waited = store.afterRead('scene');
    await read.now('the jetty', 2);
    expect(read.sent.whole).toBe(2);
    await read.whole(page('the jetty', 'to the wreck'), 2);
    expect((await waited)?.answer).toMatchObject({ tick: 2 });
  });
});
