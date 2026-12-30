// The pack cache's store on the device: IndexedDB through Dexie (02, Local data). Reached only through packCache.ts,
// which the signed-in screens' code holds (App.tsx loads it lazily), so the sign-in screen never downloads Dexie.
// Four tables: whose the store is, each campaign's small reads, each pack's entries and its printed sheet's empty pages,
// all keyed by person first.
import Dexie, { type Table } from 'dexie';
import type { Owner, PackStore, StoredCampaign, StoredPack, StoredSheetPage } from './packCache.ts';

type OwnerRow = Owner & { id: 'device' };

type PackDb = Dexie & {
  owner: Table<OwnerRow, string>;
  campaigns: Table<StoredCampaign, [string, string]>;
  packs: Table<StoredPack, [string, string, string]>;
  sheetPages: Table<StoredSheetPage, [string, string, string, string]>;
};

/**
 * Opens the device's store (`grimoire-packs`). A schema change here is a new Dexie version; one that changes what a table
 * holds clears it, one that only adds a table does not.
 */
export async function dexiePackStore(): Promise<PackStore> {
  const db = new Dexie('grimoire-packs') as PackDb;
  db.version(1).stores({
    owner: 'id',
    campaigns: '[userId+campaignId], userId',
    packs: '[userId+campaignId+packId], [userId+campaignId]',
  });
  // The printed sheet's pages (PRS5): a table more; what the others hold stays good.
  db.version(2).stores({ sheetPages: '[userId+campaignId+packId+imageId], [userId+campaignId+packId], [userId+campaignId]' });
  await db.open();
  return {
    owner: async () => {
      const row = await db.owner.get('device');
      return row ? { userId: row.userId, format: row.format } : null;
    },
    setOwner: async (owner) => {
      if (owner) await db.owner.put({ id: 'device', ...owner });
      else await db.owner.delete('device');
    },
    getCampaign: (userId, campaignId) => db.campaigns.get([userId, campaignId]),
    putCampaign: async (record) => {
      await db.campaigns.put(record);
    },
    listCampaigns: (userId) => db.campaigns.where('userId').equals(userId).toArray(),
    listPacks: (userId, campaignId) => db.packs.where('[userId+campaignId]').equals([userId, campaignId]).toArray(),
    putPack: async (record) => {
      await db.packs.put(record);
    },
    listSheetPages: (userId, campaignId, packId) => db.sheetPages.where('[userId+campaignId+packId]').equals([userId, campaignId, packId]).toArray(),
    putSheetPage: async (page) => {
      await db.sheetPages.put(page);
    },
    dropSheetPage: (userId, campaignId, packId, imageId) => db.sheetPages.delete([userId, campaignId, packId, imageId]),
    dropPack: async (userId, campaignId, packId) => {
      await db.transaction('rw', db.packs, db.sheetPages, async () => {
        await db.packs.delete([userId, campaignId, packId]);
        await db.sheetPages.where('[userId+campaignId+packId]').equals([userId, campaignId, packId]).delete();
      });
    },
    dropCampaign: async (userId, campaignId) => {
      await db.transaction('rw', db.campaigns, db.packs, db.sheetPages, async () => {
        await db.sheetPages.where('[userId+campaignId]').equals([userId, campaignId]).delete();
        await db.packs.where('[userId+campaignId]').equals([userId, campaignId]).delete();
        await db.campaigns.delete([userId, campaignId]);
      });
    },
    dropAll: async () => {
      await db.transaction('rw', db.owner, db.campaigns, db.packs, db.sheetPages, async () => {
        await db.sheetPages.clear();
        await db.packs.clear();
        await db.campaigns.clear();
        await db.owner.clear();
      });
    },
  };
}
