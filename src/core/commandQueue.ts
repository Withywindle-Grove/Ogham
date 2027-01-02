// The command queue (perf P7a, #730; docs/specs/performance-store.md, Taps shown at once; rulings pst-1, pst-2, pst-5,
// pst-9 of docs/design/rulings/perf-states-a-2026-12-06.md): a tap shown at once, before the database answers.
//
//   - A command may declare its change to the campaign store (Command.change in commands.ts): a neutral change naming
//     its campaign and the values it changes. The app maps it onto the store's slices (src/app/storePredictions.ts,
//     registered with `registerStoreMapping`); core never knows a slice's shape. With no mapping registered, nothing is
//     predicted and the command runs as before.
//   - One queue per device (database connection) and campaign, in order. While a predicted tap waits, every command of
//     that campaign joins it, Undo included; with none waiting, a command runs at once, exactly as before.
//   - The tap's change shows at once (the store's prediction); agreed, it is kept until a read holds it; refused or
//     unanswered, it goes back, and the went-back signal says why (refused or no answer) and whether silently (pst-5).
//   - No answer within TAP_LIMIT of the tap's send: its requests are cancelled, it is never sent again (no resend under
//     its first request id: ⚑ 3 and ⚑ 8, sitting B), and one read of each slice it changed follows. Inside the limit, a
//     request that the database undid as a deadlock's loser is sent again (deadlockFetch.ts): it never landed, so no
//     two copies overlap. A read that the tap waits for before its send has the same limit, on its own (#2713).
//   - A queued versioned tap (a move of an inventory line) takes its seen version at send time: from the previous
//     answer when that answer is of the same line, else from the first read sent after the previous answer (the
//     driver's advisor, option (b): no guessed version, no added read, no migration). The previous answer is the last
//     tap's that changed, or may have changed, the database: agreed, or no answer (whose own read follows it).
//   - Undo of a tap shown at once shows at once too (DC1, #884; src/core/tapUndo.ts, `showUndo` below).
//   - A tap of two requests (the GM's main advance: the clock, then the evening's camps; review B1 of the device copy
//     loop) says when its first has landed (RunMeta.landed): the limit then cancels nothing, and a later failure reads
//     its slices again. What it needs before its send (Command.ready: Next day's travel days) is read before its limit.
//   - A tap on a slice still showing the device copy (DC2, #886; dc-1) is sent after its first answer, its
//     version from that answer (storeCopy.ts, freshBeforeTap); no answer to that read: it goes back unanswered.
import { campaignStore } from './campaignStore.ts';
import type { HeldPrediction, StorePrediction } from './storeHeld.ts';
import { freshBeforeTap, movedUnder } from './storeCopy.ts';
import { versionAtSend, versionsAtSend, type LastAnswer } from './tapVersions.ts';
import { keepTap, newestTapOn, showUndoOn, takeShownUndo, type UndoWhere } from './tapUndo.ts';
import { stale, type CommandResult } from './commands.ts';
import type { Db } from './supabase.ts';

/** A command's change to the store, declared by its module: neutral, the app maps it onto the slices. */
export interface StoreChange {
  campaignId: string;
  /** The command's name: what the change is, for the app's mapping. */
  kind: string;
  /** The values it changes, each by a key the screens share (`hp:<character>`, `line:<line>`, `coin:<character>`). */
  values: string[];
  /** A versioned change: the row whose version it sends (an inventory line's id). */
  versioned?: string;
  /** The request id it is sent with (runCommand). */
  request?: string;
  /** What the mapping needs to make the change (the module's own shape). */
  payload: unknown;
}

/** How the app shows a change on the store's slices (src/app/storePredictions.ts). */
export interface StoreMapping {
  /** Each slice the change shows on, and the change made on its value. */
  slices(change: StoreChange): { screen: string; apply: StorePrediction }[];
  /** Where a versioned change's row's version is read: the slice, and the version in its value (undefined: not there). */
  version(change: StoreChange): { screen: string; read: (value: unknown) => number | undefined; versions?: (value: unknown) => Record<string, number> } | null;
  /** The Undo of a tap shown at once, on each slice, from each slice's value before the tap (`was`); null: it waits. */
  undo?(change: StoreChange, was: ReadonlyMap<string, unknown>): { screen: string; apply: StorePrediction }[] | null;
  /** The row the tap changes, as the log keeps it: a toast's Undo on that row finds the tap by it. */
  row?(change: StoreChange): { table: string; id: string } | null;
}

/**
 * How long a tap waits for its answer from its send, before it is cancelled (pst-9; the database stops at 8 s, but at
 * 30 s for a move of the clock and an Undo, 20270102002110: no step or Undo that is shown at once takes near 10 s).
 */
export const TAP_LIMIT = 10_000;

/** The no-answer toast's words (pst-9). */
export const NO_ANSWER = "Not saved: the server didn't answer.";

/** A value a tap had shown that went back. */
export interface WentBack {
  reason: 'refused' | 'no-answer';
  /** pst-5: a tap on something taken away goes back with no toast and no fade. */
  silent: boolean;
  /** The refusal's own words (untouched), or NO_ANSWER. */
  message: string;
  /** When it went back (ms since the epoch). */
  at: number;
}

/** What runCommand hands the queue for one run. */
export interface QueuedCommand<O> {
  db: Db;
  userId: string;
  campaignId: string;
  change: StoreChange | null;
  /**
   * Sends the command: cancelled with `signal`; with `version`, the seen version taken at send time; `landed`, which
   * its run calls once its first request has changed the database (RunMeta.landed); with `versions`, the other rows'
   * versions taken at send time from the same read (RunMeta.seenVersions; a Wield's put-away, #1064).
   */
  send: (signal: AbortSignal | undefined, version: number | undefined, landed?: () => void, versions?: Record<string, number>) => Promise<CommandResult<O>>;
  /** What the tap must have before its send (Command.ready): waited for in its turn, before its limit starts. */
  ready?: Promise<unknown> | null;
  /** The row and version an answer carries (a versioned command's). */
  answered?: (output: O) => { key: string; version: number } | null;
}

let mapping: StoreMapping | null = null;

/** The app's mapping of changes onto slices; gives back the function that takes it away. One at a time. */
export function registerStoreMapping(given: StoreMapping): () => void {
  mapping = given;
  return () => {
    if (mapping === given) mapping = null;
  };
}

class CommandQueue {
  private tail: Promise<void> = Promise.resolve();
  private pending = 0;
  private empties: (() => void)[] = [];
  /**
   * The latest tap of the queue that changed, or may have changed, the database (agreed, or no answer): its store, the
   * reads it had sent by then, and the row and version it answered. A refusal changed nothing and leaves it.
   */
  last: LastAnswer | null = null;
  private waiting = new Map<string, number[]>();
  private went = new Map<string, WentBack>();
  private listeners = new Set<() => void>();

  get busy(): boolean {
    return this.pending > 0;
  }

  /** Runs `start` once the commands before it have answered; into an empty queue, now (no wait). */
  add<O>(start: () => Promise<CommandResult<O>>): Promise<CommandResult<O>> {
    this.pending += 1;
    const run = this.pending === 1 ? start() : this.tail.then(start);
    this.tail = run.then(
      () => this.done(),
      () => this.done(),
    );
    return run;
  }

  private done() {
    this.pending -= 1;
    if (this.pending > 0) return;
    const empties = this.empties;
    this.empties = [];
    for (const empty of empties) empty();
  }

  whenEmpty(): Promise<void> {
    return this.pending === 0 ? Promise.resolve() : new Promise((resolve) => this.empties.push(resolve));
  }

  /** The tap waits on its values from now; gives back the function that ends it. */
  wait(values: string[]): () => void {
    const at = Date.now();
    for (const key of values) this.waiting.set(key, [...(this.waiting.get(key) ?? []), at]);
    this.tell();
    let ended = false;
    return () => {
      if (ended) return;
      ended = true;
      for (const key of values) {
        const left = [...(this.waiting.get(key) ?? [])];
        const mine = left.indexOf(at);
        if (mine >= 0) left.splice(mine, 1);
        if (left.length > 0) this.waiting.set(key, left);
        else this.waiting.delete(key);
      }
      this.tell();
    };
  }

  waitingSince(key: string): number | null {
    const times = this.waiting.get(key);
    return times && times.length > 0 ? Math.min(...times) : null;
  }

  wentBack(values: string[], went: Omit<WentBack, 'at'>) {
    const at = Date.now();
    for (const key of values) this.went.set(key, { ...went, at });
    this.tell();
  }

  lastWentBack(key: string): WentBack | null {
    return this.went.get(key) ?? null;
  }

  watch(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  private tell() {
    for (const listener of [...this.listeners]) listener();
  }
}

// One queue per database connection and campaign (the tests' worlds never share one).
const queues = new WeakMap<Db, Map<string, CommandQueue>>();

function queueOf(db: Db, campaignId: string, make: true): CommandQueue;
function queueOf(db: Db, campaignId: string, make: false): CommandQueue | undefined;
function queueOf(db: Db, campaignId: string, make: boolean): CommandQueue | undefined {
  let byCampaign = queues.get(db);
  if (!byCampaign) {
    if (!make) return undefined;
    byCampaign = new Map();
    queues.set(db, byCampaign);
  }
  let queue = byCampaign.get(campaignId);
  if (!queue && make) {
    queue = new CommandQueue();
    byCampaign.set(campaignId, queue);
  }
  return queue;
}

/**
 * Runs a command through its campaign's queue, or gives back null for runCommand to run it at once as before: a command
 * with no change to show (or no mapping registered) while nothing waits.
 */
export function enqueueCommand<O>(job: QueuedCommand<O>): Promise<CommandResult<O>> | null {
  const shown = job.change !== null && mapping !== null ? { change: job.change, mapping } : null;
  if (!shown && !queueOf(job.db, job.campaignId, false)?.busy) return null;
  const queue = queueOf(job.db, job.campaignId, true);
  return shown ? predicted(queue, job, shown.change, shown.mapping) : queue.add(() => plain(job));
}

/** A command that shows nothing, run in its turn. It is no move's previous answer: it may write nothing, so no read need follow. */
function plain<O>(job: QueuedCommand<O>): Promise<CommandResult<O>> {
  return job.send(undefined, undefined);
}

/** The slices a change shows on; a mapping that fails shows it on none (the command still runs). */
function slicesOf(map: StoreMapping, change: StoreChange): ReturnType<StoreMapping['slices']> {
  try {
    return map.slices(change);
  } catch {
    return [];
  }
}

/** A tap shown at once: predicted now, sent in its turn, kept or taken back on its answer. */
function predicted<O>(queue: CommandQueue, job: QueuedCommand<O>, change: StoreChange, map: StoreMapping): Promise<CommandResult<O>> {
  const store = campaignStore(job.db, job.userId, change.campaignId);
  // An Undo shown at once (DC1) was predicted at its tap: its run takes those over. Any other tap is predicted now.
  const undo = takeShownUndo(change);
  let held: { screen: string; held: HeldPrediction }[];
  let stopWaiting: () => void;
  let wentBack: () => void;
  // An unversioned tap made on the copy (none for an Undo shown at once): its changes, each slice's copy at the tap, and
  // the wait for their first answers, started at the tap, so a tap queued or sent late is still checked (review of 12 Dec).
  let mine: ReturnType<StoreMapping['slices']> = [];
  const copy = new Map<string, unknown>();
  const early = new AbortController();
  let onCopy: ReturnType<typeof freshBeforeTap> = null;
  if (undo) ({ held, stopWaiting, wentBack } = undo);
  else {
    const slices = slicesOf(map, change);
    if (change.versioned === undefined) for (const { screen } of slices) if (store.showsCopy(screen)) copy.set(screen, store.copyShown(screen));
    if (copy.size > 0) [mine, onCopy] = [slices, freshBeforeTap(store, [...copy.keys()], early.signal)];
    const was = new Map(slices.flatMap(({ screen }) => (store.snapshot(screen).status === 'read' ? [[screen, store.snapshot(screen).value] as const] : [])));
    held = slices.map(({ screen, apply }) => ({ screen, held: store.predict(screen, apply) }));
    stopWaiting = queue.wait(change.values);
    wentBack = keepTap(queue, store, change, was);
  }
  return queue.add(async () => {
    // What the tap must have before its send (review B1: Next day's travel days) is read outside its limit.
    if (job.ready) await job.ready.catch(() => undefined);
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Once a request of the tap has changed the database (a tap of two requests), the limit no longer cancels it.
    let landed = false;
    const limit = () => {
      clearTimeout(timer);
      return new Promise<'no answer'>((resolve) => (timer = setTimeout(() => resolve('no answer'), TAP_LIMIT)));
    };
    let deadline = limit();
    try {
      // A slice still showing the device copy is read first (dc-1); with none, nothing waits.
      const where = change.versioned === undefined ? null : map.version(change);
      const waits = onCopy ?? freshBeforeTap(store, [...held.map(({ screen }) => screen), ...(where ? [where.screen] : [])], controller.signal);
      const fresh = waits ? await Promise.race([waits, deadline]) : null;
      const freshValue = fresh instanceof Map && where && fresh.has(where.screen) ? { value: fresh.get(where.screen) } : null;
      // An unversioned tap made on the copy whose values changed since is not sent: it goes back (⚑ 1 of #886, pst-1).
      if (fresh instanceof Map && !where && movedUnder(mine, copy, fresh)) {
        for (const { held: h } of held) h.drop();
        wentBack();
        const result = stale<O>();
        queue.wentBack(change.values, { reason: 'refused', silent: false, message: result.ok ? '' : result.message });
        stopWaiting();
        return result;
      }
      // Into an empty queue with nothing to wait for, the tap is sent now, in the tap's own moment.
      const wanted = fresh === 'no answer' ? 'no answer' : freshValue && where ? where.read(freshValue.value) : versionAtSend(queue, job, change, map, controller.signal);
      const version = wanted instanceof Promise ? await Promise.race([wanted, deadline]) : wanted;
      // The other rows' versions it sends (a Wield's put-away, #1064), from the read its own row's waited for.
      const versions = version === 'no answer' ? undefined : freshValue && where?.versions ? where.versions(freshValue.value) : versionsAtSend(queue, job, change, map);
      // The reads sent before the tap went out: a read sent after this, before the answer, was sent while it was out.
      const outFrom = store.readsSent();
      // The limit counts from the send (#2713): a slow read before it takes nothing from the request's own time.
      if (version !== 'no answer') deadline = limit();
      const sent = version === 'no answer' ? null : job.send(controller.signal, version, () => (landed = true), versions);
      const result = sent === null ? 'no answer' : await Promise.race([sent, deadline.then<CommandResult<O> | 'no answer'>((none) => (landed ? sent : none))]);
      if (result === 'no answer') {
        controller.abort();
        for (const { held: h } of held) h.drop();
        wentBack();
        queue.wentBack(change.values, { reason: 'no-answer', silent: false, message: NO_ANSWER });
        // It may have landed: the mark is taken before the read that follows, so a move behind it waits for that read.
        queue.last = { store, mark: store.readsSent(), version: null };
        // One read of each slice follows; the value waits for it (it shows the tap if the tap did land).
        void Promise.all(held.map(({ screen }) => store.afterRead(screen, { ask: true }))).then(stopWaiting);
        // No request id: the tap is never sent again under its first one.
        return { ok: false, reason: 'failed', message: NO_ANSWER };
      }
      if (result.ok) {
        queue.last = { store, mark: store.readsSent(), version: job.answered?.(result.value) ?? null };
        for (const { held: h } of held) h.keep();
        // P7a ⚑ 1, ruled (b): a read of a slice sent while the tap was out may already hold its write, and its tick then
        // sends none after the answer: one read is asked, which ends the kept prediction (and is the one a queued move
        // waits for). Asked after the mark and the keep, so it counts as sent after the answer. None in the common path.
        for (const { screen } of held) if (store.sentSeq(screen) > outFrom) void store.afterRead(screen, { ask: true });
        stopWaiting();
        return result;
      }
      if (landed) {
        // Its first request changed the database and a later one failed (review B1): not a refusal. Its slices are read
        // again, as after no answer, and the value waits for that read; a move behind it waits for it too.
        for (const { held: h } of held) h.drop();
        wentBack();
        queue.wentBack(change.values, { reason: 'refused', silent: false, message: result.message });
        queue.last = { store, mark: store.readsSent(), version: null };
        void Promise.all(held.map(({ screen }) => store.afterRead(screen, { ask: true }))).then(stopWaiting);
        return result;
      }
      const silent = await takenAway(store, held, result, deadline);
      for (const { held: h } of held) h.drop();
      wentBack();
      queue.wentBack(change.values, { reason: 'refused', silent, message: result.message });
      stopWaiting();
      return result;
    } finally {
      clearTimeout(timer);
      early.abort();
    }
  });
}

/**
 * pst-5: was the refused tap on something taken away? Yes when a slice it changed holds the refused marker at its
 * answer; on a refusal for want of right (errcode 42501, `not-allowed`), each slice is read and the answer decides.
 */
async function takenAway(
  store: ReturnType<typeof campaignStore>,
  held: { screen: string }[],
  result: { reason: string },
  deadline: Promise<'no answer'>,
): Promise<boolean> {
  if (held.some(({ screen }) => store.snapshot(screen).status === 'refused')) return true;
  if (result.reason !== 'not-allowed' || held.length === 0) return false;
  const reads = await Promise.race([Promise.all(held.map(({ screen }) => store.afterRead(screen, { ask: true }))), deadline]);
  return reads !== 'no answer' && reads.some((read) => read?.answer === 'refused');
}

/**
 * A toast's Undo of a tap shown at once (DC1, #884; src/core/tapUndo.ts): shows the Undo of this person's newest
 * predicted tap of `kind` on the row or value now. Gives back the change to hand `event.undo` (its input's `shown`), or
 * null (no such tap, no Undo for its group, or no mapping registered): the Undo then runs as before.
 */
export function showUndo(db: Db, userId: string, campaignId: string, kind: string, where: UndoWhere): StoreChange | null {
  const queue = queueOf(db, campaignId, false);
  return mapping && queue ? showUndoOn(queue, campaignStore(db, userId, campaignId), mapping, kind, where) : null;
}

/** The request of this person's newest tap of `kind` shown at once on this value: read at the tap, for its own toast's Undo. */
export function tapRequest(db: Db, userId: string, campaignId: string, kind: string, value: string): string | undefined {
  const queue = queueOf(db, campaignId, false);
  return mapping && queue ? newestTapOn(queue, campaignStore(db, userId, campaignId), mapping, kind, { value })?.change.request : undefined;
}

/** When the oldest tap still waiting on this value was made (ms since the epoch), or null (pst-2's tag, P7b). */
export function waitingSince(db: Db, campaignId: string, key: string): number | null {
  return queueOf(db, campaignId, false)?.waitingSince(key) ?? null;
}

/** The newest time this value went back after a tap shown at once (pst-1, pst-5, pst-8, pst-9; P7b), or null. */
export function lastWentBack(db: Db, campaignId: string, key: string): WentBack | null {
  return queueOf(db, campaignId, false)?.lastWentBack(key) ?? null;
}

/** `listener` is told whenever a value starts or stops waiting, or goes back. Gives back the function that stops it. */
export function watchTaps(db: Db, campaignId: string, listener: () => void): () => void {
  return queueOf(db, campaignId, true).watch(listener);
}

/** Resolves once nothing of this campaign waits in the queue (for Undo's lookup of the latest change, P7b). */
export function whenQueueEmpty(db: Db, campaignId: string): Promise<void> {
  return queueOf(db, campaignId, false)?.whenEmpty() ?? Promise.resolve();
}
