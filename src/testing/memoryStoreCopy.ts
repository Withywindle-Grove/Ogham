// An in-memory stand-in for the device copy (DC2, #886; the port is src/core/storeCopy.ts; the app's store is
// src/app/storeCopyDexie.ts): the same calls, no IndexedDB. It keeps what was written, so a test can say what was stored
// and what was not, and it can be broken (a device that refuses storage) or slow (a read the test answers by hand).
import type { CopiedSlice } from '../core/storeCopy.ts';
import type { DeviceCopyStore } from '../app/packCache.ts';

export interface MemoryStoreCopy extends DeviceCopyStore {
  /** What the copy holds, by person, campaign and slice. */
  records: Map<string, CopiedSlice>;
  /** Every write asked for, in order (a prediction must never be among them). */
  writes: CopiedSlice[];
  /** Set to make every call fail. */
  broken: boolean;
  /** Set to hold each read until `release()`. */
  holdReads: boolean;
  /** Answers the reads held so far. */
  release(): void;
}

const key = (userId: string, campaignId: string, slice: string) => [userId, campaignId, slice].join('|');
const copy = <T>(value: T): T => structuredClone(value);

export function memoryStoreCopy(): MemoryStoreCopy {
  const records = new Map<string, CopiedSlice>();
  const held: (() => void)[] = [];
  const failIfBroken = () => {
    if (store.broken) throw new Error('storage refused');
  };
  const store: MemoryStoreCopy = {
    records,
    writes: [],
    broken: false,
    holdReads: false,
    release: () => {
      for (const done of held.splice(0)) done();
    },
    read: async (userId, campaignId) => {
      failIfBroken();
      // What the disk held when asked: a read held past a delete still answers with it, as a slow transaction would.
      const found = [...records.values()].filter((r) => r.userId === userId && r.campaignId === campaignId).map(copy);
      if (store.holdReads) await new Promise<void>((done) => held.push(done));
      return found;
    },
    write: async (record) => {
      failIfBroken();
      store.writes.push(copy(record));
      records.set(key(record.userId, record.campaignId, record.slice), copy(record));
    },
    campaigns: async (userId) => {
      failIfBroken();
      const newest = new Map<string, string>();
      for (const r of records.values()) if (r.userId === userId && (newest.get(r.campaignId) ?? '') < r.savedAt) newest.set(r.campaignId, r.savedAt);
      return [...newest].map(([campaignId, savedAt]) => ({ campaignId, savedAt }));
    },
    dropCampaign: async (userId, campaignId) => {
      failIfBroken();
      for (const [k, r] of records) if (r.userId === userId && r.campaignId === campaignId) records.delete(k);
    },
    dropAll: async () => {
      failIfBroken();
      records.clear();
    },
  };
  return store;
}
