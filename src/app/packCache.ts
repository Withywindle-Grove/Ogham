// The on-device pack cache (performance report fix 2(b), docs/plans/perf-pack-cache.md; ruled 2026-11-07): each
// campaign's setting rules, stored on the device in IndexedDB (Dexie), per person and per pack, each copy stamped
// with the pack's content stamp and the campaign's seen stamp. The reading itself (which stamps are current, what to
// download, what to store) is `loadCampaignPacksAndEntries` in campaignSetting.ts; this file is the store and its
// rules about whose it is:
//   * one person's copies on a device at a time: the store remembers whose it is (`claimDevice`), and a different
//     person signing in deletes every copy before anything is read or written (hard rule 5: a GM's copy, with its
//     hidden fields, can never be read by a player on the GM's tablet);
//   * a copy is written only for the person the store belongs to at that moment (`storePack`): a download that
//     finishes after the person changed is thrown away;
//   * a new cache format (CACHE_FORMAT) deletes everything; so does sign-out (`releaseDevice`);
//   * a printed sheet's empty pages (PRS5 of docs/specs/print-sheets.md) are kept beside the pack's copy and go with it;
//   * a failed read or write (private browsing, storage full or refused, no IndexedDB) is ignored: the app runs on the
//     downloaded copy, as before the cache.
// Only packCacheDexie.ts imports Dexie, and only this file uses it (a source test pins both). Unit tests use
// `memoryPackStore` (src/testing).
//
// The campaign store's device copy (DC2, #886; dc-1; `deviceCopy` below) lives beside it, in its own Dexie database
// (storeCopyDexie.ts), under the same owner: `claimDevice` and `releaseDevice` clear it too, it is read and written
// only for the person the device belongs to, a campaign no longer listed loses it (`keepOnlyCampaigns`), and only the
// CAMPAIGNS_KEPT most recently saved are kept. Unit tests use `memoryStoreCopy` (src/testing).
import type { CopiedSlice, StoreCopy } from '../core/storeCopy.ts';
import type { CalendarRow, CampaignEntry, CampaignPack } from '../modules/library/campaignPacks.ts';
import { dexiePackStore } from './packCacheDexie.ts';
import { dexieStoreCopy } from './storeCopyDexie.ts';

/**
 * The store's format. A new number deletes every stored copy on the next start (one re-download after that update).
 * 2: entries are read by campaign (`campaign_library`, hd-2): a copy stored under the older read could hold an item
 * another campaign had opened.
 * 3: each pack in a stored packs list carries its format version (place-words E-D5), which says how its places'
 * `type` reads (`placeTypeOf`): a copy stored before it could serve an older pack's places offline in the wrong words.
 */
export const CACHE_FORMAT = 3;
/** How many campaigns one person keeps on a device: beyond the most recently opened, the oldest go (chosen; rarely reached). */
export const CAMPAIGNS_KEPT = 5;

/** One campaign's small reads, as received: the packs list with its stamps, the settings and the calendar rows. */
export interface StoredCampaign {
  userId: string;
  campaignId: string;
  /** The packs list as the database gave this person, top of the stack first. */
  packs: CampaignPack[];
  seenRev: number;
  /** When the packs list was stored (ISO); what "Setting rules as of <date>" reads, offline. */
  savedAt: string;
  /** When the campaign was last opened on this device (ISO), for CAMPAIGNS_KEPT. */
  openedAt: string;
  /** The campaign's settings as read (null: not stored yet). */
  settings: Record<string, unknown> | null;
  /** The players' calendar rows as received (null: not stored yet; [] when the read returned none). */
  calendarRows: CalendarRow[] | null;
}

/** One pack's entries as the database sent this person, with the stamps they were read under. */
export interface StoredPack {
  userId: string;
  campaignId: string;
  packId: string;
  contentRev: number;
  seenRev: number;
  /** The known-items stamp the entries were patched up to (ST2, #1199); a copy stored before it has none, read as 0. */
  knownRev?: number;
  savedAt: string;
  entries: CampaignEntry[];
}

/** One empty page of a pack's printed sheet, kept after the first print (PRS5 of docs/specs/print-sheets.md). */
export interface StoredSheetPage {
  userId: string;
  campaignId: string;
  packId: string;
  imageId: string;
  /** The pack's content stamp it was printed under: with no connection, a page of another stamp is not this sheet's. */
  contentRev: number;
  /** The file's last save in the store: a page saved again since is downloaded again. */
  savedAt: string;
  jpeg: ArrayBuffer;
}

export interface Owner {
  userId: string;
  format: number;
}

/** The store, as the cache uses it. A Dexie adapter in the app; an in-memory one in unit tests. */
export interface PackStore {
  owner(): Promise<Owner | null>;
  setOwner(owner: Owner | null): Promise<void>;
  getCampaign(userId: string, campaignId: string): Promise<StoredCampaign | undefined>;
  putCampaign(record: StoredCampaign): Promise<void>;
  listCampaigns(userId: string): Promise<StoredCampaign[]>;
  listPacks(userId: string, campaignId: string): Promise<StoredPack[]>;
  putPack(record: StoredPack): Promise<void>;
  listSheetPages(userId: string, campaignId: string, packId: string): Promise<StoredSheetPage[]>;
  putSheetPage(page: StoredSheetPage): Promise<void>;
  dropSheetPage(userId: string, campaignId: string, packId: string, imageId: string): Promise<void>;
  /** The pack's entries and its sheet's pages. */
  dropPack(userId: string, campaignId: string, packId: string): Promise<void>;
  /** The campaign's small reads, its packs and their sheets' pages. */
  dropCampaign(userId: string, campaignId: string): Promise<void>;
  dropAll(): Promise<void>;
}

/** A store that keeps nothing: where IndexedDB is missing or refused, the app runs on the downloaded copy. */
const noStore: PackStore = {
  owner: async () => null,
  setOwner: async () => undefined,
  getCampaign: async () => undefined,
  putCampaign: async () => undefined,
  listCampaigns: async () => [],
  listPacks: async () => [],
  putPack: async () => undefined,
  listSheetPages: async () => [],
  putSheetPage: async () => undefined,
  dropSheetPage: async () => undefined,
  dropPack: async () => undefined,
  dropCampaign: async () => undefined,
  dropAll: async () => undefined,
};

/** The device copy's own store, as this file uses it: the port's calls, with no owner rule, and when each campaign was saved. */
export interface DeviceCopyStore extends StoreCopy {
  campaigns(userId: string): Promise<{ campaignId: string; savedAt: string }[]>;
}

/** A copy that keeps nothing: where IndexedDB is missing or refused, every open reads the network, as before the copy. */
const noCopy: DeviceCopyStore = {
  read: async () => [],
  write: async () => undefined,
  campaigns: async () => [],
  dropCampaign: async () => undefined,
  dropAll: async () => undefined,
};

let chosen: Promise<PackStore> | null = null;
let chosenCopy: Promise<DeviceCopyStore> | null = null;

/** The app's store, opened once; the no-store when the device has no IndexedDB or refuses it. */
function store(): Promise<PackStore> {
  if (!chosen) {
    // No run-time import here: creation's code must ask for no piece while picks are open (lazyScreen.test.tsx); the
    // adapter and Dexie come with the signed-in screens' code (App.tsx reaches this file lazily, so sign-in doesn't).
    chosen = typeof indexedDB === 'undefined' ? Promise.resolve(noStore) : dexiePackStore().catch(() => noStore);
  }
  return chosen;
}

/** The device copy's store, opened once; the no-copy when the device has no IndexedDB or refuses it. */
function copyStore(): Promise<DeviceCopyStore> {
  if (!chosenCopy) chosenCopy = typeof indexedDB === 'undefined' ? Promise.resolve(noCopy) : dexieStoreCopy().catch(() => noCopy);
  return chosenCopy;
}

/** Tests: use this store instead of the device's (null: the device's again). */
export function usePackStore(replacement: PackStore | null): void {
  chosen = replacement ? Promise.resolve(replacement) : null;
  chain = Promise.resolve();
}

/** Tests: use this copy store instead of the device's (null: the device's again). */
export function useCopyStore(replacement: DeviceCopyStore | null): void {
  chosenCopy = replacement ? Promise.resolve(replacement) : null;
}

/** Every slice of the device copy goes; a failure of the copy never stops the pack cache's own work. */
async function dropAllCopies(): Promise<void> {
  await (await copyStore()).dropAll().catch(() => undefined);
}

// Every use of the store runs one after another, so a claim can't interleave with a write for the person before.
let chain: Promise<unknown> = Promise.resolve();
function serial<T>(work: (s: PackStore) => Promise<T>, fallback: T): Promise<T> {
  const next = chain.then(() => store().then(work)).catch(() => fallback);
  chain = next;
  return next;
}

/** Settles once every store write asked for so far is done (tests; the app never waits for a write). */
export function storeSettled(): Promise<void> {
  return chain.then(
    () => undefined,
    () => undefined,
  );
}

/**
 * The store belongs to this person from now on: a different person's copies (or an older format's) are deleted
 * first. Called when someone signs in and before every read, so a shared tablet never serves one person another's.
 */
export function claimDevice(userId: string): Promise<void> {
  return serial(async (s) => {
    const owner = await s.owner();
    if (owner && owner.userId === userId && owner.format === CACHE_FORMAT) return;
    // The device copy first (DC2): nothing of the person before can show once the device is another's.
    await dropAllCopies();
    await s.dropAll();
    await s.setOwner({ userId, format: CACHE_FORMAT });
  }, undefined);
}

/** Sign-out: every stored copy goes, and the store belongs to nobody. */
export function releaseDevice(): Promise<void> {
  return serial(async (s) => {
    await dropAllCopies();
    await s.dropAll();
    await s.setOwner(null);
  }, undefined);
}

/** Whose the store is right now (null: nobody's), for tests and the write guard. */
export function deviceOwner(): Promise<string | null> {
  return serial(async (s) => (await s.owner())?.userId ?? null, null);
}

/** This person's stored copy of a campaign's packs list and small reads, or undefined. */
export function readStoredCampaign(userId: string, campaignId: string): Promise<StoredCampaign | undefined> {
  return serial(async (s) => ((await s.owner())?.userId === userId ? s.getCampaign(userId, campaignId) : undefined), undefined);
}

/** This person's stored pack copies for a campaign (any stamps), or none. */
export function readStoredPacks(userId: string, campaignId: string): Promise<StoredPack[]> {
  return serial(async (s) => ((await s.owner())?.userId === userId ? s.listPacks(userId, campaignId) : []), []);
}

/** How long a read of the setting rules waits for the device's store before it goes on without it (ms; #1987). */
export const STORE_WAIT = 2000;

/**
 * What the device holds of a campaign's packs for this person: the device claimed for them, then their copies. Null
 * when the store has not answered within STORE_WAIT (a browser's storage can hang without failing): the caller then
 * reads the network and stores nothing.
 */
export function claimedPacks(userId: string, campaignId: string): Promise<StoredPack[] | null> {
  return new Promise((done) => {
    const timer = setTimeout(() => done(null), STORE_WAIT);
    void claimDevice(userId)
      .then(() => readStoredPacks(userId, campaignId))
      .then((copies) => {
        clearTimeout(timer);
        done(copies);
      });
  });
}

/**
 * Stores a pack's entries exactly as the database sent them, for the person the store belongs to. A download that
 * finished after someone else claimed the device (or after sign-out) is thrown away.
 */
export function storePack(record: StoredPack): Promise<void> {
  return serial(async (s) => {
    if ((await s.owner())?.userId !== record.userId) return;
    await s.putPack(record);
  }, undefined);
}

/**
 * Stores a campaign's packs list and seen stamp (and keeps its settings and calendar rows unless given), marks it
 * opened now, drops stored packs no longer attached, and keeps only the CAMPAIGNS_KEPT most recently opened.
 */
export function storeCampaign(
  record: Omit<StoredCampaign, 'openedAt' | 'settings' | 'calendarRows'> & Partial<Pick<StoredCampaign, 'settings' | 'calendarRows'>>,
): Promise<void> {
  return serial(async (s) => {
    if ((await s.owner())?.userId !== record.userId) return;
    const before = await s.getCampaign(record.userId, record.campaignId);
    const now = new Date().toISOString();
    await s.putCampaign({
      settings: before?.settings ?? null,
      calendarRows: before?.calendarRows ?? null,
      ...record,
      openedAt: now,
    });
    const attached = new Set(record.packs.map((p) => p.packId));
    // The packs listed before too: a pack whose entries were not kept can still have its sheet's pages here.
    const held = new Set([...(before?.packs ?? []), ...(await s.listPacks(record.userId, record.campaignId))].map((p) => p.packId));
    for (const packId of held) if (!attached.has(packId)) await s.dropPack(record.userId, record.campaignId, packId);
    const kept = (await s.listCampaigns(record.userId)).sort((a, b) => b.openedAt.localeCompare(a.openedAt));
    for (const old of kept.slice(CAMPAIGNS_KEPT)) await s.dropCampaign(record.userId, old.campaignId);
  }, undefined);
}

/** This person's kept pages of a pack's printed sheet, or none. */
export function readSheetPages(userId: string, campaignId: string, packId: string): Promise<StoredSheetPage[]> {
  return serial(async (s) => ((await s.owner())?.userId === userId ? s.listSheetPages(userId, campaignId, packId) : []), []);
}

/**
 * Keeps one page of a pack's printed sheet, for the person the store belongs to and only while the campaign's kept packs
 * list has the pack: so every page goes with that list, at sign-out, with the campaign and with the pack.
 */
export function storeSheetPage(page: StoredSheetPage): Promise<void> {
  return serial(async (s) => {
    if ((await s.owner())?.userId !== page.userId) return;
    const campaign = await s.getCampaign(page.userId, page.campaignId);
    if (campaign?.packs.some(({ packId }) => packId === page.packId)) await s.putSheetPage(page);
  }, undefined);
}

/** Deletes a kept page that the pack's sheet no longer has. */
export function dropSheetPage({ userId, campaignId, packId, imageId }: StoredSheetPage): Promise<void> {
  return serial((s) => s.dropSheetPage(userId, campaignId, packId, imageId), undefined);
}

/** Stores a campaign's settings and calendar rows as read, beside its packs list (nothing without a packs list). */
export function storeCampaignExtras(userId: string, campaignId: string, extras: { settings: Record<string, unknown> | null; calendarRows: CalendarRow[] | null }): Promise<void> {
  return serial(async (s) => {
    if ((await s.owner())?.userId !== userId) return;
    const before = await s.getCampaign(userId, campaignId);
    if (!before) return;
    await s.putCampaign({ ...before, ...extras });
  }, undefined);
}

/** Your campaigns: a campaign no longer listed (left, removed, deleted) loses its stored copies. */
export function keepOnlyCampaigns(userId: string, campaignIds: readonly string[]): Promise<void> {
  const listed = new Set(campaignIds);
  return serial(async (s) => {
    if ((await s.owner())?.userId !== userId) return;
    // The device copy's too (DC2), even where the pack cache holds nothing of the campaign.
    const copy = await copyStore();
    for (const saved of await copy.campaigns(userId).catch(() => [])) if (!listed.has(saved.campaignId)) await copy.dropCampaign(userId, saved.campaignId).catch(() => undefined);
    for (const stored of await s.listCampaigns(userId)) if (!listed.has(stored.campaignId)) await s.dropCampaign(userId, stored.campaignId);
  }, undefined);
}

/**
 * The campaign store's device copy (DC2, #886; the port is src/core/storeCopy.ts), under this file's owner rule: read
 * and written only for the person the device belongs to (a different person's, or nobody's, gives nothing and keeps
 * nothing), one use at a time with the pack cache's, and any failure ignored. After a write, only the CAMPAIGNS_KEPT
 * most recently saved campaigns keep their copy.
 */
export const deviceCopy: StoreCopy = {
  read: (userId, campaignId) => serial(async (s) => ((await s.owner())?.userId === userId ? (await copyStore()).read(userId, campaignId) : []), [] as CopiedSlice[]),
  write: (record) =>
    serial(async (s) => {
      if ((await s.owner())?.userId !== record.userId) return;
      const copy = await copyStore();
      await copy.write(record);
      const saved = (await copy.campaigns(record.userId)).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
      for (const old of saved.slice(CAMPAIGNS_KEPT)) await copy.dropCampaign(record.userId, old.campaignId);
    }, undefined),
  // Deleting needs no owner: it can only take away.
  dropCampaign: (userId, campaignId) => serial(async () => (await copyStore()).dropCampaign(userId, campaignId), undefined),
  dropAll: () => serial(async () => (await copyStore()).dropAll(), undefined),
};

/** A stored campaign's copies go (tests and the eviction rules). */
export function dropStoredCampaign(userId: string, campaignId: string): Promise<void> {
  return serial(async (s) => {
    if ((await s.owner())?.userId !== userId) return;
    await s.dropCampaign(userId, campaignId);
  }, undefined);
}
