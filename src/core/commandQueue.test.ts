// @vitest-environment jsdom
// Seam 2 of docs/specs/performance-store.md (Taps shown at once; perf P7a, #730): runCommand with a declared change,
// through the campaign's queue, on a stand-in database whose calls the test answers by hand, and the campaign store
// with read functions the test answers by hand. The commands and slices are invented for the test.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { campaignStore, clearCampaignStores, TICK_SETTLE, type StoreAnswer, type StoreReader } from './campaignStore.ts';
import { lastWentBack, NO_ANSWER, registerStoreMapping, showUndo, TAP_LIMIT, waitingSince, whenQueueEmpty, type StoreChange } from './commandQueue.ts';
import { dropUndo, undoGone } from './tapUndo.ts';
import { createRegistry, defineCommand, fromError, ok, runCommand, type CommandResult, type CurrentUser } from './commands.ts';
import { taggedDb } from './eventTags.ts';
import type { Db } from './supabase.ts';
import { createFakeDb } from '../testing/fakeDb.ts';

const CAMPAIGN = 'camp-reed';
const kit: CurrentUser = { id: 'kit', roles: { [CAMPAIGN]: 'player' } };

type Answer = { data: unknown; error: { code?: string; message: string } | null };
interface Call {
  name: string;
  args: Record<string, unknown>;
  signal: AbortSignal | null;
  answer: (answer: Answer) => Promise<void>;
}

/** A stand-in database: its tick channel, which the test ticks, and rpc calls the test answers by hand. */
function standIn() {
  const open = new Set<(payload?: unknown) => void>();
  const calls: Call[] = [];
  const db = {
    channel: () => {
      let handler: (payload?: unknown) => void = () => undefined;
      const channel = {
        on(_kind: string, _options: unknown, given: (payload?: unknown) => void) {
          handler = given;
          return channel;
        },
        subscribe() {
          open.add(handler);
          return channel;
        },
        handler: () => handler,
      };
      return channel;
    },
    removeChannel: async (channel: { handler: () => (payload?: unknown) => void }) => {
      open.delete(channel.handler());
      return 'ok';
    },
    rpc: (name: string, args: Record<string, unknown>) => {
      let resolve: (answer: Answer) => void = () => undefined;
      const answered = new Promise<Answer>((done) => (resolve = done));
      const call: Call = { name, args, signal: null, answer: async (answer) => (resolve(answer), await flush()) };
      calls.push(call);
      const builder = {
        setHeader: () => builder,
        abortSignal: (signal: AbortSignal) => ((call.signal = signal), builder),
        then: <A, B>(onDone?: (value: Answer) => A, onFail?: (reason: unknown) => B) => answered.then(onDone, onFail),
      };
      return builder;
    },
  } as unknown as Db;
  return {
    db,
    calls,
    /** The campaign's row ticks; the settle passes. */
    tick(tick: number) {
      for (const handler of [...open]) handler({ new: { tick, user_id: null } });
      vi.advanceTimersByTime(TICK_SETTLE);
    },
  };
}

/** Lets every answer already given run its course. */
async function flush() {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
}

/** A read function the test answers: each call waits until `answer(i, …)`. */
function handRead<T>() {
  const calls: ((answer: StoreAnswer<T>) => void)[] = [];
  const reader: StoreReader<T> = () => new Promise((done) => calls.push(done));
  return { reader, calls, answer: async (i: number, answer: StoreAnswer<T>) => (calls[i]!(answer), await flush()) };
}

const call = (db: Db, name: string, args: Record<string, unknown>) => (db.rpc as unknown as (n: string, a: object) => PromiseLike<Answer>)(name, args);

/** A spend of coin, shown at once on the slice 'pack' (a number: the coin). */
const spend = defineCommand({
  name: 'test.spend',
  target: (input: { campaignId: string; coins: number }) => ({ campaignId: input.campaignId }),
  allowed: () => true,
  change: (input): StoreChange => ({ campaignId: input.campaignId, kind: 'test.spend', values: ['coin:kit'], payload: input.coins }),
  run: async (db, _user, input): Promise<CommandResult<null>> => {
    const { error } = await call(db, 'spend', { coins: input.coins });
    return error ? fromError(error) : ok(null);
  },
});

/** A take of part of a line, shown at once on the slice 'scene' (a map of line id to version), versioned by its line. */
const take = defineCommand({
  name: 'test.take',
  target: (input: { campaignId: string; lineId: string; version: number }) => ({ campaignId: input.campaignId }),
  allowed: () => true,
  change: (input): StoreChange => ({ campaignId: input.campaignId, kind: 'test.take', values: [`line:${input.lineId}`], versioned: input.lineId, payload: null }),
  answered: (line: { id: string; version: number }) => ({ key: line.id, version: line.version }),
  run: async (db, _user, input, meta): Promise<CommandResult<{ id: string; version: number }>> => {
    const { data, error } = await call(db, 'take', { line: input.lineId, seen: meta?.seenVersion ?? input.version });
    return error ? fromError(error) : ok(data as { id: string; version: number });
  },
});

/** A command that shows nothing (an Undo, say). */
const plainUndo = defineCommand({
  name: 'test.undo',
  target: (input: { campaignId: string }) => input,
  allowed: () => true,
  run: async (db): Promise<CommandResult<null>> => {
    const { error } = await call(db, 'undo', {});
    return error ? fromError(error) : ok(null);
  },
});

/** An Undo that runs as a tap of its own when it was shown at once (as `event.undo` does with its input's `shown`). */
const shownUndo = defineCommand({
  name: 'test.shownUndo',
  target: (input: { campaignId: string; shown: StoreChange | null }) => ({ campaignId: input.campaignId }),
  allowed: () => true,
  change: (input) => input.shown,
  run: async (db): Promise<CommandResult<null>> => {
    const { error } = await call(db, 'undo', {});
    return error ? fromError(error) : ok(null);
  },
});

const registry = createRegistry();
for (const command of [spend, take, plainUndo, shownUndo]) registry.register(command as never);

let unregister: () => void = () => undefined;
let seen: Db[] = [];
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  unregister = registerStoreMapping({
    slices: (change) =>
      change.kind === 'test.spend'
        ? [{ screen: 'pack', apply: (value) => (value as number) - (change.payload as number) }]
        : change.kind === 'test.take'
          ? [{ screen: 'scene', apply: (value) => value }]
          : [],
    version: (change) => (change.versioned ? { screen: 'scene', read: (value) => (value as Record<string, number>)[change.versioned!] } : null),
    // A spend's Undo puts the coin back as the slice held it before the spend; a take's waits (no Undo shown).
    undo: (change, was) => (change.kind === 'test.spend' && was.has('pack') ? [{ screen: 'pack', apply: () => was.get('pack') }] : null),
  });
});
afterEach(() => {
  unregister();
  for (const db of seen) clearCampaignStores(db, null);
  seen = [];
  vi.useRealTimers();
});

/** A device on the stand-in, its store showing the slice `screen` read by `read`. */
async function device<T>(screen: string, first: T) {
  const stand = standIn();
  seen.push(stand.db);
  const read = handRead<T>();
  const store = campaignStore(stand.db, kit.id, CAMPAIGN);
  const stop = store.subscribe(screen, read.reader, () => undefined);
  await read.answer(0, { value: first, tick: 1 });
  return { ...stand, read, store, stop, run: <I, O>(command: Parameters<typeof runCommand<I, unknown, O>>[3], input: I) => runCommand(registry, stand.db, kit, command, input) };
}

describe('runCommand with a tap shown at once (seam 2)', () => {
  it('runs a command at once, as before, when it shows nothing and nothing waits', () => {
    // Purpose: with no tap waiting, a command's request goes out in the same moment, with no queue in between.
    const stand = standIn();
    void runCommand(registry, stand.db, kit, plainUndo, { campaignId: CAMPAIGN });
    expect(stand.calls.map((c) => c.name)).toEqual(['undo']);
    expect(stand.calls[0]!.signal).toBeNull();
  });

  it("shows the tap's change at once, waits on its value until the answer, and keeps it when agreed", async () => {
    // Purpose: the coin drops on the tap, the value counts as waiting until saved, and the saved value stays.
    const d = await device('pack', 20);
    const done = d.run(spend, { campaignId: CAMPAIGN, coins: 5 });
    expect(d.store.snapshot('pack').value).toBe(15);
    expect(d.calls).toHaveLength(1);
    expect(waitingSince(d.db, CAMPAIGN, 'coin:kit')).toBe(Date.now());
    await d.calls[0]!.answer({ data: null, error: null });
    await expect(done).resolves.toEqual({ ok: true, value: null });
    expect(waitingSince(d.db, CAMPAIGN, 'coin:kit')).toBeNull();
    d.tick(2);
    await d.read.answer(1, { value: 15, tick: 2 });
    expect(d.store.snapshot('pack').value).toBe(15);
    d.stop();
  });

  it('sends a second tap only after the first has answered, in order', async () => {
    // Purpose: taps on one device and campaign go to the database one after another, as made.
    const d = await device('pack', 20);
    const first = d.run(spend, { campaignId: CAMPAIGN, coins: 5 });
    const second = d.run(spend, { campaignId: CAMPAIGN, coins: 3 });
    expect(d.store.snapshot('pack').value).toBe(12);
    expect(d.calls).toHaveLength(1);
    await d.calls[0]!.answer({ data: null, error: null });
    expect(d.calls.map((c) => c.args.coins)).toEqual([5, 3]);
    await d.calls[1]!.answer({ data: null, error: null });
    await expect(Promise.all([first, second])).resolves.toEqual([ok(null), ok(null)]);
    d.stop();
  });

  it('holds every other command of the campaign, Undo included, behind a waiting tap', async () => {
    // Purpose: an Undo stays tappable but runs only once the taps before it have answered.
    const d = await device('pack', 20);
    void d.run(spend, { campaignId: CAMPAIGN, coins: 5 });
    const undone = d.run(plainUndo, { campaignId: CAMPAIGN });
    let empty = false;
    void whenQueueEmpty(d.db, CAMPAIGN).then(() => (empty = true));
    expect(d.calls.map((c) => c.name)).toEqual(['spend']);
    await d.calls[0]!.answer({ data: null, error: null });
    expect(d.calls.map((c) => c.name)).toEqual(['spend', 'undo']);
    expect(empty).toBe(false);
    await d.calls[1]!.answer({ data: null, error: null });
    await expect(undone).resolves.toEqual(ok(null));
    expect(empty).toBe(true);
    d.stop();
  });

  it("puts a refused tap's value back, with the refusal's own words, not silently", async () => {
    // Purpose: pst-1: a refusal shows the value read before the tap, and its message passes through untouched.
    const d = await device('pack', 20);
    const done = d.run(spend, { campaignId: CAMPAIGN, coins: 25 });
    await d.calls[0]!.answer({ data: null, error: { code: 'P0001', message: 'Kit has only 20 crowns.' } });
    await expect(done).resolves.toMatchObject({ ok: false, reason: 'failed', message: 'Kit has only 20 crowns.' });
    expect(d.store.snapshot('pack').value).toBe(20);
    expect(lastWentBack(d.db, CAMPAIGN, 'coin:kit')).toMatchObject({ reason: 'refused', silent: false, message: 'Kit has only 20 crowns.' });
    expect(waitingSince(d.db, CAMPAIGN, 'coin:kit')).toBeNull();
    d.stop();
  });

  it('goes back silently when the slice holds the refused marker at the answer', async () => {
    // Purpose: pst-5: a tap on something taken away goes back with no toast and no fade, and needs no further read.
    const d = await device('pack', 20);
    const done = d.run(spend, { campaignId: CAMPAIGN, coins: 5 });
    d.tick(2);
    await d.read.answer(1, 'refused');
    await d.calls[0]!.answer({ data: null, error: { code: '42501', message: 'permission denied' } });
    await expect(done).resolves.toMatchObject({ ok: false, reason: 'not-allowed' });
    expect(d.read.calls).toHaveLength(2);
    expect(lastWentBack(d.db, CAMPAIGN, 'coin:kit')).toMatchObject({ reason: 'refused', silent: true });
    d.stop();
  });

  it('on a refusal for want of right, reads the slice: a refused read makes it silent', async () => {
    // Purpose: pst-5: errcode 42501 asks for the slice's read; the refused marker there means it was taken away.
    const d = await device('pack', 20);
    const done = d.run(spend, { campaignId: CAMPAIGN, coins: 5 });
    await d.calls[0]!.answer({ data: null, error: { code: '42501', message: 'permission denied' } });
    expect(d.read.calls).toHaveLength(2);
    expect(d.store.snapshot('pack').value).toBe(15);
    await d.read.answer(1, 'refused');
    await expect(done).resolves.toMatchObject({ ok: false, reason: 'not-allowed', message: "You don't have permission to do that." });
    expect(lastWentBack(d.db, CAMPAIGN, 'coin:kit')).toMatchObject({ reason: 'refused', silent: true });
    d.stop();
  });

  it('on a refusal for want of right, reads the slice: content there makes it a plain refusal', async () => {
    // Purpose: pst-1, not pst-5: the thing is still there, so the toast and the fade tell of the refusal.
    const d = await device('pack', 20);
    const done = d.run(spend, { campaignId: CAMPAIGN, coins: 5 });
    await d.calls[0]!.answer({ data: null, error: { code: '42501', message: 'permission denied' } });
    await d.read.answer(1, { value: 20, tick: 3 });
    await expect(done).resolves.toMatchObject({ ok: false, reason: 'not-allowed' });
    expect(d.store.snapshot('pack').value).toBe(20);
    expect(lastWentBack(d.db, CAMPAIGN, 'coin:kit')).toMatchObject({ reason: 'refused', silent: false });
    d.stop();
  });

  it('gives up at ten seconds: cancels the request, never resends it, puts the value back and reads once', async () => {
    // Purpose: pst-9: a tap with no answer says "Not saved", cannot land later unseen, and its value waits for one read.
    const d = await device('pack', 20);
    const done = d.run(spend, { campaignId: CAMPAIGN, coins: 5 });
    vi.advanceTimersByTime(TAP_LIMIT);
    await flush();
    const result = await done;
    expect(result).toEqual({ ok: false, reason: 'failed', message: NO_ANSWER });
    expect(d.calls[0]!.signal?.aborted).toBe(true);
    expect(d.calls).toHaveLength(1);
    expect(d.store.snapshot('pack').value).toBe(20);
    expect(lastWentBack(d.db, CAMPAIGN, 'coin:kit')).toMatchObject({ reason: 'no-answer', silent: false, message: NO_ANSWER });
    expect(d.read.calls).toHaveLength(2);
    expect(waitingSince(d.db, CAMPAIGN, 'coin:kit')).not.toBeNull();
    await d.read.answer(1, { value: 20, tick: 2 });
    expect(waitingSince(d.db, CAMPAIGN, 'coin:kit')).toBeNull();
    d.stop();
  });

  it("sends a second partial take with the version of the first read sent after the first take's answer", async () => {
    // Purpose: a second Take of the same stash line, queued behind a first that split it, is not refused as stale.
    const d = await device<Record<string, number>>('scene', { lamp: 3 });
    void d.run(take, { campaignId: CAMPAIGN, lineId: 'lamp', version: 3 });
    const second = d.run(take, { campaignId: CAMPAIGN, lineId: 'lamp', version: 3 });
    await d.calls[0]!.answer({ data: { id: 'lamp-copy', version: 1 }, error: null });
    expect(d.calls).toHaveLength(1);
    d.tick(2);
    await d.read.answer(1, { value: { lamp: 4, 'lamp-copy': 1 }, tick: 2 });
    expect(d.calls.map((c) => c.args.seen)).toEqual([3, 4]);
    await d.calls[1]!.answer({ data: { id: 'lamp-copy-2', version: 1 }, error: null });
    await expect(second).resolves.toMatchObject({ ok: true });
    d.stop();
  });

  it("sends a take queued behind a whole-line move of the same line with that answer's version, at once", async () => {
    // Purpose: when the answer is of the same line, its version is the one to send, with no read to wait for.
    const d = await device<Record<string, number>>('scene', { lamp: 3 });
    void d.run(take, { campaignId: CAMPAIGN, lineId: 'lamp', version: 3 });
    void d.run(take, { campaignId: CAMPAIGN, lineId: 'lamp', version: 3 });
    await d.calls[0]!.answer({ data: { id: 'lamp', version: 4 }, error: null });
    expect(d.calls.map((c) => c.args.seen)).toEqual([3, 4]);
    expect(d.read.calls).toHaveLength(1);
    d.stop();
  });

  it("sends a take behind a refused take with its own copy's version, at once", async () => {
    // Purpose: pst-1's retry after a refusal is not held waiting for a read: a refusal changed nothing.
    const d = await device<Record<string, number>>('scene', { lamp: 3 });
    void d.run(take, { campaignId: CAMPAIGN, lineId: 'lamp', version: 2 });
    void d.run(take, { campaignId: CAMPAIGN, lineId: 'lamp', version: 3 });
    await d.calls[0]!.answer({ data: null, error: { code: 'GR409', message: 'stale' } });
    expect(d.calls.map((c) => c.args.seen)).toEqual([2, 3]);
    d.stop();
  });

  it('sends a take behind a tap with no answer with the version of the read that follows it', async () => {
    // Purpose: a tap that may have landed is followed by its own read, and the move behind it waits for that read.
    const d = await device<Record<string, number>>('scene', { lamp: 3 });
    void d.run(take, { campaignId: CAMPAIGN, lineId: 'lamp', version: 3 });
    const second = d.run(take, { campaignId: CAMPAIGN, lineId: 'lamp', version: 3 });
    vi.advanceTimersByTime(TAP_LIMIT);
    await flush();
    expect(d.read.calls).toHaveLength(2);
    await d.read.answer(1, { value: { lamp: 4 }, tick: 2 });
    expect(d.calls.map((c) => c.args.seen)).toEqual([3, 4]);
    await d.calls[1]!.answer({ data: { id: 'lamp', version: 5 }, error: null });
    await expect(second).resolves.toMatchObject({ ok: true });
    d.stop();
  });

  it('gives a take that waited for its version the whole limit for its save', async () => {
    // Purpose: #2713: a move queued behind another waits for a read of the line's version. However slow that read is, the
    // move is not "Not saved" while the database can still save it, and its request is cancelled only at its own limit.
    const d = await device<Record<string, number>>('scene', { lamp: 3 });
    void d.run(take, { campaignId: CAMPAIGN, lineId: 'lamp', version: 3 });
    const second = d.run(take, { campaignId: CAMPAIGN, lineId: 'lamp', version: 3 });
    await d.calls[0]!.answer({ data: { id: 'lamp-copy', version: 1 }, error: null });
    d.tick(2);
    vi.advanceTimersByTime(TAP_LIMIT - 1000);
    await d.read.answer(1, { value: { lamp: 4, 'lamp-copy': 1 }, tick: 2 });
    expect(d.calls.map((c) => c.args.seen)).toEqual([3, 4]);
    vi.advanceTimersByTime(TAP_LIMIT - 1000);
    await flush();
    expect(d.calls[1]!.signal?.aborted).toBe(false);
    await d.calls[1]!.answer({ data: { id: 'lamp-copy-2', version: 1 }, error: null });
    await expect(second).resolves.toMatchObject({ ok: true });
    d.stop();
  });

  it("sends a take after the store was cleared and made again with its own copy's version, at once", async () => {
    // Purpose: after a sign-out and sign-in, a move never waits on the old store's count of reads.
    const d = await device<Record<string, number>>('scene', { lamp: 3 });
    void d.run(take, { campaignId: CAMPAIGN, lineId: 'lamp', version: 3 });
    await d.calls[0]!.answer({ data: { id: 'lamp-copy', version: 1 }, error: null });
    d.stop();
    clearCampaignStores(d.db, null);
    const again = handRead<Record<string, number>>();
    const stop = campaignStore(d.db, kit.id, CAMPAIGN).subscribe('scene', again.reader, () => undefined);
    await again.answer(0, { value: { lamp: 4 }, tick: 3 });
    void d.run(take, { campaignId: CAMPAIGN, lineId: 'lamp', version: 4 });
    expect(d.calls.map((c) => c.args.seen)).toEqual([3, 4]);
    stop();
  });

  it('runs a command that declares a change as before while no mapping is registered', async () => {
    // Purpose: what ships in P7a changes nothing a player sees: with no mapping, no prediction, no queue, no cancel signal.
    const d = await device('pack', 20);
    unregister();
    void d.run(spend, { campaignId: CAMPAIGN, coins: 5 });
    expect(d.calls).toHaveLength(1);
    expect(d.calls[0]!.signal).toBeNull();
    expect(d.store.snapshot('pack').value).toBe(20);
    expect(waitingSince(d.db, CAMPAIGN, 'coin:kit')).toBeNull();
    d.stop();
  });

  it('asks one read after the answer when the only read after the tick was sent while the tap was out', async () => {
    // Purpose: the tick-before-answer gap (P7a ⚑ 1, ruled (b)): a read of the slice sent while the tap was out may hold its
    // write, and no read follows the answer by itself, so the store asks one; the second take sends that read's version.
    const d = await device<Record<string, number>>('scene', { lamp: 3 });
    void d.run(take, { campaignId: CAMPAIGN, lineId: 'lamp', version: 3 });
    const second = d.run(take, { campaignId: CAMPAIGN, lineId: 'lamp', version: 3 });
    d.tick(2); // the tick's read goes out before the answer
    await d.calls[0]!.answer({ data: { id: 'lamp-copy', version: 1 }, error: null });
    await d.read.answer(1, { value: { lamp: 4, 'lamp-copy': 1 }, tick: 2 });
    expect(d.read.calls).toHaveLength(3); // the first read, the tick's, and the one asked after the answer
    await d.read.answer(2, { value: { lamp: 4, 'lamp-copy': 1 }, tick: 2 });
    expect(d.calls.map((c) => c.args.seen)).toEqual([3, 4]);
    await d.calls[1]!.answer({ data: { id: 'lamp-copy-2', version: 1 }, error: null });
    await expect(second).resolves.toEqual(ok({ id: 'lamp-copy-2', version: 1 }));
    d.stop();
  });

  it('asks no read after the answer when none of the slice was sent while the tap was out', async () => {
    // Purpose: the common path adds no request: the answer comes before the tick, whose own read then holds the tap.
    const d = await device('pack', 20);
    const done = d.run(spend, { campaignId: CAMPAIGN, coins: 5 });
    await d.calls[0]!.answer({ data: null, error: null });
    await done;
    expect(d.read.calls).toHaveLength(1);
    d.tick(2);
    expect(d.read.calls).toHaveLength(2);
    await d.read.answer(1, { value: 15, tick: 2 });
    expect(d.store.snapshot('pack').value).toBe(15);
    expect(d.read.calls).toHaveLength(2);
    d.stop();
  });

  it('shows an agreed spend once when the read sent while it was out already held it', async () => {
    // Purpose: the double show of the gap: the read that held the spend is followed by an asked one, which ends the kept
    // prediction, so the coin reads 15, not 10.
    const d = await device('pack', 20);
    const done = d.run(spend, { campaignId: CAMPAIGN, coins: 5 });
    d.tick(2);
    await d.read.answer(1, { value: 15, tick: 2 }); // the read held the write before the answer came
    await d.calls[0]!.answer({ data: null, error: null });
    await done;
    expect(d.read.calls).toHaveLength(3);
    await d.read.answer(2, { value: 15, tick: 2 });
    expect(d.store.snapshot('pack').value).toBe(15);
    d.stop();
  });
});

describe('Undo of a tap shown at once (DC1, #884)', () => {
  /** A device whose spend of 5 (from 20) the database agreed. */
  async function spent() {
    const d = await device('pack', 20);
    const tap = d.run(spend, { campaignId: CAMPAIGN, coins: 5 });
    await d.calls[0]!.answer({ data: null, error: null });
    await tap;
    return d;
  }

  it('shows the Undo at once, before any request, and keeps it when the database agrees', async () => {
    // Purpose: the coin comes back on the Undo's tap; it waits until the Undo is saved, then stays.
    const d = await spent();
    const shown = showUndo(d.db, kit.id, CAMPAIGN, 'test.spend', { value: 'coin:kit' });
    expect(d.store.snapshot('pack').value).toBe(20);
    expect(d.calls).toHaveLength(1);
    expect(waitingSince(d.db, CAMPAIGN, 'coin:kit')).not.toBeNull();
    const done = d.run(shownUndo, { campaignId: CAMPAIGN, shown });
    expect(d.calls.map((c) => c.name)).toEqual(['spend', 'undo']);
    await d.calls[1]!.answer({ data: null, error: null });
    await expect(done).resolves.toEqual(ok(null));
    expect(d.store.snapshot('pack').value).toBe(20);
    expect(waitingSince(d.db, CAMPAIGN, 'coin:kit')).toBeNull();
    expect(lastWentBack(d.db, CAMPAIGN, 'coin:kit')).toBeNull();
    d.stop();
  });

  it("puts the tap's value back with the refusal's words when the Undo is refused, and may be undone again", async () => {
    // Purpose: pst-1: a refused Undo shows the spend again, fades with the error, and a second Undo is shown at once again.
    const d = await spent();
    const shown = showUndo(d.db, kit.id, CAMPAIGN, 'test.spend', { value: 'coin:kit' });
    const done = d.run(shownUndo, { campaignId: CAMPAIGN, shown });
    await d.calls[1]!.answer({ data: null, error: { code: 'P0001', message: "That's changed since. Undo the later change first." } });
    await expect(done).resolves.toMatchObject({ ok: false, message: "That's changed since. Undo the later change first." });
    expect(d.store.snapshot('pack').value).toBe(15);
    expect(lastWentBack(d.db, CAMPAIGN, 'coin:kit')).toMatchObject({ reason: 'refused', silent: false, message: "That's changed since. Undo the later change first." });
    expect(showUndo(d.db, kit.id, CAMPAIGN, 'test.spend', { value: 'coin:kit' })).not.toBeNull();
    expect(d.store.snapshot('pack').value).toBe(20);
    d.stop();
  });

  it('gives up on an Undo at ten seconds: cancels it, puts the value back with "Not saved", and reads once', async () => {
    // Purpose: pst-9 holds for an Undo as for any tap: no answer, the spend shows again and one read follows.
    const d = await spent();
    const done = d.run(shownUndo, { campaignId: CAMPAIGN, shown: showUndo(d.db, kit.id, CAMPAIGN, 'test.spend', { value: 'coin:kit' }) });
    const reads = d.read.calls.length;
    vi.advanceTimersByTime(TAP_LIMIT);
    await flush();
    await expect(done).resolves.toEqual({ ok: false, reason: 'failed', message: NO_ANSWER });
    expect(d.calls[1]!.signal?.aborted).toBe(true);
    expect(d.store.snapshot('pack').value).toBe(15);
    expect(lastWentBack(d.db, CAMPAIGN, 'coin:kit')).toMatchObject({ reason: 'no-answer', message: NO_ANSWER });
    expect(d.read.calls).toHaveLength(reads + 1);
    d.stop();
  });

  it('takes the Undo shown of a tap that is then refused away with it, silently: nothing of it to undo', async () => {
    // Purpose: an Undo tapped while its tap waits goes when the tap goes back; it never reaches an earlier change.
    const d = await device('pack', 20);
    const tap = d.run(spend, { campaignId: CAMPAIGN, coins: 5 });
    const shown = showUndo(d.db, kit.id, CAMPAIGN, 'test.spend', { value: 'coin:kit' })!;
    expect(d.store.snapshot('pack').value).toBe(20);
    await d.calls[0]!.answer({ data: null, error: { code: 'P0001', message: 'Not enough coin.' } });
    await tap;
    expect(d.store.snapshot('pack').value).toBe(20);
    expect(undoGone(shown)).toBe(true);
    expect(lastWentBack(d.db, CAMPAIGN, 'coin:kit')).toMatchObject({ message: 'Not enough coin.' });
    expect(showUndo(d.db, kit.id, CAMPAIGN, 'test.spend', { value: 'coin:kit' })).toBeNull();
    d.stop();
  });

  it('puts the value back with its words when an Undo shown at once will not run (its event not found)', async () => {
    // Purpose: an Undo that finds nothing to undo shows the spend again, with the went-back signal in its words.
    const d = await spent();
    const shown = showUndo(d.db, kit.id, CAMPAIGN, 'test.spend', { value: 'coin:kit' });
    expect(d.store.snapshot('pack').value).toBe(20);
    expect(dropUndo(shown, 'Nothing to undo.')).toBeNull();
    expect(d.store.snapshot('pack').value).toBe(15);
    expect(lastWentBack(d.db, CAMPAIGN, 'coin:kit')).toMatchObject({ reason: 'refused', message: 'Nothing to undo.' });
    d.stop();
  });

  it('shows nothing at once for a tap whose group shows no Undo, another value, or no tap; that Undo runs as before', async () => {
    // Purpose: only a predicted tap with an Undo of its own is undone at once; every other Undo goes out as today.
    const d = await device('pack', 20);
    expect(showUndo(d.db, kit.id, CAMPAIGN, 'test.spend', { value: 'coin:kit' })).toBeNull();
    void d.run(take, { campaignId: CAMPAIGN, lineId: 'rope', version: 1 });
    await d.calls[0]!.answer({ data: { id: 'rope', version: 2 }, error: null });
    expect(showUndo(d.db, kit.id, CAMPAIGN, 'test.take', { value: 'line:rope' })).toBeNull();
    expect(showUndo(d.db, kit.id, CAMPAIGN, 'test.spend', { value: 'coin:tam' })).toBeNull();
    void d.run(plainUndo, { campaignId: CAMPAIGN });
    expect(d.calls.map((c) => c.name)).toEqual(['take', 'undo']);
    expect(d.calls[1]!.signal).toBeNull();
    d.stop();
  });
});

describe("a tap's cancel signal on the database (taggedDb)", () => {
  it('puts the signal on every request a command makes, and the stand-in database sends none once it is aborted', async () => {
    // Purpose: a tap given up at ten seconds sends nothing more; the fake database honours the signal as postgrest does.
    const signalled: AbortSignal[] = [];
    const builder = { abortSignal: (signal: AbortSignal) => (signalled.push(signal), builder), setHeader: () => builder };
    const fakeQuery = { headers: new Headers(), select: () => builder, update: () => builder, eq: () => builder };
    const stub = { from: () => fakeQuery, rpc: () => builder } as unknown as Db;
    const controller = new AbortController();
    const tagged = taggedDb(stub, { type: 'test.spend', level: 'simple' }, controller.signal);
    tagged.from('purses').select('*');
    tagged.from('purses').update({});
    void tagged.rpc('purse_spend' as never, {} as never);
    expect(signalled).toEqual([controller.signal, controller.signal, controller.signal]);

    const world = createFakeDb();
    controller.abort();
    const cancelled = taggedDb(world.db, { type: 'test.spend', level: 'simple' }, controller.signal);
    expect((await cancelled.from('campaigns').select('id')).error?.message).toMatch(/^AbortError/);
    expect((await cancelled.rpc('log_names' as never, {} as never)).error?.message).toMatch(/^AbortError/);
  });
});
