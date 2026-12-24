// The device copy's store on the device (DC2, #886; dc-1): IndexedDB through Dexie, its own database beside the pack
// cache's `grimoire-packs`. Reached only through packCache.ts (`deviceCopy`), which keeps the one owner rule for both.
// The only file that imports Dexie for the copy. Two tables, keyed by person first: each slice's last answer, and when
// each campaign's copy was last saved (for CAMPAIGNS_KEPT).
import Dexie, { type Table } from 'dexie';
import type { CopiedSlice } from '../core/storeCopy.ts';
import type { DeviceCopyStore } from './packCache.ts';

/**
 * The copy's format, as the pack cache's CACHE_FORMAT: a new slice shape is a new number, whose Dexie version clears
 * every table on the next start. Bumped by hand: a store read function whose answer's shape changes bumps it in the
 * same change. For the slices kept finished (no `kept`), storeCopyFormat.test.ts holds their shape beside this number;
 * a slice kept as sent (its `kept`, read again by its `fromKept`) is made again by today's code, so only a changed
 * answer needs a bump. 1: the first (DC2). 2: the GM's Scene kept as sent, no longer finished (#1987).
 */
export const COPY_FORMAT = 2;

type CopyDb = Dexie & {
  slices: Table<CopiedSlice, [string, string, string]>;
  campaigns: Table<{ userId: string; campaignId: string; savedAt: string }, [string, string]>;
};

/** Opens the device's copy (`grimoire-copy`). */
export async function dexieStoreCopy(): Promise<DeviceCopyStore> {
  const db = new Dexie('grimoire-copy') as CopyDb;
  db.version(COPY_FORMAT)
    .stores({ slices: '[userId+campaignId+slice], [userId+campaignId]', campaigns: '[userId+campaignId], userId' })
    // An older format's records are never read: every table is cleared.
    .upgrade(async (tx) => {
      await tx.table('slices').clear();
      await tx.table('campaigns').clear();
    });
  await db.open();
  return {
    read: (userId, campaignId) => db.slices.where('[userId+campaignId]').equals([userId, campaignId]).toArray(),
    write: async (record) => {
      await db.transaction('rw', db.slices, db.campaigns, async () => {
        await db.slices.put(record);
        await db.campaigns.put({ userId: record.userId, campaignId: record.campaignId, savedAt: record.savedAt });
      });
    },
    campaigns: (userId) => db.campaigns.where('userId').equals(userId).toArray(),
    dropCampaign: async (userId, campaignId) => {
      await db.transaction('rw', db.slices, db.campaigns, async () => {
        await db.slices.where('[userId+campaignId]').equals([userId, campaignId]).delete();
        await db.campaigns.delete([userId, campaignId]);
      });
    },
    dropAll: async () => {
      await db.transaction('rw', db.slices, db.campaigns, async () => {
        await db.slices.clear();
        await db.campaigns.clear();
      });
    },
  };
}
