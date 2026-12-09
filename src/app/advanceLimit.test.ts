// @vitest-environment jsdom
// Review B1 of the device copy loop (PR 908): the GM's main advance (`time.advance`) runs as a tap shown at once, under
// the queue's 10 s limit. Its travel read, `advance_clock` and `apply_camps` must not be cut in two by that limit. On a
// stand-in database whose calls the test answers by hand; the campaign and the camp are invented for the test.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { campaignStore, clearCampaignStores, type StoreAnswer, type StoreReader } from '../core/campaignStore.ts';
import { lastWentBack, registerStoreMapping, TAP_LIMIT, waitingSince } from '../core/commandQueue.ts';
import { createRegistry, runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { advanceTime, clockKey, type AdvanceChange, type Clock, type TravelDayStart } from '../modules/expedition/play.ts';

const CAMPAIGN = 'camp-heron';
const wren: CurrentUser = { id: 'wren', roles: { [CAMPAIGN]: 'gm' } };
const CLOCK: Clock = { id: 'clock-heron', campaignId: CAMPAIGN, seconds: 600, version: 4 };
const MOVED = { id: CLOCK.id, campaign_id: CAMPAIGN, seconds: 1200, version: 5 };

type Answer = { data: unknown; error: { code?: string; message: string } | null };
interface Call {
  name: string;
  signal: AbortSignal | null;
  answer: (answer: Answer) => Promise<void>;
}

/** Lets every answer already given run its course. */
async function flush() {
  for (let i = 0; i < 30; i += 1) await Promise.resolve();
}

/** A stand-in database whose rpc calls the test answers by hand (no tick channel is opened by these tests). */
function standIn() {
  const calls: Call[] = [];
  const db = {
    channel: () => {
      const channel = { on: () => channel, subscribe: () => channel };
      return channel;
    },
    removeChannel: async () => 'ok',
    rpc: (name: string) => {
      let resolve: (answer: Answer) => void = () => undefined;
      const answered = new Promise<Answer>((done) => (resolve = done));
      const call: Call = { name, signal: null, answer: async (answer) => (resolve(answer), await flush()) };
      calls.push(call);
      const builder = {
        setHeader: () => builder,
        abortSignal: (signal: AbortSignal) => ((call.signal = signal), builder),
        then: <A, B>(onDone?: (value: Answer) => A, onFail?: (reason: unknown) => B) => answered.then(onDone, onFail),
      };
      return builder;
    },
  } as unknown as Db;
  return { db, calls };
}

/** The clock's slice: a number (the seconds), read by a function the test answers by hand. */
function handRead() {
  const calls: ((answer: StoreAnswer<number>) => void)[] = [];
  const reader: StoreReader<number> = () => new Promise((done) => calls.push(done));
  return { reader, calls, answer: async (i: number, answer: StoreAnswer<number>) => (calls[i]!(answer), await flush()) };
}

const registry = createRegistry();
registry.register(advanceTime as never);

let unregister: () => void = () => undefined;
let seen: Db[] = [];
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  unregister = registerStoreMapping({
    slices: (change) => (change.kind === 'time.advance' ? [{ screen: 'clock', apply: () => (change.payload as AdvanceChange).to }] : []),
    version: () => null,
  });
});
afterEach(() => {
  unregister();
  for (const db of seen) clearCampaignStores(db, null);
  seen = [];
  vi.useRealTimers();
});

/** The GM's device, its store showing the clock's slice. */
async function device() {
  const stand = standIn();
  seen.push(stand.db);
  const read = handRead();
  const store = campaignStore(stand.db, wren.id, CAMPAIGN);
  const stop = store.subscribe('clock', read.reader, () => undefined);
  await read.answer(0, { value: CLOCK.seconds, tick: 1 });
  return { ...stand, read, store, stop };
}

const advance = (db: Db, extra: { camps?: string[]; days?: TravelDayStart[] | Promise<TravelDayStart[]> } = {}) =>
  runCommand(registry, db, wren, advanceTime, { campaignId: CAMPAIGN, clock: CLOCK, seconds: 600, ...extra });

describe('the main advance under the tap limit (review B1)', () => {
  it.fails('never cancels the camps once the clock has moved, when the limit ends between the two requests', async () => {
    // Purpose: a slow connection cannot move the day and leave the evening's camps unapplied, with "Not saved" shown.
    const d = await device();
    const done = advance(d.db, { camps: ['camp-reedbed'] });
    await flush();
    vi.advanceTimersByTime(TAP_LIMIT / 2);
    await d.calls[0]!.answer({ data: MOVED, error: null });
    expect(d.calls.map((c) => c.name)).toEqual(['advance_clock', 'apply_camps']);
    vi.advanceTimersByTime(TAP_LIMIT);
    await flush();
    expect(d.calls[1]!.signal?.aborted ?? false).toBe(false);
    let settled = false;
    void done.then(() => (settled = true));
    await flush();
    expect(settled).toBe(false);
    await d.calls[1]!.answer({ data: null, error: null });
    await expect(done).resolves.toMatchObject({ ok: true });
    expect(lastWentBack(d.db, CAMPAIGN, clockKey(CAMPAIGN))).toBeNull();
    d.stop();
  });

  it.fails('reads the clock again when the camps fail after the clock moved, rather than calling it a refusal', async () => {
    // Purpose: the clock did move, so its value is not put back as unchanged: one read follows and the time waits for it.
    const d = await device();
    const done = advance(d.db, { camps: ['camp-reedbed'] });
    await flush();
    await d.calls[0]!.answer({ data: MOVED, error: null });
    await d.calls[1]!.answer({ data: null, error: { message: 'camp gone' } });
    await expect(done).resolves.toMatchObject({ ok: false });
    expect(d.read.calls).toHaveLength(2);
    expect(waitingSince(d.db, CAMPAIGN, clockKey(CAMPAIGN))).not.toBeNull();
    await d.read.answer(1, { value: 1200, tick: 2 });
    expect(waitingSince(d.db, CAMPAIGN, clockKey(CAMPAIGN))).toBeNull();
    expect(d.store.snapshot('clock').value).toBe(1200);
    d.stop();
  });

  it.fails("starts the limit once the travel days are read, not at the tap", async () => {
    // Purpose: a slow travel read is not counted against the clock's own requests (it was outside any limit before DC4).
    const d = await device();
    let give: (days: TravelDayStart[]) => void = () => undefined;
    const days = new Promise<TravelDayStart[]>((resolve) => (give = resolve));
    const done = advance(d.db, { days });
    expect(d.store.snapshot('clock').value).toBe(1200);
    vi.advanceTimersByTime(TAP_LIMIT - 1000);
    give([{ group: 1, day: 3, total: 24, pace: 'foot', gmPerDay: null }]);
    await flush();
    expect(d.calls.map((c) => c.name)).toEqual(['advance_clock']);
    vi.advanceTimersByTime(TAP_LIMIT - 1000);
    await d.calls[0]!.answer({ data: MOVED, error: null });
    await expect(done).resolves.toMatchObject({ ok: true });
    expect(d.calls[0]!.signal?.aborted ?? false).toBe(false);
    d.stop();
  });
});
