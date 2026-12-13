// The device copy's port (DC2, #886; docs/specs/device-copy.md, The device copy (dc-1)): what the campaign store keeps
// of each slice's last answer on the device, so a campaign opens at once from what this device saw last time.
//
// Core defines the port; the app gives it a Dexie implementation under the pack cache's owner rule (src/app/packCache.ts,
// `deviceCopy`; src/app/storeCopyDexie.ts is the only file that imports Dexie for it); unit tests give it a memory one
// (src/testing/memoryStoreCopy.ts). With none registered, the store reads the network only, as before the copy.
//
//   - A record per person, campaign and slice, the slice by its name: any slice is kept, with no list of slices. What is
//     kept is the answer's value, or its `kept` where the value holds functions (IndexedDB keeps no function): then the
//     slice's reader makes the value again from it (`fromKept`). A value that can't be kept is simply not written.
//   - Written only from a read's answer (the database's truth), never from a prediction (campaignStore.ts).
//   - Any failure is the port's own: a read that fails gives back none, a write that fails is dropped. The store never
//     waits for a write.
//
// Below the port: what one campaign store keeps of its copy (CopyKeeper), and a tap's wait for the fresh value
// (freshBeforeTap, for commandQueue.ts).
import type { CampaignStore } from './campaignStore.ts';

/** One slice's last answer as this device was sent it. */
export interface CopiedSlice {
  userId: string;
  campaignId: string;
  /** The slice's name (the store's screen key: `scene_for_players`, …). */
  slice: string;
  value: unknown;
  /** The tick the answer was read at. */
  tick: number;
  /** When it was saved (ISO). */
  savedAt: string;
}

/** The device copy, as the campaign store uses it. */
export interface StoreCopy {
  /** This person's stored slices of a campaign (none: nothing stored, someone else's device, or a failure). */
  read(userId: string, campaignId: string): Promise<CopiedSlice[]>;
  /** Stores one slice's answer, for the person the device belongs to (else nothing). */
  write(record: CopiedSlice): Promise<void>;
  /** A campaign's slices go (a refused read: pst-5). */
  dropCampaign(userId: string, campaignId: string): Promise<void>;
  /** Every slice goes. */
  dropAll(): Promise<void>;
}

let registered: StoreCopy | null = null;

/** The app's device copy; gives back the function that takes it away. One at a time. */
export function registerStoreCopy(copy: StoreCopy): () => void {
  registered = copy;
  return () => {
    if (registered === copy) registered = null;
  };
}

/** The device copy registered, or null (the network only). */
export function storeCopy(): StoreCopy | null {
  return registered;
}

/** How long after an answer the store writes it to the device copy (ms): answers in that time make one write each (dc-1). */
export const COPY_WRITE_AFTER = 1000;

/**
 * One campaign store's device copy, for one person and campaign: read once at the store's start, written after
 * answers (coalesced), dropped on a refusal. Every failure is swallowed here: the store reads the network as before.
 */
export class CopyKeeper {
  private copied = new Map<string, unknown>();
  private unwritten = new Map<string, () => { value: unknown; tick: number } | null>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  /** Raised by a clear: a copy read before it is dropped. */
  private generation = 0;

  // Plain fields, not parameter properties: Node's type stripping runs this file for the pack checker.
  private readonly userId: string;
  private readonly campaignId: string;
  constructor(userId: string, campaignId: string) {
    [this.userId, this.campaignId] = [userId, campaignId];
  }

  /** Reads the copy once; `loaded` is told when it is in (not after a clear, nor when it fails). */
  load(loaded: () => void): void {
    const copy = this.port();
    if (!copy) return;
    const generation = this.generation;
    this.safely(() =>
      copy.read(this.userId, this.campaignId).then((records) => {
        if (generation !== this.generation || !Array.isArray(records)) return;
        for (const record of records as Partial<CopiedSlice>[]) {
          // A record the store can't use (no slice name, no value) is skipped, never shown.
          if (typeof record?.slice !== 'string' || record.value === undefined || record.value === null) continue;
          this.copied.set(record.slice, record.value);
        }
        loaded();
      }),
    );
  }

  /** The slice's stored value, made again by `fromKept` where its reader keeps something else (undefined: none). */
  stored(slice: string, fromKept?: (kept: unknown, campaignId: string) => unknown): unknown {
    const kept = this.copied.get(slice);
    if (kept === undefined || !fromKept) return kept;
    try {
      return fromKept(kept, this.campaignId) ?? undefined;
    } catch {
      return undefined;
    }
  }

  /**
   * The slice answered: once the burst settles (COPY_WRITE_AFTER), after its screen has shown the answer, it is written
   * if `current` still says it is the slice's own answer (a later one has its own write).
   */
  answered(slice: string, answer: { value: unknown; tick: number; kept?: unknown }, current: () => boolean): void {
    if (!this.port()) return;
    const kept = 'kept' in answer ? answer.kept : answer.value;
    this.unwritten.set(slice, () => (current() ? { value: kept, tick: answer.tick } : null));
    if (this.timer !== null) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      const copy = this.port();
      const due = [...this.unwritten];
      this.unwritten.clear();
      const savedAt = new Date().toISOString();
      for (const [name, now] of due) {
        const kept = now();
        if (copy && kept) this.safely(() => copy.write({ userId: this.userId, campaignId: this.campaignId, slice: name, value: kept.value, tick: kept.tick, savedAt }));
      }
    }, COPY_WRITE_AFTER);
  }

  /** A refused read: the campaign's copy goes, here and on the device (pst-5). */
  refused(): void {
    // A copy read still out is dropped too: nothing of the campaign shows after a refusal.
    this.generation += 1;
    this.copied.clear();
    this.unwritten.clear();
    const copy = this.port();
    if (copy) this.safely(() => copy.dropCampaign(this.userId, this.campaignId));
  }

  /** The store was cleared (sign-out, another person): nothing read or waiting is used. */
  clear(): void {
    this.generation += 1;
    this.copied.clear();
    this.unwritten.clear();
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  private port(): StoreCopy | null {
    return this.userId === '' ? null : registered;
  }

  private safely(work: () => Promise<unknown>): void {
    try {
      void work().catch(() => undefined);
    } catch {
      // Any failure of the copy is ignored (dc-1).
    }
  }
}

/**
 * A tap on slices that still show the copy (dc-1, critique finding 1): null when none of `screens` does (nothing
 * waits, the tap goes now). Else the first answer of each in turn: the values of those that answered with one, by
 * slice; 'no answer' when a read got none. A read is sent where none is out.
 */
export function freshBeforeTap(store: CampaignStore, screens: string[], signal: AbortSignal): Promise<Map<string, unknown> | 'no answer'> | null {
  const waiting = [...new Set(screens)].filter((screen) => store.showsCopy(screen));
  if (waiting.length === 0) return null;
  return (async () => {
    const values = new Map<string, unknown>();
    for (const screen of waiting) {
      if (!store.showsCopy(screen)) continue;
      const out = store.sentSeq(screen) > store.answeredSeq(screen);
      const read = await store.afterRead(screen, out ? { after: store.sentSeq(screen) - 1, signal } : { ask: true, signal });
      if (read?.answer === null) return 'no answer';
      if (read && read.answer !== 'refused') values.set(screen, read.answer.value);
    }
    return values;
  })();
}

/**
 * Whether an unversioned tap made on the copy touches a value that moved since (⚑ 1 of #886, Francis: "Send it back if
 * it changed"; review of 12 Dec, findings 2 and 3). The places the tap's own change sets, made over the copy (`copy`:
 * each slice's copy at the tap, with no tap made), and the places that moved between that copy and the fresh answer,
 * share one: one is the other or holds it. No Undo is needed, and a relative tap (a spend) goes back only when what it
 * changes moved. Rows of a list are matched by their `id`; another list whose length changed counts as moved as a
 * whole. A change that fails counts as unchanged.
 */
export function movedUnder(changes: readonly { screen: string; apply: (value: unknown) => unknown }[], copy: ReadonlyMap<string, unknown>, fresh: ReadonlyMap<string, unknown>): boolean {
  try {
    return changes.some(({ screen, apply }) => {
      if (!copy.has(screen) || !fresh.has(screen)) return false;
      const before = copy.get(screen);
      const mine = placesMoved(before, apply(before));
      const theirs = placesMoved(before, fresh.get(screen));
      return mine.some((m) => theirs.some((t) => holds(m, t) || holds(t, m)));
    });
  } catch {
    return false;
  }
}

const holds = (outer: readonly unknown[], inner: readonly unknown[]) => outer.length <= inner.length && outer.every((key, i) => Object.is(key, inner[i]));
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !(v instanceof Map) && !(v instanceof Set);

/** Whether every row of a list has a string `id` (a list of rows, matched by it: review of 12 Dec, nit a). */
const byId = (list: unknown[]): list is { id: string }[] => list.length > 0 && list.every((row) => isRecord(row) && typeof row.id === 'string');

/** The places (key paths) where `a` and `b` differ: into Maps, plain objects, lists of rows by id, and lists of the same length. */
function placesMoved(a: unknown, b: unknown, at: readonly unknown[] = [], out: unknown[][] = []): unknown[][] {
  if (sameValue(a, b)) return out;
  if (a instanceof Map && b instanceof Map) {
    for (const key of new Set([...a.keys(), ...b.keys()])) placesMoved(a.get(key), b.get(key), [...at, key], out);
  } else if (Array.isArray(a) && Array.isArray(b) && byId(a) && byId(b)) {
    placesMoved(new Map(a.map((row) => [row.id, row])), new Map(b.map((row) => [row.id, row])), at, out);
  } else if (isRecord(a) && isRecord(b) && Array.isArray(a) === Array.isArray(b) && (!Array.isArray(a) || a.length === (b as unknown as unknown[]).length)) {
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) placesMoved(a[key], b[key], [...at, key], out);
  } else out.push([...at]);
  return out;
}

/** Two slice values hold the same: plain data, arrays, Maps and Sets by content; functions and anything else by identity. */
function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (a instanceof Map || b instanceof Map) {
    if (!(a instanceof Map && b instanceof Map) || a.size !== b.size) return false;
    return [...a].every(([key, value]) => b.has(key) && sameValue(value, b.get(key)));
  }
  if (a instanceof Set || b instanceof Set) return a instanceof Set && b instanceof Set && a.size === b.size && [...a].every((value) => b.has(value));
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every((key) => Object.prototype.hasOwnProperty.call(b, key) && sameValue((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]));
}
