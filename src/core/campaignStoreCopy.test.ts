// @vitest-environment jsdom
// Seam 1 of docs/specs/device-copy.md (Testing Decisions; DC2, #886): the campaign store with its device copy, through
// the memory port (src/testing/memoryStoreCopy.ts), and read functions the test answers by hand. A tap before the
// first answer goes through runCommand and the queue, on a stand-in database whose calls the test answers by hand.
// Every name is invented. COPY_WRITE_AFTER, the copy's write delay, is the port's (storeCopy.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CATCHING_UP_AFTER, campaignStore, clearCampaignStores, type StoreAnswer, type StoreReader } from './campaignStore.ts';
import { lastWentBack, NO_ANSWER, registerStoreMapping, TAP_LIMIT, type StoreChange } from './commandQueue.ts';
import { createRegistry, defineCommand, fromError, ok, runCommand, type CommandResult, type CurrentUser } from './commands.ts';
import { COPY_WRITE_AFTER, registerStoreCopy, type CopiedSlice } from './storeCopy.ts';
import type { Db } from './supabase.ts';
import { memoryStoreCopy, type MemoryStoreCopy } from '../testing/memoryStoreCopy.ts';

const CAMPAIGN = 'camp-reed';
const kit: CurrentUser = { id: 'kit', roles: { [CAMPAIGN]: 'player' } };

type Answer = { data: unknown; error: { code?: string; message: string } | null };
interface Call {
  name: string;
  args: Record<string, unknown>;
  answer: (answer: Answer) => Promise<void>;
}

/** Lets every answer already given run its course. */
async function flush() {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
}

/** A stand-in database: a tick channel nobody ticks, and rpc calls the test answers by hand. */
function standIn() {
  const calls: Call[] = [];
  const db = {
    channel: () => {
      const channel = { on: () => channel, subscribe: () => channel };
      return channel;
    },
    removeChannel: async () => 'ok',
    rpc: (name: string, args: Record<string, unknown>) => {
      let resolve: (answer: Answer) => void = () => undefined;
      const answered = new Promise<Answer>((done) => (resolve = done));
      calls.push({ name, args, answer: async (answer) => (resolve(answer), await flush()) });
      const builder = {
        setHeader: () => builder,
        abortSignal: () => builder,
        then: <A, B>(onDone?: (value: Answer) => A, onFail?: (reason: unknown) => B) => answered.then(onDone, onFail),
      };
      return builder;
    },
  } as unknown as Db;
  return { db, calls };
}

/** A read function the test answers: each call waits until `answer(i, …)`. */
function handRead<T>() {
  const calls: ((answer: StoreAnswer<T>) => void)[] = [];
  const reader: StoreReader<T> = () => new Promise((done) => calls.push(done));
  return { reader, calls, answer: async (i: number, answer: StoreAnswer<T>) => (calls[i]!(answer), await flush()) };
}

const stored = (slice: string, value: unknown, extra: Partial<CopiedSlice> = {}): CopiedSlice => ({ userId: kit.id, campaignId: CAMPAIGN, slice, value, tick: 4, savedAt: '2026-12-01T20:00:00.000Z', ...extra });

let copy: MemoryStoreCopy;
let unregister: () => void = () => undefined;
let seen: Db[] = [];
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  copy = memoryStoreCopy();
  unregister = registerStoreCopy(copy);
});
afterEach(() => {
  unregister();
  for (const db of seen) clearCampaignStores(db, null);
  seen = [];
  vi.useRealTimers();
});

/** A device opening the campaign: its store, made now, with the copy as it stands. */
function opening() {
  const stand = standIn();
  seen.push(stand.db);
  return { ...stand, store: campaignStore(stand.db, kit.id, CAMPAIGN) };
}

describe('the campaign store with its device copy (seam 1)', () => {
  it('shows a stored slice before any answer, at full strength, and reads at once; the first answer replaces it', async () => {
    // Purpose: dc-1, 80-A1: a campaign opens on what this device saw last time while it reads again behind.
    await copy.write(stored('scene_for_players', { place: 'the jetty' }));
    const { store } = opening();
    const read = handRead<{ place: string }>();
    store.subscribe('scene_for_players', read.reader, () => undefined);
    expect(read.calls).toHaveLength(1);
    await flush();
    expect(store.snapshot('scene_for_players')).toEqual({ status: 'read', value: { place: 'the jetty' }, failed: false });
    expect(store.showsCopy('scene_for_players')).toBe(true);
    await read.answer(0, { value: { place: 'the Drowned Steps' }, tick: 9 });
    expect(store.snapshot('scene_for_players')).toEqual({ status: 'read', value: { place: 'the Drowned Steps' }, failed: false });
    expect(store.showsCopy('scene_for_players')).toBe(false);
  });

  it('never counts the copy as content from before, even once its screen was hidden and shown again', async () => {
    // Purpose: a page that waits rather than open on content kept from before (Characters.tsx) opens on the copy (dc-1);
    // found in the browser, where a screen shown twice in its first moment marked the copy as from before.
    await copy.write(stored('scene_for_players', 'the jetty'));
    const { store } = opening();
    const stop = store.subscribe('scene_for_players', handRead<string>().reader, () => undefined);
    await flush();
    stop();
    store.subscribe('scene_for_players', handRead<string>().reader, () => undefined);
    expect(store.snapshot('scene_for_players').value).toBe('the jetty');
    expect(store.fromBefore('scene_for_players')).toBe(false);
  });

  it('starts a slice made after the copy was read from its record too, and reads it at once', async () => {
    // Purpose: a tab shown later (or a slice read ahead) opens on its copy as well.
    await copy.write(stored('pack_for_players', { coin: 30 }));
    const { store } = opening();
    await flush();
    const read = handRead<{ coin: number }>();
    store.readAhead('pack_for_players', read.reader);
    expect(read.calls).toHaveLength(1);
    expect(store.snapshot('pack_for_players').value).toEqual({ coin: 30 });
  });

  it('keeps any slice by its name, a slice the store has never heard of included', async () => {
    // Purpose: a new slice (a later loop's) needs no change to be copied: nothing lists the slices.
    const { store } = opening();
    const read = handRead<string[]>();
    store.subscribe('turn_actions', read.reader, () => undefined);
    await read.answer(0, { value: ['Wren waits'], tick: 2 });
    vi.advanceTimersByTime(COPY_WRITE_AFTER);
    await flush();
    expect(copy.writes.map((w) => [w.slice, w.value, w.tick])).toEqual([['turn_actions', ['Wren waits'], 2]]);
  });

  it("keeps a reader's `kept` instead of a value that holds a function, and makes the value again from it", async () => {
    // Purpose: IndexedDB keeps no function: a slice whose value holds one is stored as the database's answer and made
    // again by its reader's fromKept when the campaign opens.
    type Shown = { place: string; shout: () => string };
    const shownOf = (kept: unknown): Shown => ({ place: (kept as { place: string }).place, shout: () => (kept as { place: string }).place.toUpperCase() });
    const reader = Object.assign(handRead<Shown>().reader, { fromKept: (kept: unknown) => shownOf(kept) });
    const first = opening();
    const answers: ((a: StoreAnswer<Shown>) => void)[] = [];
    const answering: StoreReader<Shown> = Object.assign(() => new Promise<StoreAnswer<Shown>>((done) => answers.push(done)), { fromKept: reader.fromKept });
    first.store.subscribe('scene_for_players', answering, () => undefined);
    answers[0]!({ value: shownOf({ place: 'the jetty' }), tick: 3, kept: { place: 'the jetty' } });
    await flush();
    vi.advanceTimersByTime(COPY_WRITE_AFTER);
    await flush();
    expect(copy.writes.map((w) => w.value)).toEqual([{ place: 'the jetty' }]);
    clearCampaignStores(first.db, null);
    const again = opening();
    again.store.subscribe('scene_for_players', reader, () => undefined);
    await flush();
    expect(again.store.snapshot<Shown>('scene_for_players').value?.shout()).toBe('THE JETTY');
  });

  it('says it is catching up after a second still reading over the copy, and stops at the answer', async () => {
    // Purpose: 80-A2: the pill's signal runs for the copy as for any last content (pst-3).
    await copy.write(stored('scene_for_players', 'the jetty'));
    const { store } = opening();
    const read = handRead<string>();
    store.subscribe('scene_for_players', read.reader, () => undefined);
    await flush();
    vi.advanceTimersByTime(CATCHING_UP_AFTER - 1);
    expect(store.catchingUp('scene_for_players')).toBe(false);
    vi.advanceTimersByTime(1);
    expect(store.catchingUp('scene_for_players')).toBe(true);
    await read.answer(0, { value: 'the jetty', tick: 5 });
    expect(store.catchingUp('scene_for_players')).toBe(false);
  });

  it('drops a row hidden since the copy silently at the first answer', async () => {
    // Purpose: dc-1, 80-A3: something taken back shows only until the first refresh, then is simply not there.
    await copy.write(stored('pack_for_players', { lines: ['Chalk', 'Map of the Drowned Steps'] }));
    const { store } = opening();
    const read = handRead<{ lines: string[] }>();
    store.subscribe('pack_for_players', read.reader, () => undefined);
    await flush();
    expect(store.snapshot<{ lines: string[] }>('pack_for_players').value?.lines).toContain('Map of the Drowned Steps');
    await read.answer(0, { value: { lines: ['Chalk'] }, tick: 6 });
    expect(store.snapshot('pack_for_players')).toEqual({ status: 'read', value: { lines: ['Chalk'] }, failed: false });
    vi.advanceTimersByTime(COPY_WRITE_AFTER);
    await flush();
    expect(copy.records.get(`kit|${CAMPAIGN}|pack_for_players`)?.value).toEqual({ lines: ['Chalk'] });
  });

  it("deletes the campaign's copy and empties the screen when the first read is refused", async () => {
    // Purpose: pst-5 with the copy: a campaign gone since empties, and nothing of it stays on the device.
    await copy.write(stored('scene_for_players', 'the jetty'));
    await copy.write(stored('pack_for_players', { coin: 30 }));
    await copy.write(stored('scene_for_players', 'the ford', { campaignId: 'camp-other' }));
    const { store } = opening();
    const read = handRead<string>();
    store.subscribe('scene_for_players', read.reader, () => undefined);
    await flush();
    await read.answer(0, 'refused');
    expect(store.snapshot('scene_for_players')).toEqual({ status: 'refused', value: null, failed: false });
    expect([...copy.records.values()].map((r) => r.campaignId)).toEqual(['camp-other']);
    // A slice made after it starts from nothing.
    const pack = handRead<{ coin: number }>();
    store.readAhead('pack_for_players', pack.reader);
    expect(store.snapshot('pack_for_players').status).toBe('unread');
  });

  it('drops a copy still being read when a read is refused first (review, finding 2)', async () => {
    // Purpose: pst-5 and hard rule 5: after a refusal nothing of the campaign shows, even from a slow disk.
    await copy.write(stored('scene_for_players', 'the jetty'));
    await copy.write(stored('pack_for_players', { coin: 30 }));
    copy.holdReads = true;
    const { store } = opening();
    const read = handRead<string>();
    store.subscribe('scene_for_players', read.reader, () => undefined);
    await read.answer(0, 'refused');
    copy.release();
    await flush();
    const pack = handRead<{ coin: number }>();
    store.readAhead('pack_for_players', pack.reader);
    expect(store.snapshot('pack_for_players').status).toBe('unread');
    expect(store.snapshot('scene_for_players').status).toBe('refused');
  });

  it('shows the copy, marked failed, when a read with no answer comes before the copy (review, finding 3)', async () => {
    // Purpose: opening offline, the failed fetch can beat the disk: the copy still shows, under the Error line, as when
    // the copy comes first.
    await copy.write(stored('scene_for_players', 'the jetty'));
    copy.holdReads = true;
    const { store } = opening();
    const read = handRead<string>();
    store.subscribe('scene_for_players', read.reader, () => undefined);
    await read.answer(0, null);
    copy.release();
    await flush();
    expect(store.snapshot('scene_for_players')).toEqual({ status: 'read', value: 'the jetty', failed: true });
  });

  it('shows a stored value of 0 (review, finding 5)', async () => {
    // Purpose: a plain value that reads as false is still a value the database sent.
    await copy.write(stored('turn_actions', 0));
    const { store } = opening();
    store.subscribe('turn_actions', handRead<number>().reader, () => undefined);
    await flush();
    expect(store.snapshot('turn_actions')).toEqual({ status: 'read', value: 0, failed: false });
  });

  it('writes no answer still waiting when a refusal or a clear comes (review, finding 6)', async () => {
    // Purpose: an answer due to be written is dropped by a refusal (pst-5) or a sign-out, never stored after it.
    const first = opening();
    const scene = handRead<string>();
    const pack = handRead<number>();
    first.store.subscribe('scene_for_players', scene.reader, () => undefined);
    first.store.subscribe('pack_for_players', pack.reader, () => undefined);
    await pack.answer(0, { value: 20, tick: 1 });
    await scene.answer(0, 'refused');
    vi.advanceTimersByTime(COPY_WRITE_AFTER);
    await flush();
    expect(copy.writes).toEqual([]);
    const second = opening();
    const again = handRead<number>();
    second.store.subscribe('pack_for_players', again.reader, () => undefined);
    await again.answer(0, { value: 20, tick: 1 });
    clearCampaignStores(second.db, null);
    vi.advanceTimersByTime(COPY_WRITE_AFTER);
    await flush();
    expect(copy.writes).toEqual([]);
  });

  it('keeps the copy on screen, marked failed, when the first read gets no answer', async () => {
    // Purpose: no answer keeps the last content as built (pst-4): here, the copy, under the Error line.
    await copy.write(stored('scene_for_players', 'the jetty'));
    const { store } = opening();
    const read = handRead<string>();
    store.subscribe('scene_for_players', read.reader, () => undefined);
    await flush();
    await read.answer(0, null);
    expect(store.snapshot('scene_for_players')).toEqual({ status: 'read', value: 'the jetty', failed: true });
  });

  it('writes only answers, coalesced, after the screen has shown them: never a prediction', async () => {
    // Purpose: the copy holds the database's truth only, and writing never delays a frame.
    const { store } = opening();
    const read = handRead<number>();
    store.subscribe('pack_for_players', read.reader, () => undefined);
    await read.answer(0, { value: 20, tick: 1 });
    store.predict('pack_for_players', (value) => (value as number) - 5);
    expect(store.snapshot('pack_for_players').value).toBe(15);
    store.refresh('pack_for_players');
    await read.answer(1, { value: 20, tick: 2 });
    // Nothing written yet: the screen shows the answer first.
    expect(copy.writes).toEqual([]);
    vi.advanceTimersByTime(COPY_WRITE_AFTER);
    await flush();
    expect(copy.writes.map((w) => [w.value, w.tick])).toEqual([[20, 2]]);
  });

  it('never shows a copy that comes after the first answer', async () => {
    // Purpose: a slow disk never puts an older value over a fresh one.
    await copy.write(stored('scene_for_players', 'the jetty'));
    copy.holdReads = true;
    const { store } = opening();
    const read = handRead<string>();
    store.subscribe('scene_for_players', read.reader, () => undefined);
    await read.answer(0, { value: 'the Drowned Steps', tick: 7 });
    copy.release();
    await flush();
    expect(store.snapshot('scene_for_players').value).toBe('the Drowned Steps');
    expect(store.showsCopy('scene_for_players')).toBe(false);
  });

  it('a broken copy leaves the network path as today', async () => {
    // Purpose: any failure of the copy (refused storage, full disk) opens the screen as before the copy.
    copy.broken = true;
    const { store } = opening();
    const read = handRead<string>();
    store.subscribe('scene_for_players', read.reader, () => undefined);
    await flush();
    expect(store.snapshot('scene_for_players').status).toBe('unread');
    await read.answer(0, { value: 'the jetty', tick: 3 });
    vi.advanceTimersByTime(COPY_WRITE_AFTER);
    await flush();
    expect(store.snapshot('scene_for_players')).toEqual({ status: 'read', value: 'the jetty', failed: false });
  });

  it('ignores a bad record (no slice name, no value) and shows the rest', async () => {
    // Purpose: a record the store can't use is skipped, never shown.
    copy.records.set('bad', { userId: kit.id, campaignId: CAMPAIGN, value: null, tick: 1, savedAt: '' } as unknown as CopiedSlice);
    await copy.write(stored('scene_for_players', 'the jetty'));
    const { store } = opening();
    store.subscribe('scene_for_players', handRead<string>().reader, () => undefined);
    await flush();
    expect(store.snapshot('scene_for_players').value).toBe('the jetty');
  });

  it("drops a copy still being read when the stores are cleared (sign-out, another person)", async () => {
    // Purpose: nothing read from the copy before a sign-out shows after it.
    await copy.write(stored('scene_for_players', 'the jetty'));
    copy.holdReads = true;
    const { db, store } = opening();
    store.subscribe('scene_for_players', handRead<string>().reader, () => undefined);
    clearCampaignStores(db, null);
    copy.release();
    await flush();
    expect(store.snapshot('scene_for_players').status).toBe('unread');
  });
});

/** A take of part of a line, shown at once on the slice 'scene' (a map of line id to version), versioned by its line. */
const take = defineCommand({
  name: 'test.take',
  target: (input: { campaignId: string; lineId: string; version: number }) => ({ campaignId: input.campaignId }),
  allowed: () => true,
  change: (input): StoreChange => ({ campaignId: input.campaignId, kind: 'test.take', values: [`line:${input.lineId}`], versioned: input.lineId, payload: null }),
  answered: (line: { id: string; version: number }) => ({ key: line.id, version: line.version }),
  run: async (db, _user, input, meta): Promise<CommandResult<{ id: string; version: number }>> => {
    const { data, error } = await (db.rpc as unknown as (n: string, a: object) => PromiseLike<Answer>)('take', { line: input.lineId, seen: meta?.seenVersion ?? input.version });
    return error ? fromError(error) : ok(data as { id: string; version: number });
  },
});
/** A set of coin to a number (unversioned, as hit points are), shown at once on the slice 'pack' ({ coin, note }). */
const setCoin = defineCommand({
  name: 'test.setCoin',
  target: (input: { campaignId: string; coin: number }) => ({ campaignId: input.campaignId }),
  allowed: () => true,
  change: (input): StoreChange => ({ campaignId: input.campaignId, kind: 'test.setCoin', values: ['coin:kit'], payload: input.coin }),
  run: async (db, _user, input): Promise<CommandResult<null>> => {
    const { error } = await (db.rpc as unknown as (n: string, a: object) => PromiseLike<Answer>)('setCoin', { coin: input.coin });
    return error ? fromError(error) : ok(null);
  },
});
const registry = createRegistry();
registry.register(take as never);
registry.register(setCoin as never);

describe('a tap before the first refresh (dc-1, critique finding 1)', () => {
  let unmap: () => void = () => undefined;
  beforeEach(() => {
    unmap = registerStoreMapping({
      slices: () => [{ screen: 'scene', apply: (value) => ({ ...(value as object), taken: true }) }],
      version: (change) => ({ screen: 'scene', read: (value) => (value as Record<string, number>)[change.versioned!] }),
    });
  });
  afterEach(() => unmap());

  async function onCopy() {
    await copy.write(stored('scene', { 'line-1': 3 }));
    const d = opening();
    const read = handRead<Record<string, unknown>>();
    d.store.subscribe('scene', read.reader, () => undefined);
    await flush();
    return { ...d, read };
  }

  it('shows at once, is sent only after the first answer, with the version from that answer', async () => {
    // Purpose: a tap on last week's value is checked against the fresh one: the database gets the fresh version.
    const d = await onCopy();
    void runCommand(registry, d.db, kit, take, { campaignId: CAMPAIGN, lineId: 'line-1', version: 3 });
    await flush();
    expect(d.store.snapshot('scene').value).toEqual({ 'line-1': 3, taken: true });
    expect(d.calls).toHaveLength(0);
    await d.read.answer(0, { value: { 'line-1': 5 }, tick: 8 });
    expect(d.calls.map((c) => c.args)).toEqual([{ line: 'line-1', seen: 5 }]);
  });

  it('goes back as unanswered, never sent, when the first read gets no answer', async () => {
    // Purpose: pst-9: with no fresh value to check it against, the tap is not saved and says so.
    const d = await onCopy();
    const done = runCommand(registry, d.db, kit, take, { campaignId: CAMPAIGN, lineId: 'line-1', version: 3 });
    await flush();
    await d.read.answer(0, null);
    await expect(done).resolves.toMatchObject({ ok: false, message: NO_ANSWER });
    expect(d.calls).toHaveLength(0);
    expect(lastWentBack(d.db, CAMPAIGN, 'line:line-1')).toMatchObject({ reason: 'no-answer' });
  });

  it('goes back as unanswered when the first read is still out at the limit', async () => {
    // Purpose: the wait for the fresh value ends too, after as long as a request's (TAP_LIMIT): the tap is not sent later.
    const d = await onCopy();
    const done = runCommand(registry, d.db, kit, take, { campaignId: CAMPAIGN, lineId: 'line-1', version: 3 });
    await flush();
    vi.advanceTimersByTime(TAP_LIMIT);
    await flush();
    await expect(done).resolves.toMatchObject({ ok: false, message: NO_ANSWER });
    expect(d.calls).toHaveLength(0);
  });

  it('has the whole limit for its save when the first read answers late', async () => {
    // Purpose: #2713: the limit counts from the send. Counted from before a slow read, it ended while the database could
    // still save the tap: the app said "Not saved" and the change was saved after that.
    const d = await onCopy();
    const ends: CommandResult<unknown>[] = [];
    void runCommand(registry, d.db, kit, take, { campaignId: CAMPAIGN, lineId: 'line-1', version: 3 }).then((end) => ends.push(end));
    await flush();
    vi.advanceTimersByTime(TAP_LIMIT - 1000);
    await d.read.answer(0, { value: { 'line-1': 5 }, tick: 8 });
    expect(d.calls).toHaveLength(1);
    vi.advanceTimersByTime(TAP_LIMIT - 1000);
    await flush();
    expect(ends).toEqual([]);
    expect(lastWentBack(d.db, CAMPAIGN, 'line:line-1')).toBeNull();
    // With no answer by the end of its own limit, it goes back as any tap does.
    vi.advanceTimersByTime(1000);
    await flush();
    expect(ends).toMatchObject([{ ok: false, message: NO_ANSWER }]);
  });

  it('is sent at once when the slice already holds a fresh answer', async () => {
    // Purpose: once the copy is replaced, taps go out in their own moment, as before.
    const d = await onCopy();
    await d.read.answer(0, { value: { 'line-1': 5 }, tick: 8 });
    void runCommand(registry, d.db, kit, take, { campaignId: CAMPAIGN, lineId: 'line-1', version: 5 });
    expect(d.calls.map((c) => c.args)).toEqual([{ line: 'line-1', seen: 5 }]);
  });
});

describe('an unversioned tap before the first refresh (⚑ 1 of #886, Francis: "Send it back if it changed")', () => {
  type Pack = { coin: number; note: string };
  let unmap: () => void = () => undefined;
  beforeEach(() => {
    unmap = registerStoreMapping({
      slices: (change) => [{ screen: 'pack', apply: (value) => ({ ...(value as Pack), coin: change.payload as number }) }],
      // No Undo: the check needs none (review of 12 Dec, finding 3).
      version: () => null,
    });
  });
  afterEach(() => unmap());

  async function onCopy() {
    await copy.write(stored('pack', { coin: 11, note: 'reeds' }));
    const d = opening();
    const read = handRead<Pack>();
    d.store.subscribe('pack', read.reader, () => undefined);
    await flush();
    return { ...d, read };
  }

  it('is sent after the first answer when its value is as the copy held it, though the rest changed', async () => {
    // Purpose: only the tap's own value is checked: a change elsewhere in the slice does not send it back.
    const d = await onCopy();
    void runCommand(registry, d.db, kit, setCoin, { campaignId: CAMPAIGN, coin: 10 });
    await flush();
    expect(d.store.snapshot<Pack>('pack').value?.coin).toBe(10);
    expect(d.calls).toHaveLength(0);
    await d.read.answer(0, { value: { coin: 11, note: 'reeds and rope' }, tick: 8 });
    expect(d.calls.map((c) => c.args)).toEqual([{ coin: 10 }]);
  });

  it('goes back with the stale toast, never sent, when its value changed since the copy', async () => {
    // Purpose: the copy showed 11 hit points, the GM dealt damage since (7): a tap of 10 must not overwrite the 7.
    const d = await onCopy();
    const done = runCommand(registry, d.db, kit, setCoin, { campaignId: CAMPAIGN, coin: 10 });
    await flush();
    await d.read.answer(0, { value: { coin: 7, note: 'reeds' }, tick: 8 });
    await expect(done).resolves.toMatchObject({ ok: false, reason: 'stale', message: "That's changed since. Here's the latest." });
    expect(d.calls).toHaveLength(0);
    expect(d.store.snapshot<Pack>('pack').value).toEqual({ coin: 7, note: 'reeds' });
    expect(lastWentBack(d.db, CAMPAIGN, 'coin:kit')).toMatchObject({ reason: 'refused', silent: false, message: "That's changed since. Here's the latest." });
  });

  it('checks a second tap made on the copy too, though its turn comes after the first answer', async () => {
    // Purpose: review of 12 Dec, finding 1: a tap queued behind another is checked against the copy it was made on,
    // not skipped because the slice is fresh by its turn.
    const d = await onCopy();
    const first = runCommand(registry, d.db, kit, setCoin, { campaignId: CAMPAIGN, coin: 10 });
    const second = runCommand(registry, d.db, kit, setCoin, { campaignId: CAMPAIGN, coin: 9 });
    await flush();
    await d.read.answer(0, { value: { coin: 7, note: 'reeds' }, tick: 8 });
    await expect(first).resolves.toMatchObject({ ok: false, reason: 'stale' });
    await expect(second).resolves.toMatchObject({ ok: false, reason: 'stale' });
    expect(d.calls).toHaveLength(0);
  });
});
