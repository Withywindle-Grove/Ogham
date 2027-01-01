// A campaign's setting rules as the Pack screen and Add item use them: the items to search and the encumbrance
// rules, combined across the stack. Loaded once and kept for the session (docs/health/M3.md, item 13), so the
// add-item search doesn't download every entry each time; the Setting rules screen forgets it when the GM
// changes the rules.
//   What the rules are is worked out by the setting in play (src/modules/library/settingInPlay.ts; arch2-10): this file
// keeps the loading, the device's copy and the cache (ap4-4), and hands the rows it loaded to that module. Nothing else
// lives here (SP7, #845): a caller imports the setting's type and its readers from the module itself.
import { useSyncExternalStore } from 'react';
import { loadCampaignSettings } from '../core/campaignCommands.ts';
import type { LoggedChange } from '../core/events.ts';
import type { Db } from '../core/supabase.ts';
import { loadCalendarRows, loadCampaignEntries, loadCampaignPacks, loadCampaignRules, loadRulesStamps, needsCalendarRows, withCalendarRows, type CalendarRow, type CampaignEntry, type CampaignPack } from '../modules/library/campaignPacks.ts';
import { onPackUpdated } from '../modules/library/packUpdated.ts';
import { settingInPlay, type CampaignSetting } from '../modules/library/settingInPlay.ts';
import { acStyleOf } from './fromSetting.ts';
import { forgetPackPlaces } from '../modules/expedition/placePlay.ts';
import { claimedPacks, readStoredCampaign, storeCampaign, storeCampaignExtras, storePack } from './packCache.ts';

const kept = new Map<string, Promise<CampaignSetting | null>>();
/**
 * What each kept setting was read under, by its read (#815): the packs as listed (each with its content stamp, its
 * choices and its place in the stack), the campaign's seen stamp, its known-items stamp (ST2, #1199) and its settings.
 * None for a copy served offline.
 */
const stamps = new WeakMap<Promise<CampaignSetting | null>, string>();
/** The two stamps each kept setting was read under (ST2, #1199): what `checkKnownItems` compares, in one small read. */
const revsOf = new WeakMap<Promise<CampaignSetting | null>, { seenRev: number; knownRev: number }>();
const stampOf = (packs: readonly CampaignPack[], seenRev: number, knownRev: number, settings: unknown) => JSON.stringify([packs, seenRev, knownRev, settings ?? null]);

/** The campaign's packs and every entry this person may read, as the database gives them. */
export interface PacksAndEntries {
  packs: CampaignPack[];
  entries: CampaignEntry[];
  /**
   * Set when the device's stored copy served because the stamp check couldn't reach the database (offline): when
   * that copy was saved (ISO). The screens where the rules are read say "Setting rules as of <date>, offline"
   * (ruled 2026-11-07, ⚑ 4 B); absent once a fresh check succeeds.
   */
  asOf?: string;
  /** The campaign's seen stamp the rows were read under (absent offline): with the packs, what `checkCampaignSetting` compares. */
  seenRev?: number;
  /** The campaign's known-items stamp the rows were read under (ST2, #1199; absent offline). */
  knownRev?: number;
  /** The calendar rows this person may see, read with the rows (SB-2, #880; absent offline and outside a campaign's screens). */
  calendarRows?: CalendarRow[];
  /** Set when the device's store did not answer in time (#1987): nothing of this read is stored, its settings neither. */
  notStored?: true;
}

/**
 * A read of the rows. `controller` aborts it when a newer read replaces it; its screens then get the newer read's
 * answer (`replacedBy`), never nothing.
 */
type RowsRead = { promise: Promise<PacksAndEntries | null>; controller: AbortController; replacedBy?: RowsRead; replaced: boolean };
const keptRows = new Map<string, RowsRead>();
// At most one read of a campaign's rows out per person and campaign (performance review 2026-12-06; SB-2, #880): the
// read still out, kept here through a forget until it ends. A forget means the rules changed, so a read asked after it
// starts at once and the one still out is aborted (its answer could be from before the change) and its screens get
// the new read's answer. Before SB-2 the new read waited for the old one, up to 5 s (#815's cause), and before the
// performance review it ran beside it: the live project's log showed 15 downloads of the library in 28 seconds from
// one device, 8 of them at once.
const runningRows = new Map<string, RowsRead>();
// A storm of forgets (the GM changing the rules line by line; review of PR 906, finding 2): an aborted read frees the
// device, but the database likely still runs it. So only the first replacement starts at once (#815); a read that
// replaces a replacement still out first waits this settle, and a forget meanwhile replaces it before it is sent. A
// storm costs its first read and its last (docs/09-new/sb-review-rules-read-storm.md).
const STORM_SETTLE_MS = 500;

/** Resolves after `ms`, or at once when the signal aborts. */
const settle = (ms: number, signal: AbortSignal) =>
  new Promise<void>((done) => {
    const timer = setTimeout(done, ms);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        done();
      },
      { once: true },
    );
  });

/** What a read that was replaced answers before it hands over to its replacement. */
const ABORTED = Symbol('aborted');

/** Entries in the order one read of them all would give (by row id), whichever copies they came from. */
const byEntryId = (a: CampaignEntry, b: CampaignEntry) => ((a.entryId ?? '') < (b.entryId ?? '') ? -1 : (a.entryId ?? '') > (b.entryId ?? '') ? 1 : 0);

/** A held copy's entries patched with what was made known since (ST2, #1199): each replaces the entry with its row id. */
export function patchedWithKnown(entries: readonly CampaignEntry[], known: readonly CampaignEntry[]): CampaignEntry[] {
  if (known.length === 0) return [...entries];
  const ids = new Set(known.map((e) => e.entryId));
  return [...entries.filter((e) => !ids.has(e.entryId)), ...known].sort(byEntryId);
}

/**
 * The campaign's packs and entries as this person may read them, read through the device's store (perf fix 2b,
 * docs/plans/perf-pack-cache.md), in one request (SB-2, #880): the device sends the stamps of the packs it holds, and
 * the database sends the packs list (with each pack's content stamp), the campaign's seen stamp, the calendars, and the
 * entries of each pack whose stored copy does not carry the same stamps; those are stored exactly as received. Nothing
 * is worked out or copied from anyone else's copy: the store holds what this person's own read returned, under their
 * user id, and the database still decides what it returns (row-level security; hard rule 5). When the read gets no
 * answer from the database (offline) and a stored copy exists, it serves, marked `asOf`; without one, null as before;
 * a read the database refused or gave up on gives null, as a failed download did. Aborted (a newer read
 * replaced it): nothing is stored, and it answers ABORTED.
 */
async function readThroughStore(db: Db, userId: string, campaignId: string, signal: AbortSignal): Promise<PacksAndEntries | null | typeof ABORTED> {
  const stored = await claimedPacks(userId, campaignId);
  if (signal.aborted) return ABORTED;
  // The store never answered: the device holds nothing for this read, and nothing of it is stored.
  const copies = stored ?? [];
  const held = copies.map((copy) => ({ packId: copy.packId, contentRev: copy.contentRev, seenRev: copy.seenRev, knownRev: copy.knownRev ?? 0 }));
  // The database library answers a failed request with an error, not a throw; a throw (a stand-in, a bug) counts as
  // no answer, as it did for the stamp reads.
  const rules = await loadCampaignRules(db, campaignId, held, signal).catch(() => 'unreached' as const);
  if (signal.aborted) return ABORTED;
  // The database refused the read, or gave up on it: nothing, as a failed library page gave.
  if (!rules) return null;
  if (rules === 'unreached') {
    if (!stored) return null;
    // A read that never reached the database isn't "changed": the stored copy stays, and serves while it can't be reached.
    const campaign = await readStoredCampaign(userId, campaignId);
    if (!campaign || campaign.packs.some((pack) => !copies.some((copy) => copy.packId === pack.packId))) return null;
    const entries = campaign.packs.flatMap((pack) => copies.find((copy) => copy.packId === pack.packId)?.entries ?? []).sort(byEntryId);
    // Each pack under the version of the copy that serves: a copy that could not be stored leaves an older one behind.
    const packs = campaign.packs.map((pack) => ({ ...pack, contentRev: copies.find((copy) => copy.packId === pack.packId)?.contentRev }));
    return { packs, entries, asOf: campaign.savedAt };
  }
  const { packs, seenRev, knownRev, sent, entries: downloaded, known, calendarRows } = rules;
  const current = (pack: CampaignPack) => copies.find((copy) => copy.packId === pack.packId && copy.contentRev === (pack.contentRev ?? 0) && copy.seenRev === seenRev);
  // Each pack not sent is one the device holds under the same stamps (the database compared the ones sent above).
  if (packs.some((pack) => !sent.includes(pack.packId) && !current(pack))) return null;
  if (!stored) return { packs, entries: [...downloaded].sort(byEntryId), seenRev, knownRev, calendarRows, notStored: true };
  const savedAt = new Date().toISOString();
  // Stored as received, by pack, under the stamps of the same answer (one moment: the database read them together).
  // Not waited for: the screen gets its rows at once. The next read finds them all the same, because the device's
  // store does one thing at a time and that read's first step (claimedPacks) queues behind these writes.
  for (const packId of sent) {
    const pack = packs.find((p) => p.packId === packId);
    if (pack) void storePack({ userId, campaignId, packId, contentRev: pack.contentRev ?? 0, seenRev, knownRev, savedAt, entries: downloaded.filter((e) => e.packId === packId) });
  }
  // A pack held: its copy patched with what was made known since its known-items stamp (ST2, #1199), and stored again
  // under the new stamp, so the next read is not sent the same items. A copy already at the stamp is not written.
  const patched = new Map<string, CampaignEntry[]>();
  for (const pack of packs) {
    const copy = sent.includes(pack.packId) ? undefined : current(pack);
    if (!copy) continue;
    const entries = patchedWithKnown(copy.entries, known.filter((e) => e.packId === pack.packId));
    patched.set(pack.packId, entries);
    if ((copy.knownRev ?? 0) !== knownRev) void storePack({ ...copy, knownRev, savedAt, entries });
  }
  void storeCampaign({ userId, campaignId, packs, seenRev, savedAt });
  const entries = [...packs.flatMap((pack) => patched.get(pack.packId) ?? []), ...downloaded].sort(byEntryId);
  return { packs, entries, seenRev, knownRev, calendarRows };
}

/**
 * The campaign's packs and entries as this person may read them, downloaded once and kept with the setting rules
 * (perf report 2026-11-06, fix 2a): the Setting rules, Rules and GM reference screens reuse what creation and the
 * Pack screen already downloaded, instead of fetching every entry again. Under the same access rules; kept per
 * person and campaign, and forgotten with the setting rules (`forgetCampaignSetting`), after which the next read
 * goes through the device's store again (fix 2b: only what moved is sent). Each call gets its own lists, so a screen
 * sorting or filtering them can't change another's.
 */
export async function loadCampaignPacksAndEntries(db: Db, userId: string | null, campaignId: string): Promise<PacksAndEntries | null> {
  // Outside a campaign's screens nobody is named to keep them for (or to store them under): read them afresh.
  if (userId === null) {
    return Promise.all([loadCampaignPacks(db, campaignId), loadCampaignEntries(db, campaignId)]).then(([packs, entries]) => (packs && entries ? { packs, entries } : null));
  }
  const key = `${userId}:${campaignId}`;
  let read = keptRows.get(key);
  if (!read) {
    // After the rules were forgotten while a read was still out: that read is aborted, and this one starts at once,
    // unless the read it replaces itself replaced one (a storm): then it starts after the settle.
    const before = runningRows.get(key);
    const controller = new AbortController();
    const mine: RowsRead = { controller, promise: Promise.resolve(null), replaced: before !== undefined };
    const start = before?.replaced ? settle(STORM_SETTLE_MS, controller.signal) : Promise.resolve();
    mine.promise = start
      .then(() => (controller.signal.aborted ? ABORTED : readThroughStore(db, userId, campaignId, controller.signal)))
      .then((rows) => (rows === ABORTED ? (mine.replacedBy?.promise ?? null) : rows));
    if (before) {
      before.replacedBy = mine;
      before.controller.abort();
    }
    keptRows.set(key, mine);
    runningRows.set(key, mine);
    const ended = () => void (runningRows.get(key) === mine && runningRows.delete(key));
    // A failed load isn't kept, so the next visit tries again.
    mine.promise.then(
      (value) => {
        ended();
        if (value === null && keptRows.get(key) === mine) keptRows.delete(key);
      },
      () => {
        ended();
        if (keptRows.get(key) === mine) keptRows.delete(key);
      },
    );
    read = mine;
  }
  const rows = await read.promise;
  return (
    rows && {
      packs: [...rows.packs],
      entries: [...rows.entries],
      ...(rows.asOf ? { asOf: rows.asOf } : {}),
      ...(rows.seenRev !== undefined ? { seenRev: rows.seenRev } : {}),
      ...(rows.knownRev !== undefined ? { knownRev: rows.knownRev } : {}),
      ...(rows.calendarRows ? { calendarRows: rows.calendarRows } : {}),
      ...(rows.notStored ? { notStored: true as const } : {}),
    }
  );
}

/** The words for a stored copy serving offline (ruled 2026-11-07, ⚑ 4 B): "Setting rules as of 7 Nov, offline". */
export function asOfWords(asOf: string): string {
  return `Setting rules as of ${new Date(asOf).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}, offline`;
}

export function loadCampaignSetting(db: Db, userId: string, campaignId: string): Promise<CampaignSetting | null> {
  const key = `${userId}:${campaignId}`;
  const known = kept.get(key);
  if (known) return known;
  const loading = Promise.all([loadCampaignPacksAndEntries(db, userId, campaignId), loadCampaignSettings(db, campaignId)]).then(async ([rows, settings]) => {
    if (!rows) return null;
    if (rows.asOf) {
      // Offline on a stored copy: its settings and calendar rows, as the last online start left them.
      const stored = await readStoredCampaign(userId, campaignId);
      if (!stored || (needsCalendarRows(rows.packs, rows.entries) && !stored.calendarRows)) return null;
      const withCalendars = withCalendarRows(rows.packs, rows.entries, stored.calendarRows ?? []);
      return { ...settingInPlay(withCalendars.packs, withCalendars.entries, settings ?? stored.settings), asOf: rows.asOf };
    }
    // Read with the rows (SB-2); asked for here only when the rows came without them.
    const calendarRows = needsCalendarRows(rows.packs, rows.entries) ? (rows.calendarRows ?? (await loadCalendarRows(db, campaignId))) : [];
    if (!calendarRows) return null;
    if (rows.seenRev !== undefined) {
      stamps.set(loading, stampOf(rows.packs, rows.seenRev, rows.knownRev ?? 0, settings));
      revsOf.set(loading, { seenRev: rows.seenRev, knownRev: rows.knownRev ?? 0 });
    }
    // Replaced meanwhile (a forget, then a newer read): this read's settings are from before the change, and the newer
    // read stores its own (review of PR 906, finding 7).
    if (!rows.notStored && kept.get(key) === loading) void storeCampaignExtras(userId, campaignId, { settings: settings ?? null, calendarRows });
    const withCalendars = withCalendarRows(rows.packs, rows.entries, calendarRows);
    return settingInPlay(withCalendars.packs, withCalendars.entries, settings ?? null);
  });
  // A failed load isn't kept, so the next visit tries again.
  kept.set(key, loading);
  loading.then((value) => value === null && kept.delete(key), () => kept.delete(key));
  return loading;
}

/**
 * The device came back (visible, focused, online; #815): the campaign's setting rules are forgotten only when what they
 * were read under has moved since (the packs and their stamps, the seen stamp and the known-items stamp, the campaign's
 * settings), checked with three small reads (a find moves only the known-items stamp: ST2, #1199), so a Pack tab opened after a window switch doesn't wait for the whole library again. A copy
 * served offline, or a check that gets no answer, is forgotten as before. Answers whether it was forgotten.
 */
export async function checkCampaignSetting(db: Db, userId: string, campaignId: string): Promise<boolean> {
  const known = kept.get(`${userId}:${campaignId}`);
  const stamp = known && stamps.get(known);
  if (!known || stamp === undefined) {
    forgetCampaignSetting(campaignId);
    return true;
  }
  const [packs, revs, settings] = await Promise.all([loadCampaignPacks(db, campaignId), loadRulesStamps(db, campaignId), loadCampaignSettings(db, campaignId)]).catch(() => [null, null, null] as const);
  // Read again meanwhile (a forget, a change of the rules): the new read is as fresh as this check.
  if (kept.get(`${userId}:${campaignId}`) !== known) return false;
  if (packs && revs && settings && stampOf(packs, revs.seenRev, revs.knownRev, settings) === stamp) return false;
  forgetCampaignSetting(campaignId);
  return true;
}

/** The last command whose lines asked for a stamps check, per person and campaign, and that check (review of PR 1208). */
let lastCheck: { key: string; requestId: string; check: Promise<boolean> } | null = null;

/**
 * A line that may have made an item known arrived (`mayMakeItemKnown`; ST2, #1199): the kept rules are forgotten only
 * when the campaign's stamps moved since they were read, checked with one small read. A line moved makes nothing known
 * when its item already was, and a full read of the rules on every move cost each player's device two or three
 * requests (PR 1208, CI on 6f7d0bc3). The lines of one command (`requestId`) share one check: its database transaction
 * wrote them all before the first arrived, so one read of the stamps after it sees them all (review of PR 1208). Kept
 * rules still being read are waited for, then checked, not forgotten at once. No kept rules: nothing to check. A copy
 * served offline, or a check that gets no answer, is forgotten. Answers whether it was forgotten.
 */
export function checkKnownItems(db: Db, userId: string, campaignId: string, requestId?: string): Promise<boolean> {
  const key = `${userId}:${campaignId}`;
  if (requestId !== undefined && lastCheck?.key === key && lastCheck.requestId === requestId) return lastCheck.check;
  const check = checkStampsOnce(db, key, campaignId);
  if (requestId !== undefined) lastCheck = { key, requestId, check };
  return check;
}

async function checkStampsOnce(db: Db, key: string, campaignId: string): Promise<boolean> {
  const known = kept.get(key);
  if (!known) return false;
  // Still being read: its stamps are set once it answers (a read that fails is no longer kept, below).
  await known.catch(() => null);
  if (kept.get(key) !== known) return false;
  const held = revsOf.get(known);
  const revs = held ? await loadRulesStamps(db, campaignId).catch(() => null) : null;
  // Read again meanwhile (a forget, a change of the rules): the new read is as fresh as this check.
  if (kept.get(key) !== known) return false;
  if (held && revs && revs.seenRev === held.seenRev && revs.knownRev === held.knownRev) return false;
  forgetCampaignSetting(campaignId);
  return true;
}

/**
 * May this line of the log have made an item known to the party (ST2, #1199)? `known_items` has no log line of its
 * own, and a find no longer moves the seen stamp, so a player's device checks its rules' stamps on the lines that can
 * add a known item (`checkKnownItems`), as the database's own triggers do (…_m4b_known_items.sql: `learn_item`, `learn_items_on_approval`):
 * an inventory line of a setting-rules item made or removed, a line moved (its holder or place changed), or a character
 * approved.
 * Never on a tick, nor on any other line.
 */
export function mayMakeItemKnown(event: LoggedChange | undefined): boolean {
  const after = event?.after;
  // Removed (a find undone: K16b): an item no line holds any longer may be unknown again (review of PR 1208).
  if (!after) return event?.targetTable === 'inventory_lines' && typeof event.before?.source_entry_id === 'string';
  if (event.targetTable === 'inventory_lines') {
    // Made: the whole row; changed: only what changed (the log keeps no other value).
    if (!event.before) return typeof after.source_entry_id === 'string';
    return 'actor_id' in after || 'location_id' in after || 'source_entry_id' in after;
  }
  return event.targetTable === 'actors' && after.approval === 'approved';
}

/** Forget a campaign's setting rules (after the GM changes them), for everyone signed in on this device; all of them without one. */
export function forgetCampaignSetting(campaignId?: string): void {
  const named = (key: string) => campaignId === undefined || key.endsWith(`:${campaignId}`);
  const forgotten = new Set<string>();
  for (const key of [...kept.keys(), ...keptRows.keys()]) if (named(key)) forgotten.add(key.slice(key.indexOf(':') + 1));
  for (const key of [...kept.keys()]) if (named(key)) kept.delete(key);
  // A read of the rows still out stays in `runningRows`, so the next read aborts it (SB-2). With no campaign named
  // (sign-out, a test's start) everything goes.
  for (const key of [...keptRows.keys()]) if (named(key)) keptRows.delete(key);
  if (campaignId === undefined) runningRows.clear();
  // The packs' places are kept apart; which of them are in play follows the same rules (#2078).
  forgetPackPlaces(campaignId);
  for (const id of forgotten) raiseRulesEpoch(id);
}

// The rules epoch (review of PR 1208, finding 2): raised for a campaign each time kept rules of it are forgotten, so a
// screen that read them draws them again (`useRulesEpoch`), even when the forget lands after the read it drew.
const epochs = new Map<string, number>();
const epochListeners = new Set<() => void>();

function raiseRulesEpoch(campaignId: string): void {
  epochs.set(campaignId, (epochs.get(campaignId) ?? 0) + 1);
  for (const listener of [...epochListeners]) listener();
}

const onEpoch = (listener: () => void) => {
  epochListeners.add(listener);
  return () => void epochListeners.delete(listener);
};

/**
 * Goes up by one each time the campaign's kept setting rules are forgotten (a change of the rules, a find's stamps
 * moved): a screen that reads them with `loadCampaignSetting` names it among its effect's reasons to read again.
 */
export function useRulesEpoch(campaignId: string): number {
  return useSyncExternalStore(onEpoch, () => epochs.get(campaignId) ?? 0);
}

// An Update, or its Undo, changes every campaign using the pack, open or not (#574): each campaign's kept setting
// rules are forgotten, as after a change the GM makes in it, so the next read has the pack's parts as they are now.
onPackUpdated(() => {
  forgetPackPlaces();
  for (const key of new Set([...kept.keys(), ...keptRows.keys()])) forgetCampaignSetting(key.slice(key.indexOf(':') + 1));
});

/** The campaign's armour class style (`acStyleOf`) for a reader with no setting of its own in hand (a hoard's, a person's): the kept setting; null while it can't be read. */
export const loadAcStyle = (db: Db, userId: string, campaignId: string): Promise<string | null> =>
  loadCampaignSetting(db, userId, campaignId).then((setting) => setting && acStyleOf(setting), () => null);
