// @vitest-environment jsdom
// The on-device pack cache (perf fix 2b, docs/plans/perf-pack-cache.md), against the stand-in database and an
// in-memory store. Condition 1: a stored copy is one person's, holds exactly what the database sent them, and is
// never served to anyone else. Condition 2: the copy drops when the packs change, when the person changes or signs
// out, and when the cache format changes; and a start where nothing moved downloads nothing.
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { loadCurrentUser } from '../core/currentUser.ts';
import { placeTypeOf } from '../modules/expedition/placeTree.ts';
import { loadCampaignEntries } from '../modules/library/campaignPacks.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { memoryPackStore, type MemoryPackStore } from '../testing/memoryPackStore.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { asOfWords, forgetCampaignSetting, loadCampaignPacksAndEntries, loadCampaignSetting } from './campaignSetting.ts';
import { CACHE_FORMAT, CAMPAIGNS_KEPT, claimDevice, deviceCopy, deviceOwner, keepOnlyCampaigns, readSheetPages, releaseDevice, STORE_WAIT, storeCampaign, storeSettled, storeSheetPage, useCopyStore, usePackStore } from './packCache.ts';
import type { CopiedSlice } from '../core/storeCopy.ts';
import { memoryStoreCopy, type MemoryStoreCopy } from '../testing/memoryStoreCopy.ts';
import { CampaignRules } from './RulesBrowser.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let store: MemoryPackStore;
let gm: string;
let player: string;
let campaignId: string;
/** The pack ids each campaign entry download asked for, in order. */
let downloads: string[][];
/** Tables whose reads fail (offline). */
let broken: Set<string>;
/** Holds the next entry download until released. */
let holdDownload: Promise<void> | null;
/** How many times the setting rules were asked for (`campaign_rules`, SB-2). */
let rulesAsked: number;

function addPack(id: string, name: string, entries: { id: string; kind: string; name: string }[], contentRev = 0) {
  world.tables.packs.push({ id, owner_user_id: gm, campaign_id: null, name, version: '0.1', kind: 'setting', format_version: 2, source: '', notes: '', extra_meta: {}, updated_at: '2026-11-01T12:00:00Z', content_rev: contentRev });
  world.tables.campaign_packs.push({ id: `link-${id}`, campaign_id: campaignId, pack_id: id, pack_name: name, option_choices: {}, priority: world.tables.campaign_packs.length + 1 });
  for (const entry of entries) {
    world.tables.library_entries.push({ id: `e-${id}-${entry.id}`, pack_id: id, kind: entry.kind, pack_entry_id: entry.id, name: entry.name, data: { id: entry.id, name: entry.name, category: 'gear' } });
  }
}

const pack = (id: string) => world.tables.packs.find((p) => p.id === id)!;
const storedPackIds = () => [...store.state.packs.values()].map((p) => `${p.userId}:${p.packId}`).sort();
/** Reads through the store, then waits for the store's writes (the app doesn't; the tests look at what was stored). */
const load = async (userId = gm) => {
  const rows = await loadCampaignPacksAndEntries(world.db, userId, campaignId);
  await storeSettled();
  return rows;
};

beforeEach(() => {
  forgetCampaignSetting();
  store = memoryPackStore();
  usePackStore(store);
  world = createFakeDb();
  gm = world.addPerson('wren@lantern.example', 'Wren');
  player = world.addPerson('ash@lantern.example', 'Ash');
  world.signInAs(gm);
  campaignId = world.addCampaign('The Mire Road', gm);
  world.addMember(campaignId, player, 'player');
  addPack('pack-mire', 'Mire Rules', [
    { id: 'reed-lantern', kind: 'item', name: 'Reed lantern' },
    { id: 'bog-lurker', kind: 'monster', name: 'Bog lurker' },
  ]);
  downloads = [];
  broken = new Set();
  holdDownload = null;
  rulesAsked = 0;
  const counted = world.db as unknown as { from: (table: string) => { select: (...args: unknown[]) => unknown } };
  const from = counted.from.bind(counted);
  vi.spyOn(counted, 'from').mockImplementation((table) => {
    const query = from(table) as { select: (...args: unknown[]) => unknown; in?: (column: string, values: string[]) => unknown; then?: unknown };
    if (broken.has(table)) {
      return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: { message: 'offline' } }), then: (resolve: (v: unknown) => void) => resolve({ data: null, error: { message: 'offline' } }) }) }) } as never;
    }
    return query;
  });
  // The setting rules are one read (`campaign_rules`, SB-2): the device names the packs it holds, and the answer names
  // the packs it sends whole (a download each, as the library read by pack was). It fails (offline) when the stamp
  // reads it replaced would have (`broken` names their tables).
  const called = world.db as unknown as { rpc: (name: string, args: Record<string, unknown>) => unknown };
  const rpc = called.rpc.bind(called);
  vi.spyOn(called, 'rpc').mockImplementation((name, args) => {
    if (name !== 'campaign_rules') return rpc(name, args);
    rulesAsked += 1;
    const hold = holdDownload;
    const answer = async () => {
      if (broken.has('campaign_packs') || broken.has('campaign_rules_revs')) return { data: null, error: { message: 'offline' } };
      // The library's own read refused, as a page of it could be before SB-2: the database answered, with a refusal.
      if (broken.has('campaign_library')) return { data: null, error: { message: 'permission denied', code: '42501' }, status: 403 };
      const sent = await (rpc(name, args) as PromiseLike<{ data: { sent: string[] } | null; error: unknown }>);
      if (sent.data && sent.data.sent.length > 0) downloads.push([...sent.data.sent].sort());
      if (hold) await hold;
      return sent;
    };
    const call = {
      abortSignal: () => call,
      then: (onDone: (value: unknown) => unknown, onFail: (reason: unknown) => unknown) => answer().then(onDone, onFail),
    };
    return call;
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  usePackStore(null);
});

describe('condition 1: one person’s copies, exactly as sent', () => {
  it('the cache key includes the person: a copy stored for someone else is never returned, even for the same campaign and pack', async () => {
    await claimDevice(gm);
    // A copy under another person's id, somehow in the store: not this person's, so it doesn't serve.
    store.state.packs.set('x', { userId: 'someone-else', campaignId, packId: 'pack-mire', contentRev: 0, seenRev: 0, savedAt: '2026-11-01T00:00:00Z', entries: [{ packId: 'pack-mire', kind: 'item', packEntryId: 'forged', name: 'Forged', data: {} }] });
    const rows = await load();
    expect(rows?.entries.map((e) => e.packEntryId)).toEqual(['bog-lurker', 'reed-lantern']);
    expect(downloads).toEqual([['pack-mire']]);
  });

  it('signing in as someone else on the same device deletes the previous person’s copies before the first read', async () => {
    await load();
    expect(storedPackIds()).toEqual([`${gm}:pack-mire`]);
    expect(await deviceOwner()).toBe(gm);
    world.signInAs(player);
    forgetCampaignSetting();
    const rows = await load(player);
    // The player gets only what the database sends a player; nothing of the GM's copy is left or used.
    expect(rows?.entries.map((e) => e.packEntryId)).toEqual(['reed-lantern']);
    expect(storedPackIds()).toEqual([`${player}:pack-mire`]);
    expect(await deviceOwner()).toBe(player);
    expect(downloads).toEqual([['pack-mire'], ['pack-mire']]);
  });

  it('a download that completes after the signed-in person changed is not stored', async () => {
    let release = () => {};
    holdDownload = new Promise<void>((resolve) => {
      release = resolve;
    });
    const loading = load();
    await new Promise((resolve) => setTimeout(resolve, 10));
    // The GM signs out and a player signs in while the GM's download is still arriving.
    await releaseDevice();
    await claimDevice(player);
    release();
    const rows = await loading;
    expect(rows?.entries.length).toBe(2);
    expect(storedPackIds()).toEqual([]);
    expect(await deviceOwner()).toBe(player);
  });

  it('what is stored deep-equals what the database returned for that pack: nothing added, merged or worked out', async () => {
    await load();
    const sent = await loadCampaignEntries(world.db, campaignId, ['pack-mire']);
    const stored = [...store.state.packs.values()].find((p) => p.packId === 'pack-mire');
    expect(stored?.entries).toEqual(sent);
    expect(stored).toMatchObject({ userId: gm, campaignId, contentRev: 0, seenRev: 0 });
  });

  it('only the Dexie adapter imports Dexie, only the cache module loads the adapter, and only the reader stores', async () => {
    const fs = (await import(/* @vite-ignore */ 'node:fs' as string)) as { readdirSync: (p: string, o: { recursive: true }) => string[]; readFileSync: (p: string, e: 'utf8') => string };
    const files = fs.readdirSync('src', { recursive: true }).filter((f) => /\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f));
    const using = (pattern: RegExp) => files.filter((f) => pattern.test(fs.readFileSync(`src/${f}`, 'utf8'))).map((f) => f.replace(/\\/g, '/'));
    // The device copy's own Dexie file (DC2) is the one other, reached only through this module too.
    expect(using(/from 'dexie'/).sort()).toEqual(['app/packCacheDexie.ts', 'app/storeCopyDexie.ts']);
    expect(using(/packCacheDexie\.ts'/)).toEqual(['app/packCache.ts']);
    expect(using(/storeCopyDexie\.ts'/)).toEqual(['app/packCache.ts']);
    expect(using(/\b(storePack|storeCampaign|storeCampaignExtras)\(/).sort()).toEqual(['app/campaignSetting.ts', 'app/packCache.ts']);
    expect(using(/\.(putPack|putCampaign)\(/)).toEqual(['app/packCache.ts']);
  });

  it('a device that refuses storage still gets the setting rules, from the download', async () => {
    store.broken = true;
    const rows = await load();
    expect(rows?.entries.length).toBe(2);
    expect(downloads).toEqual([['pack-mire']]);
  });

  // Purpose (#1987): a device whose storage hangs (it neither answers nor fails) still gets the setting rules, from the
  // network, after a short wait; nothing is stored, then or once the storage answers again.
  it('a device whose storage never answers still gets the setting rules after a short wait, and nothing is stored', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const owner = store.owner;
      let answerAgain: () => void = () => undefined;
      const hung = new Promise<void>((done) => (answerAgain = done));
      store.owner = () => hung.then(owner);
      const reading = loadCampaignSetting(world.db, gm, campaignId);
      await vi.advanceTimersByTimeAsync(STORE_WAIT - 1);
      expect(rulesAsked).toBe(0);
      await vi.advanceTimersByTimeAsync(1);
      expect((await reading)?.items.map((i) => i.packEntryId)).toEqual(['reed-lantern']);
      expect(downloads).toEqual([['pack-mire']]);
      answerAgain();
      await storeSettled();
      expect(storedPackIds()).toEqual([]);
      expect(store.state.campaigns.size).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('condition 2: the copy drops when the packs change, the person changes, or the format changes', () => {
  it('a pack attached, then one detached, adds or drops only that pack’s copy; the other is not downloaded again', async () => {
    await load();
    addPack('pack-fen', 'Fen Rules', [{ id: 'eel-charm', kind: 'item', name: 'Eel charm' }]);
    forgetCampaignSetting(campaignId);
    const rows = await load();
    expect(rows?.entries.map((e) => e.packEntryId)).toEqual(['eel-charm', 'bog-lurker', 'reed-lantern']);
    expect(downloads).toEqual([['pack-mire'], ['pack-fen']]);
    expect(storedPackIds()).toEqual([`${gm}:pack-fen`, `${gm}:pack-mire`]);
    world.tables.campaign_packs.splice(world.tables.campaign_packs.findIndex((l) => l.pack_id === 'pack-mire'), 1);
    forgetCampaignSetting(campaignId);
    const after = await load();
    expect(after?.entries.map((e) => e.packEntryId)).toEqual(['eel-charm']);
    expect(storedPackIds()).toEqual([`${gm}:pack-fen`]);
    expect(downloads.length).toBe(2);
  });

  it('a pack whose content stamp moved is downloaded again; the others are not', async () => {
    addPack('pack-fen', 'Fen Rules', [{ id: 'eel-charm', kind: 'item', name: 'Eel charm' }]);
    await load();
    expect(downloads).toEqual([['pack-fen', 'pack-mire']]);
    pack('pack-fen').content_rev = 1;
    world.tables.library_entries.push({ id: 'e-pack-fen-reed-boat', pack_id: 'pack-fen', kind: 'item', pack_entry_id: 'reed-boat', name: 'Reed boat', data: { id: 'reed-boat', name: 'Reed boat', category: 'gear' } });
    forgetCampaignSetting(campaignId);
    const rows = await load();
    expect(downloads).toEqual([['pack-fen', 'pack-mire'], ['pack-fen']]);
    expect(rows?.entries.map((e) => e.packEntryId)).toEqual(['eel-charm', 'reed-boat', 'bog-lurker', 'reed-lantern']);
    expect([...store.state.packs.values()].find((p) => p.packId === 'pack-fen')).toMatchObject({ contentRev: 1 });
  });

  it('a moved seen stamp (an item revealed, an exception changed) re-reads the campaign’s packs', async () => {
    await load();
    world.tables.campaign_rules_revs.push({ campaign_id: campaignId, seen_rev: 1 });
    forgetCampaignSetting(campaignId);
    await load();
    expect(downloads).toEqual([['pack-mire'], ['pack-mire']]);
    expect([...store.state.packs.values()][0]).toMatchObject({ seenRev: 1 });
  });

  it('coming back to the app checks the stamps and downloads nothing when nothing moved', async () => {
    await load();
    forgetCampaignSetting(campaignId);
    const rows = await load();
    expect(rows?.entries.length).toBe(2);
    expect(downloads).toEqual([['pack-mire']]);
  });

  it('sign-out deletes every stored copy, and the store belongs to nobody', async () => {
    await load();
    await releaseDevice();
    expect(storedPackIds()).toEqual([]);
    expect(store.state.campaigns.size).toBe(0);
    expect(await deviceOwner()).toBeNull();
  });

  it('a new cache format number deletes the old store on the next start', async () => {
    await load();
    store.state.owner = { userId: gm, format: CACHE_FORMAT - 1 };
    forgetCampaignSetting(campaignId);
    await load();
    expect(downloads).toEqual([['pack-mire'], ['pack-mire']]);
    expect(store.state.owner).toEqual({ userId: gm, format: CACHE_FORMAT });
  });

  it('a campaign no longer in Your campaigns loses its copies; beyond the most recent ones, the oldest goes', async () => {
    await load();
    await keepOnlyCampaigns(gm, ['another-campaign']);
    expect(storedPackIds()).toEqual([]);
    for (let i = 0; i <= CAMPAIGNS_KEPT; i += 1) {
      await storeCampaign({ userId: gm, campaignId: `campaign-${i}`, packs: [], seenRev: 0, savedAt: `2026-11-0${i + 1}T00:00:00Z` });
      await new Promise((resolve) => setTimeout(resolve, 2));
    }
    const kept = [...store.state.campaigns.keys()].sort();
    expect(kept.length).toBe(CAMPAIGNS_KEPT);
    expect(kept).not.toContain(`${gm}|campaign-0`);
  });
});

describe('a printed sheet’s empty pages go with the pack’s copy (PRS5, #1979)', () => {
  const page = (userId: string, imageId = 'low-marsh-front', packId = 'pack-mire') => ({ userId, campaignId, packId, imageId, contentRev: 0, savedAt: 'save-1', jpeg: new ArrayBuffer(4) });
  const kept = async (userId = gm) => (await readSheetPages(userId, campaignId, 'pack-mire')).map(({ imageId }) => imageId);

  // Purpose: a page is read back for the person who printed, and for nobody else on the same tablet.
  it('are read and written only for the person the device belongs to', async () => {
    await load();
    await storeSheetPage(page(gm));
    expect(await kept()).toEqual(['low-marsh-front']);
    expect(await kept(player)).toEqual([]);
    await storeSheetPage(page(player, 'low-marsh-back'));
    expect([...store.state.sheetPages.values()].map(({ userId }) => userId)).toEqual([gm]);
    world.signInAs(player);
    await claimDevice(player);
    expect(store.state.sheetPages.size).toBe(0);
  });

  // Purpose: a page of a pack that the campaign does not list has nothing it would go away with, so it is not kept.
  it('are kept only for a pack that the campaign lists', async () => {
    await storeSheetPage(page(gm));
    await load();
    await storeSheetPage(page(gm, 'low-marsh-front', 'pack-other'));
    expect(store.state.sheetPages.size).toBe(0);
  });

  // Purpose: a pack taken off the campaign takes its sheet's pages with it, also when its entries were never kept here;
  // the other pack's pages stay.
  it('go when the pack is taken off the campaign', async () => {
    addPack('pack-fen', 'Fen Rules', [{ id: 'fen-boat', kind: 'item', name: 'Fen boat' }]);
    await load();
    await storeSheetPage(page(gm));
    await storeSheetPage(page(gm, 'fen-front', 'pack-fen'));
    store.state.packs.clear();
    world.tables.campaign_packs = world.tables.campaign_packs.filter((link) => link.pack_id !== 'pack-mire');
    forgetCampaignSetting(campaignId);
    await load();
    expect([...store.state.sheetPages.values()].map(({ imageId }) => imageId)).toEqual(['fen-front']);
  });

  // Purpose: they go at sign-out, and with a campaign that is no longer listed.
  it('go at sign-out, and with their campaign', async () => {
    await load();
    await storeSheetPage(page(gm));
    await keepOnlyCampaigns(gm, []);
    expect(store.state.sheetPages.size).toBe(0);
    forgetCampaignSetting(campaignId);
    await load();
    await storeSheetPage(page(gm));
    expect(store.state.sheetPages.size).toBe(1);
    await releaseDevice();
    expect(store.state.sheetPages.size).toBe(0);
  });

  // Purpose: a device that refuses storage gives no page and no fault: the print asks the store again.
  it('are simply not there on a device that refuses storage', async () => {
    store.broken = true;
    await expect(storeSheetPage(page(gm))).resolves.toBeUndefined();
    expect(await kept()).toEqual([]);
  });
});

describe('the campaign store’s device copy shares the owner rule (DC2, #886)', () => {
  let copy: MemoryStoreCopy;
  const slice = (userId: string, campaign = campaignId, savedAt = '2026-12-01T20:00:00.000Z'): CopiedSlice => ({ userId, campaignId: campaign, slice: 'scene_for_players', value: { place: 'the jetty' }, tick: 3, savedAt });
  beforeEach(() => {
    copy = memoryStoreCopy();
    useCopyStore(copy);
  });
  afterEach(() => useCopyStore(null));

  it('is read and written only for the person the device belongs to', async () => {
    // Purpose: hard rule 5: one person's copy is never served to another, nor stored for someone not signed in here.
    await claimDevice(gm);
    await deviceCopy.write(slice(gm));
    await deviceCopy.write(slice(player));
    expect([...copy.records.values()].map((r) => r.userId)).toEqual([gm]);
    expect(await deviceCopy.read(gm, campaignId)).toHaveLength(1);
    expect(await deviceCopy.read(player, campaignId)).toEqual([]);
  });

  it('another person signing in deletes the copy before anything shows; the same person keeps it', async () => {
    // Purpose: a GM's copy, with its hidden fields, never reaches a player on the GM's tablet.
    await claimDevice(gm);
    await deviceCopy.write(slice(gm));
    await claimDevice(gm);
    expect(copy.records.size).toBe(1);
    await claimDevice(player);
    expect(copy.records.size).toBe(0);
    expect(await deviceCopy.read(gm, campaignId)).toEqual([]);
  });

  it('sign-out deletes the copy', async () => {
    // Purpose: releaseDevice clears both copies, so nothing shows to whoever signs in next.
    await claimDevice(gm);
    await deviceCopy.write(slice(gm));
    await releaseDevice();
    expect(copy.records.size).toBe(0);
  });

  it('a campaign no longer listed loses its copy; beyond the most recent ones, the oldest goes', async () => {
    // Purpose: the copy keeps what the pack cache keeps: listed campaigns, CAMPAIGNS_KEPT of them at most.
    await claimDevice(gm);
    await deviceCopy.write(slice(gm, 'gone-campaign'));
    await deviceCopy.write(slice(gm));
    await keepOnlyCampaigns(gm, [campaignId]);
    expect([...copy.records.values()].map((r) => r.campaignId)).toEqual([campaignId]);
    for (let i = 0; i <= CAMPAIGNS_KEPT; i += 1) await deviceCopy.write(slice(gm, `later-${i}`, `2026-12-0${i + 2}T00:00:00.000Z`));
    const kept = new Set([...copy.records.values()].map((r) => r.campaignId));
    expect(kept.size).toBe(CAMPAIGNS_KEPT);
    expect(kept.has(campaignId)).toBe(false);
    expect(kept.has('later-0')).toBe(false);
  });

  it('a broken copy changes nothing else: the owner is still claimed and the setting rules still load', async () => {
    // Purpose: any failure of the copy leaves the app as before the copy.
    copy.broken = true;
    await claimDevice(gm);
    expect(await deviceOwner()).toBe(gm);
    expect(await deviceCopy.read(gm, campaignId)).toEqual([]);
    const rows = await load();
    expect(rows?.entries.length).toBe(2);
  });
});

describe('offline', () => {
  it('without a stored copy the read fails as today (the screen says it couldn’t load)', async () => {
    broken.add('campaign_packs');
    expect(await load()).toBeNull();
  });

  it('with a stored copy, a failed stamp check serves the copy, marked with when it was saved, and deletes nothing', async () => {
    await load();
    broken.add('campaign_packs').add('campaign_rules_revs');
    forgetCampaignSetting(campaignId);
    const rows = await load();
    expect(rows?.entries.map((e) => e.packEntryId)).toEqual(['bog-lurker', 'reed-lantern']);
    expect(rows?.packs.map((p) => p.packId)).toEqual(['pack-mire']);
    expect(typeof rows?.asOf).toBe('string');
    expect(storedPackIds()).toEqual([`${gm}:pack-mire`]);
    expect(downloads).toEqual([['pack-mire']]);
  });

  // Purpose (#2113): a pack's rows that could not be stored leave an older copy behind, beside a newer list of packs. The
  // copy serves under its own version, never the newer one, for a send says that version to the database.
  it('a pack serves under the version of its stored copy, not that of the newer list of packs', async () => {
    await load();
    await storeSettled();
    const kept = [...store.state.campaigns.values()][0]!;
    const own = [...store.state.packs.values()][0]!.contentRev;
    kept.packs = kept.packs.map((p) => ({ ...p, contentRev: own + 1 }));
    broken.add('campaign_packs').add('campaign_rules_revs');
    forgetCampaignSetting(campaignId);
    expect((await load())?.packs.map((p) => p.contentRev)).toEqual([own]);
  });

  // Purpose (SB-2, #880): offline, the stored copy serves at once, as when the stamp reads failed: the one read is
  // asked for once, with no waits for another try (those are for a database that answered). No clock in the assertion
  // (cs-34): a wait comes only before another try, so one ask means none.
  it('offline with a stored copy, the rules are asked for once and the copy serves at once', async () => {
    await load();
    broken.add('campaign_packs');
    forgetCampaignSetting(campaignId);
    const asked = rulesAsked;
    expect(typeof (await load())?.asOf).toBe('string');
    expect(rulesAsked).toBe(asked + 1);
  });

  // Purpose (SB-2, #880): the one read keeps the two failures apart as the chain did: a read the database answered
  // with a refusal gives nothing, as a failed library page did, and is not mistaken for being offline.
  it('with a stored copy, a read the database refused serves no copy (the screen says it couldn’t load)', async () => {
    await load();
    broken.add('campaign_library');
    forgetCampaignSetting(campaignId);
    expect(await load()).toBeNull();
    expect(storedPackIds()).toEqual([`${gm}:pack-mire`]);
  });

  // Purpose: a stored copy carries each pack's format version (place-words E-D5), so offline a GM reads places by the
  // same rule as the server: a version 3 pack's `area` is a Location there too.
  it('a stored copy carries each pack’s format version, so an old pack’s area reads as a Location offline', async () => {
    addPack('pack-fen', 'Mirefen', []);
    pack('pack-fen').format_version = 3;
    world.tables.library_entries.push({ id: 'e-pack-fen-the-weir', pack_id: 'pack-fen', kind: 'location', pack_entry_id: 'the-weir', name: 'The Weir', data: { id: 'the-weir', name: 'The Weir', type: 'area' } });
    await load();
    broken.add('campaign_packs').add('campaign_rules_revs');
    forgetCampaignSetting(campaignId);
    const rows = await load();
    expect(typeof rows?.asOf).toBe('string');
    const fen = rows?.packs.find((p) => p.packId === 'pack-fen');
    const weir = rows?.entries.find((e) => e.packEntryId === 'the-weir');
    expect(fen?.formatVersion).toBe(3);
    expect(placeTypeOf(weir?.data.type, fen?.formatVersion ?? 0)).toBe('location');
  });

  // Purpose: copies stored by the cache's format 2, before a copy carried its packs' format versions, are cleared on
  // the first start after the change, so none serves offline without them (they refill on the next load online).
  it('copies stored before the cache carried format versions are cleared once, not served offline', async () => {
    await load();
    store.state.owner = { userId: gm, format: 2 };
    broken.add('campaign_packs').add('campaign_rules_revs');
    forgetCampaignSetting(campaignId);
    expect(await load()).toBeNull();
    expect(storedPackIds()).toEqual([]);
  });

  it('the setting rules build offline from the stored settings and calendar rows, and carry the date', async () => {
    const online = await loadCampaignSetting(world.db, gm, campaignId);
    expect(online?.asOf).toBeUndefined();
    await storeSettled();
    expect([...store.state.campaigns.values()][0]?.settings).not.toBeNull();
    for (const table of ['campaign_packs', 'campaign_rules_revs', 'campaigns']) broken.add(table);
    forgetCampaignSetting(campaignId);
    const offline = await loadCampaignSetting(world.db, gm, campaignId);
    expect(offline?.items.map((i) => i.packEntryId)).toEqual(['reed-lantern']);
    expect(typeof offline?.asOf).toBe('string');
  });

  it('the quiet line: where the rules are read, offline on a stored copy says "Setting rules as of <date>, offline"; online says nothing', async () => {
    await load();
    const user = (await loadCurrentUser(world.db)) as CurrentUser;
    const campaign = { id: campaignId, name: 'The Mire Road', role: 'gm' as const, sigilAssetId: null, playerCount: 1, outDay: false, activeNight: false };
    const rules = () =>
      createElement(ToastHost, null, createElement(CampaignLog, { db: world.db, user, campaignId, children: null }, createElement(CampaignRules, { db: world.db, campaign: campaign as never, backLabel: 'Back', onBack: () => {} })));
    render(rules());
    await waitFor(() => expect(screen.queryByText('Opening…')).toBeNull());
    expect(screen.queryByText(/Setting rules as of/)).toBeNull();
    cleanup();
    broken.add('campaign_packs').add('campaign_rules_revs');
    forgetCampaignSetting(campaignId);
    render(rules());
    await waitFor(() => expect(screen.queryByText('Opening…')).toBeNull());
    const saved = [...store.state.campaigns.values()][0]!.savedAt;
    expect(screen.getByRole('status').textContent).toBe(asOfWords(saved));
    expect(asOfWords('2026-11-07T10:00:00Z')).toMatch(/^Setting rules as of .*7, offline$/);
  });
});
