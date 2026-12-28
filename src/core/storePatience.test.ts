// @vitest-environment jsdom
// A screen of the campaign store that lets another character's changes wait reads once for many of them (#2328). Seen on
// the test project, 27 Dec 2026: every device on the Player, Pack and Magic tabs read the whole Scene for each tap of
// any other player, and the database stopped the reads. Purpose, in plain words:
//   1. [the most important one] A change that no line explains is read at once, also in the same moment as one that may
//      wait: what the GM hides makes a change with no line for the player, and must not stay longer than it did.
//   2. The same when the line comes late, belongs to another change, or two changes were made at the same instant.
//   3. Changes that lines explain, and that may wait, are read once for all, 20 to 40 s after the first of them; more of
//      them do not move that read.
//   4. A line that may not wait, one with no request, or a screen that lets nothing wait: at once.
//   5. The read is made at once, and only once, when the screen stops letting changes wait, on Try again, on the return
//      to the app, on a change that may not wait, and on a late line that may not wait.
//   6. A screen closed or cleared (sign-out) sends no waiting read; a hidden one reads on its return.
//   7. After a read with no answer, or with a tap of this device's shown at once, the next change is read at once.
//   8. On a screen with small reads (#2318), a change that may wait sends no small read either, and the read that ends the
//      wait is one whole read. A change that no line explains, heard while one waits, sends the small read at once, and
//      the whole one follows it, so the changes that waited come with it and no second read is left.
//   9. A change that waits is still read when a small read, sent before it, answers with what was before it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { campaignStore, clearCampaignStores, TICK_SETTLE, type StoreAnswer, type StoreReader } from './campaignStore.ts';
import { watchLog } from './events.ts';
import type { MayWait } from './heardChanges.ts';
import { OTHERS_WAIT } from './storeAskAgain.ts';
import type { SmallAnswer } from './storeFirst.ts';
import type { Db } from './supabase.ts';

type Hear = (payload: unknown) => void;
let hears: { table: string; hear: Hear }[] = [];
const db = {
  channel: () => {
    const channel = {
      on: (_kind: string, options: { table: string }, hear: Hear) => (hears.push({ table: options.table, hear }), channel),
      subscribe: () => channel,
    };
    return channel;
  },
  removeChannel: async () => 'ok',
} as unknown as Db;
const tell = (table: string, payload: unknown) => {
  for (const heard of hears.filter((h) => h.table === table)) heard.hear(payload);
};
/** The campaign's row ticks, for a change committed at `at`. */
const tick = (number: number, at: string) => tell('campaign_ticks', { new: { tick: number, user_id: null }, commit_timestamp: at });
/** A line of the log of the change committed at `at`; `what` "wield" is the one that may wait. */
const line = (at: string, what = 'wield', request: string | null = `request ${at}`) =>
  tell('events', { new: { id: crypto.randomUUID(), type: what, request_id: request }, commit_timestamp: at });
const settle = () => vi.advanceTimersByTime(TICK_SETTLE);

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

const WIELDS: MayWait = (heard) => heard.type === 'wield';
/** The whole wait when the random part is in its middle. */
const WAIT = OTHERS_WAIT * 1.5;
let random = 0.5;
let hidden = false;
beforeEach(() => {
  vi.useFakeTimers();
  [hears, random, hidden] = [[], 0.5, false];
  vi.spyOn(Math, 'random').mockImplementation(() => random);
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => (hidden ? 'hidden' : 'visible'));
});
afterEach(() => {
  clearCampaignStores(db, null);
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/** The store with its Scene read at tick 1, the log listened to, and wields let wait. */
async function patient() {
  const store = campaignStore(db, 'sam', 'reed');
  const read = handRead();
  watchLog(db, 'reed', () => undefined);
  const stop = store.subscribe('scene', read.reader, () => undefined);
  store.letWait('scene', WIELDS);
  await read.answer({ value: 'the jetty', tick: 1 });
  return { store, read, stop };
}

describe('a screen with small reads (#2318)', () => {
  /** As `patient`, with a small read that the test answers: what it holds is its text. */
  async function patientWithSmall() {
    const store = campaignStore(db, 'sam', 'reed');
    const read = handRead();
    const small: ((answer: SmallAnswer) => void)[] = [];
    let smallSent = 0;
    const reader: StoreReader<string> = Object.assign(read.reader, {
      first: {
        now: () => ((smallSent += 1), new Promise<SmallAnswer>((done) => small.push(done))),
        moved: () => Promise.resolve(null),
        over: (_whole: unknown, now: unknown) => ({ value: now as string, kept: now, lacks: false }),
        keep: () => undefined,
      },
    });
    watchLog(db, 'reed', () => undefined);
    store.subscribe('scene', reader, () => undefined);
    store.letWait('scene', WIELDS);
    await read.answer({ value: 'the jetty', tick: 1, kept: 'the jetty' });
    const answerSmall = async (tick: number, restAt: number, sent: string) => {
      small.shift()!({ tick, placeAt: 1, restAt, sent });
      for (let i = 0; i < 6; i += 1) await Promise.resolve();
    };
    return { store, read, answerSmall, sent: () => ({ whole: read.sent(), small: smallSent }) };
  }

  // Purpose 8.
  it('sends nothing for a change that may wait, and one whole read at the end of the wait', async () => {
    const { read, sent } = await patientWithSmall();
    line('a');
    tick(2, 'a');
    settle();
    expect(sent()).toEqual({ whole: 1, small: 0 });
    vi.advanceTimersByTime(WAIT);
    expect(sent()).toEqual({ whole: 2, small: 0 });
    await read.answer({ value: 'the jetty, a spear', tick: 2, kept: 'the jetty, a spear' });
    vi.advanceTimersByTime(WAIT * 3);
    expect(sent()).toEqual({ whole: 2, small: 0 });
  });

  // Purpose 8 (hard rule 5): the hide shows with the small answer.
  it('sends the small read at once for a hide with no line while a wield waits, and one whole read after it', async () => {
    const { store, read, answerSmall, sent } = await patientWithSmall();
    line('a');
    tick(2, 'a');
    settle();
    tick(3, 'b');
    settle();
    expect(sent()).toEqual({ whole: 1, small: 1 });
    await answerSmall(3, 3, 'the jetty, a row hidden');
    expect(store.snapshot('scene').value).toBe('the jetty, a row hidden');
    vi.advanceTimersByTime(3000);
    expect(sent()).toEqual({ whole: 2, small: 1 });
    await read.answer({ value: 'the jetty, a spear', tick: 3, kept: 'the jetty, a spear' });
    vi.advanceTimersByTime(WAIT * 3);
    expect(sent()).toEqual({ whole: 2, small: 1 });
  });

  // Purpose 9.
  it('still reads a change that waits when a small read sent before it answers', async () => {
    const { store, read, answerSmall, sent } = await patientWithSmall();
    tick(2, 'a');
    settle();
    line('a');
    line('b');
    tick(3, 'b');
    settle();
    expect(sent()).toEqual({ whole: 1, small: 1 });
    await answerSmall(2, 1, 'the jetty');
    vi.advanceTimersByTime(WAIT);
    expect(sent()).toEqual({ whole: 2, small: 1 });
    await read.answer({ value: 'the jetty, a spear', tick: 3, kept: 'the jetty, a spear' });
    expect(store.snapshot('scene').value).toBe('the jetty, a spear');
    vi.advanceTimersByTime(WAIT * 3);
    expect(sent()).toEqual({ whole: 2, small: 1 });
  });
});

describe('nothing unexplained waits (#2328, hard rule 5)', () => {
  // Purpose 1.
  it('reads at once for a hide with no line in the same moment as a wield that may wait', async () => {
    const { read } = await patient();
    tick(2, 'a');
    line('a');
    tick(3, 'b');
    settle();
    expect(read.sent()).toBe(2);
  });

  // Purpose 1: the hide alone, and the hide heard while a wield already waits.
  it('reads at once for a hide with no line, alone or while a wield waits', async () => {
    const { read } = await patient();
    tick(2, 'a');
    settle();
    expect(read.sent()).toBe(2);
    await read.answer({ value: 'the cove', tick: 2 });
    line('b');
    tick(3, 'b');
    settle();
    expect(read.sent()).toBe(2);
    tick(4, 'c');
    settle();
    expect(read.sent()).toBe(3);
  });

  // Purpose 2: one line stands for its own change only, though there are as many lines as ticks.
  it('reads at once when the lines belong to other changes than the ticks', async () => {
    const { read } = await patient();
    line('of an older change');
    line('b');
    tick(2, 'a');
    tick(3, 'b');
    settle();
    expect(read.sent()).toBe(2);
  });

  // Purpose 2.
  it('reads at once when a tick was not heard, or carries no time', async () => {
    const { read } = await patient();
    line('b');
    tick(3, 'b');
    settle();
    expect(read.sent()).toBe(2);
    await read.answer({ value: 'the cove', tick: 3 });
    tell('campaign_ticks', { new: { tick: 4, user_id: null } });
    line('c');
    settle();
    expect(read.sent()).toBe(3);
  });

  // Purpose 2: two changes at one instant need two requests among their lines.
  it('counts the requests of two changes committed at the same instant', async () => {
    const { read } = await patient();
    tick(2, 'a');
    tick(3, 'a');
    line('a', 'wield', 'first');
    line('a', 'wield', 'first');
    settle();
    expect(read.sent()).toBe(2);
    await read.answer({ value: 'the cove', tick: 3 });
    tick(4, 'b');
    tick(5, 'b');
    line('b', 'wield', 'first');
    line('b', 'wield', 'second');
    settle();
    expect(read.sent()).toBe(2);
  });

  // Purpose 4.
  it("reads at once for a person's own row, a line that may not wait, and one with no request", async () => {
    const { read } = await patient();
    tell('campaign_ticks', { new: { tick: 9, user_id: 'sam' }, commit_timestamp: 'z' });
    settle();
    expect(read.sent()).toBe(2);
    await read.answer({ value: 'the cove', tick: 1 });
    tick(2, 'a');
    line('a', 'a gift');
    settle();
    expect(read.sent()).toBe(3);
    await read.answer({ value: 'the cove', tick: 2 });
    tick(3, 'b');
    line('b', 'wield', null);
    settle();
    expect(read.sent()).toBe(4);
  });
});

describe('one read for many changes that may wait (#2328)', () => {
  // Purpose 3.
  it('reads once, a while after the first of them, and later ones do not move it', async () => {
    const { store, read } = await patient();
    for (let i = 0; i < 6; i += 1) {
      line(`change ${i}`);
      tick(2 + i, `change ${i}`);
      vi.advanceTimersByTime(1000);
    }
    expect(read.sent()).toBe(1);
    vi.advanceTimersByTime(WAIT - 6000 + TICK_SETTLE - 1);
    expect(read.sent()).toBe(1);
    vi.advanceTimersByTime(1);
    expect(read.sent()).toBe(2);
    await read.answer({ value: 'the cove', tick: 7 });
    expect(store.snapshot('scene').value).toBe('the cove');
    vi.advanceTimersByTime(10 * WAIT);
    expect(read.sent()).toBe(2);
  });

  // Purpose 3: the wait's two ends.
  it.each([
    [0, 20_000],
    [1, 40_000],
  ])('waits from 20 to 40 s (random part %d: %d ms)', async (part, wait) => {
    const { read } = await patient();
    random = part;
    tick(2, 'a');
    line('a');
    settle();
    vi.advanceTimersByTime(wait - 1);
    expect(read.sent()).toBe(1);
    vi.advanceTimersByTime(1);
    expect(read.sent()).toBe(2);
  });

  // Purpose 4: as before on a screen that lets nothing wait.
  it('reads each change at once on a screen that lets nothing wait', async () => {
    const { store, read } = await patient();
    store.letWait('scene', null);
    await Promise.resolve();
    expect(read.sent()).toBe(1);
    tick(2, 'a');
    line('a');
    settle();
    expect(read.sent()).toBe(2);
  });
});

/** The store with one wield that waits. */
async function waiting() {
  const all = await patient();
  tick(2, 'a');
  line('a');
  settle();
  expect(all.read.sent()).toBe(1);
  return all;
}

describe('what ends the wait (#2328)', () => {
  // Purpose 5.
  it.each([
    ['the screen lets nothing wait any more', (store: ReturnType<typeof campaignStore>) => store.letWait('scene', null)],
    ['Try again', (store: ReturnType<typeof campaignStore>) => store.refresh('scene')],
    ['the return to the app', () => void document.dispatchEvent(new Event('visibilitychange'))],
    ['a late line of the same change that may not wait', () => line('a', 'a gift', 'request a')],
    ['a change that may not wait', () => (tick(3, 'b'), line('b', 'a gift'), settle())],
  ])('reads at once, and once, on %s', async (_what, ends) => {
    const { store, read } = await waiting();
    ends(store);
    await Promise.resolve();
    expect(read.sent()).toBe(2);
    await read.answer({ value: 'the cove', tick: 3 });
    vi.advanceTimersByTime(10 * WAIT);
    expect(read.sent()).toBe(2);
  });

  // Purpose 5: an older tick heard again (two channels, on a return) does not hide the newest change that waits.
  it('still reads at once for a late line of the newest change, after an older tick is heard again', async () => {
    const { read } = await waiting();
    tick(3, 'b');
    line('b');
    settle();
    tick(2, 'a');
    settle();
    expect(read.sent()).toBe(1);
    line('b', 'a gift', 'request b');
    expect(read.sent()).toBe(2);
  });

  // Purpose 6.
  it('sends nothing after the screen closes or the store is cleared', async () => {
    const closed = await waiting();
    // The part that lets it wait may close a moment before the last one that shows it.
    closed.store.letWait('scene', null);
    closed.stop();
    await Promise.resolve();
    vi.advanceTimersByTime(10 * WAIT);
    expect(closed.read.sent()).toBe(1);
    clearCampaignStores(db, null);
    hears = [];
    const cleared = await waiting();
    cleared.store.clear();
    vi.advanceTimersByTime(10 * WAIT);
    expect(cleared.read.sent()).toBe(1);
  });

  // Purpose 6.
  it('asks nothing while hidden, and reads on the return', async () => {
    const { read } = await waiting();
    hidden = true;
    vi.advanceTimersByTime(10 * WAIT);
    expect(read.sent()).toBe(1);
    hidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
    expect(read.sent()).toBe(2);
  });

  // Purpose 7.
  it('reads the next change at once after no answer, and while a tap of this device shows', async () => {
    const { store, read } = await waiting();
    store.refresh('scene');
    await read.answer(null);
    tick(3, 'b');
    line('b');
    settle();
    expect(read.sent()).toBe(3);
    await read.answer({ value: 'the cove', tick: 3 });
    const held = store.predict('scene', (value) => value);
    tick(4, 'c');
    line('c');
    settle();
    expect(read.sent()).toBe(4);
    held.drop();
  });
});
