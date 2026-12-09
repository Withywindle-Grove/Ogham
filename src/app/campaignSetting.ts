// A campaign's setting rules as the Pack screen and Add item use them: the items to search and the encumbrance
// rules, combined across the stack. Loaded once and kept for the session (docs/health/M3.md, item 13), so the
// add-item search doesn't download every entry each time; the Setting rules screen forgets it when the GM
// changes the rules.
//   What the rules are is worked out by the setting in play (src/modules/library/settingInPlay.ts; arch2-10): this file
// keeps the loading, the device's copy and the cache (ap4-4), and hands the rows it loaded to that module. The old
// names below pass through to it, so no caller changes (spec setting-in-play, ticket SP1).
import { loadCampaignSettings } from '../core/campaignCommands.ts';
import type { Db } from '../core/supabase.ts';
import { cameFromEntry, withEntryBlocks } from '../modules/inventory/lineItem.ts';
import { loadCalendarRows, loadCampaignEntries, loadCampaignPacks, loadSeenRev, needsCalendarRows, withCalendarRows, type CampaignEntry, type CampaignPack } from '../modules/library/campaignPacks.ts';
import { optionSpecOn, entryOptionSpec } from '../modules/library/optionGate.ts';
import { onPackUpdated } from '../modules/library/packUpdated.ts';
import { applyPatches, deltaAt, patchesInPlay, patchMatches, readPatches } from '../modules/library/patches.ts';
import { stackOrder } from '../modules/library/stack.ts';
import { choicesInPlay, choiceWords, settingInPlay, type CampaignSetting } from '../modules/library/settingInPlay.ts';
import { claimDevice, readStoredCampaign, readStoredPacks, storeCampaign, storeCampaignExtras, storePack } from './packCache.ts';

// Pass-throughs to the setting in play: the names every caller imports from here today.
export type { CampaignSetting } from '../modules/library/settingInPlay.ts';
export { choiceInPlay, choicesInPlay, choicesWithPackKeys, choiceWords, groupChoice, ownEntriesOf, ruleChoiceKeys, settledChoices, withPackChoices } from '../modules/library/settingInPlay.ts';
/** The setting in play, by its old name (`settingInPlay`). */
export const settingFrom = settingInPlay;

/**
 * The campaign's entries that exist under its options, for screens that read the entries themselves (the rules
 * browser in a campaign, the GM reference; the options audit's X7), less any kept, removed entry. Their fields are left as the pack has them:
 * those screens show the book (X3).
 */
export function campaignEntriesInPlay<T extends CampaignEntry>(entries: readonly T[], packs: readonly CampaignPack[]): T[] {
  // An entry kept, marked removed (#316), is no longer the pack's: offered nowhere (review of supplement-import, finding 4).
  const current = entries.filter((e) => !e.removed);
  const choices = choicesInPlay({ all: current, packs });
  // An entry an attached pack's patch removes under the choices made (of-13, `option: null`) isn't in play either (G6).
  const removing = patchesInPlay(readPatches(current, stackOrder([...packs])), choices).filter((p) => p.removes);
  return current.filter(
    (e) => e.kind === 'option' || (optionSpecOn(entryOptionSpec(e.data), choices) && (e.kind === 'patch' || !removing.some((p) => patchMatches(p, e)))),
  );
}


/** What a carried line's item is now (bq3-17): its details with the patches in play applied, and why it's off. */
export interface LineInPlay {
  /** The line's copy of its item with the patches in play applied (the copy itself is never changed). */
  details: Record<string, unknown>;
  /** Each figure a patch changed ("Damage −1 · Bone, Mire zine"); empty when none did. */
  lines: string[];
  /** "Off · Bronze" when the campaign's choices remove the item (an option, or a patch); null while it's in play. */
  off: string | null;
  /**
   * The patches' deltas on `weapon.damage`, summed (0 for none): a rules set's every-weapon die (of-8) replaces the
   * line's die first, then takes these ("d6" with Bone −1 → "d6−1"; weaponFigures).
   */
  damageDelta?: number;
}

/**
 * A carried line as the campaign's choices make it (of-13, bq3-17 (5)–(7)): the patches in play applied to the
 * line's own copy of its item (matched by its category and the entry id it came from, so the winning copy's
 * patches reach it), and whether the entry is off now (an option's choice, or a patch's `option: null`): the row
 * says "Off · <choice>", and it can't be put on or used. A one-off (no entry) is left as it is.
 *
 * Then the entry's play blocks as the pack has them now (F27, lineItem.ts withEntryBlocks): for a line whose own
 * pack's entry is found, `weapon` and `armour` keys the line's copy hasn't (a mode a pack update added) come from
 * the entry, under the line's own; and the weapon's modes, range, magic bonus and bonus against a foe always come
 * from the entry when it has them (fp-1). The patches are applied to the line's copy first: the entry in `all` is patched
 * already, so its keys aren't patched twice, and their patch lines join the line's.
 */
export function lineInPlay(
  setting: Pick<CampaignSetting, 'patches' | 'all'> | null,
  line: { category: string; details: Record<string, unknown>; sourceEntryId: string | null; sourcePackId?: string | null; revealedFields?: readonly string[] },
): LineInPlay {
  if (!setting || !line.sourceEntryId) return { details: line.details, lines: [], off: null };
  const entry = setting.all.find((e) => e.kind === 'item' && e.packEntryId === line.sourceEntryId);
  const asEntry = { kind: 'item', packEntryId: line.sourceEntryId, data: { ...line.details, category: line.category } };
  const patched = applyPatches(asEntry, setting.patches, (spec) => choiceWords(setting.all, spec));
  const off = entry?.offLabel ?? (patched.removedBy ? `Off: ${choiceWords(setting.all, patched.removedBy)}` : null);
  // The line's own pack's entry (the one it was copied from), when the campaign still has it.
  const own = line.sourcePackId && entry?.packId === line.sourcePackId ? entry : null;
  const current = withEntryBlocks(patched.lines.length > 0 ? patched.data : line.details, own?.data);
  const entryLines = (own?.patched ?? []).filter((l) => cameFromEntry(l.path, current.fromEntry)).map((l) => l.text);
  // A key the entry replaced (fp-1) shows the entry's patch line, not the line's copy's as well.
  const lineLines = patched.lines.filter((l) => !cameFromEntry(l.path, current.fromEntry)).map((l) => l.text);
  return { details: withToldBonus(current.details, line), lines: [...lineLines, ...entryLines], off, damageDelta: deltaAt(asEntry, setting.patches, 'weapon.damage') };
}

/** Why a line that is off now (`lineInPlay`'s `off`, "Off: <choice>") can't be used: the words a blocked tap says. */
export function offReasonOf(name: string, off: string | null): string | null {
  return off ? `${name} is off under ${off.replace(/^Off: /, '')}: it can't be worn, held or used.` : null;
}

/**
 * K22a: a bonus the GM told on this line stays the line's own. A player's copy of an unidentified entry is its face,
 * with no magic bonus in its blocks, so fp-1's "read from the current entry" would drop the told one; it comes back
 * from the line. Untold, nothing changes: the face has none to bring back, and the GM's entry brings back the truth.
 */
function withToldBonus(details: Record<string, unknown>, line: { details: Record<string, unknown>; revealedFields?: readonly string[] }): Record<string, unknown> {
  if (!line.revealedFields?.includes('bonus')) return details;
  let out = details;
  for (const block of ['weapon', 'armour'] as const) {
    const told = line.details[block];
    if (!told || typeof told !== 'object' || Array.isArray(told)) continue;
    const keep = Object.fromEntries(Object.entries(told).filter(([key]) => key === 'magicBonus' || key === 'bonusVs'));
    const now = out[block];
    if (Object.keys(keep).length === 0 || !now || typeof now !== 'object' || Array.isArray(now)) continue;
    out = { ...out, [block]: { ...now, ...keep } };
  }
  return out;
}

const kept = new Map<string, Promise<CampaignSetting | null>>();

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
}

/** A read of the rows: `started` turns true when it begins to ask the database (a read waits its turn; see below). */
type RowsRead = { promise: Promise<PacksAndEntries | null>; started: boolean };
const keptRows = new Map<string, RowsRead>();
// One read of a campaign's rows at a time per person and campaign (performance review 2026-12-06). The read still in
// flight, kept here through a forget: the next read starts when it has ended. Before, every forget while a read ran
// let the next screen start another whole download beside it, and a change of the rules brings a forget per log
// line: the live project's log showed 15 downloads of the library in 28 seconds from one device, 8 of them at once.
const runningRows = new Map<string, Promise<void>>();
/**
 * How long a read waits for the running one (ms). A read that hangs (the tablet slept while it was in flight, and the
 * connection is gone) must not hold up the reload on coming back: after this, the next read asks beside it.
 */
const WAIT_FOR_RUNNING = 5000;

/** Entries in the order one read of them all would give (by row id), whichever copies they came from. */
const byEntryId = (a: CampaignEntry, b: CampaignEntry) => ((a.entryId ?? '') < (b.entryId ?? '') ? -1 : (a.entryId ?? '') > (b.entryId ?? '') ? 1 : 0);

/**
 * The campaign's packs and entries as this person may read them, read through the device's store (perf fix 2b,
 * docs/plans/perf-pack-cache.md). The packs list (with each pack's content stamp) and the campaign's seen stamp are
 * read fresh, as today; each pack's entries come from the device when its stored copy carries the same stamps, and
 * only the packs whose stamp moved are downloaded, then stored exactly as received. Nothing is worked out or copied
 * from anyone else's copy: the store holds what this person's own queries returned, under their user id, and the
 * database still decides what those queries return (row-level security; hard rule 5). When the stamp check itself
 * fails (offline) and a stored copy exists, it serves, marked `asOf`; without one, null as before.
 */
async function readThroughStore(db: Db, userId: string, campaignId: string): Promise<PacksAndEntries | null> {
  await claimDevice(userId);
  // The database library answers a failed request with an error, not a throw; a throw (a stand-in, a bug) counts the same.
  const [packs, seenRev] = await Promise.all([loadCampaignPacks(db, campaignId), loadSeenRev(db, campaignId)]).catch(() => [null, null] as const);
  if (!packs || seenRev === null) {
    // A failed stamp check isn't "changed": the stored copy stays, and serves while the database can't be reached.
    const [campaign, copies] = await Promise.all([readStoredCampaign(userId, campaignId), readStoredPacks(userId, campaignId)]);
    if (!campaign || campaign.packs.some((pack) => !copies.some((copy) => copy.packId === pack.packId))) return null;
    const entries = campaign.packs.flatMap((pack) => copies.find((copy) => copy.packId === pack.packId)?.entries ?? []).sort(byEntryId);
    return { packs: campaign.packs, entries, asOf: campaign.savedAt };
  }
  const copies = await readStoredPacks(userId, campaignId);
  const current = (pack: CampaignPack) => copies.find((copy) => copy.packId === pack.packId && copy.contentRev === (pack.contentRev ?? 0) && copy.seenRev === seenRev);
  const stale = packs.filter((pack) => !current(pack)).map((pack) => pack.packId);
  const downloaded = stale.length > 0 ? await loadCampaignEntries(db, campaignId, stale) : [];
  if (!downloaded) return null;
  const savedAt = new Date().toISOString();
  // Stored as received, by pack, under the stamps read before the download (a change in between moves a stamp, so
  // the copy is downloaded again next time: never kept wrongly).
  // Not waited for: the screen gets its rows at once. The next read finds them all the same, because the device's
  // store does one thing at a time and that read's first step (claimDevice) queues behind these writes.
  for (const packId of stale) {
    const pack = packs.find((p) => p.packId === packId)!;
    void storePack({ userId, campaignId, packId, contentRev: pack.contentRev ?? 0, seenRev, savedAt, entries: downloaded.filter((e) => e.packId === packId) });
  }
  void storeCampaign({ userId, campaignId, packs, seenRev, savedAt });
  const entries = [...packs.flatMap((pack) => current(pack)?.entries ?? []), ...downloaded].sort(byEntryId);
  return { packs, entries };
}

/**
 * The campaign's packs and entries as this person may read them, downloaded once and kept with the setting rules
 * (perf report 2026-11-06, fix 2a): the Setting rules, Rules and GM reference screens reuse what creation and the
 * Pack screen already downloaded, instead of fetching every entry again. Under the same access rules; kept per
 * person and campaign, and forgotten with the setting rules (`forgetCampaignSetting`), after which the next read
 * goes through the device's store again (fix 2b: a stamp check, then only what moved). Each call gets its own lists,
 * so a screen sorting or filtering them can't change another's.
 */
export async function loadCampaignPacksAndEntries(
  db: Db,
  userId: string | null,
  campaignId: string,
  /** How long to wait for a read that is still running; the tests shorten it. */
  waitForRunning = WAIT_FOR_RUNNING,
): Promise<PacksAndEntries | null> {
  // Outside a campaign's screens nobody is named to keep them for (or to store them under): read them afresh.
  if (userId === null) {
    return Promise.all([loadCampaignPacks(db, campaignId), loadCampaignEntries(db, campaignId)]).then(([packs, entries]) => (packs && entries ? { packs, entries } : null));
  }
  const key = `${userId}:${campaignId}`;
  let read = keptRows.get(key);
  if (!read) {
    // After the rules were forgotten while a read was still running: this read waits for that one to end (but not
    // for long: see WAIT_FOR_RUNNING), then asks.
    const before = runningRows.get(key);
    const mine: RowsRead = { started: !before, promise: Promise.resolve(null) };
    const start = () => {
      mine.started = true;
      return readThroughStore(db, userId, campaignId);
    };
    mine.promise = before
      ? Promise.race([before, new Promise<void>((done) => setTimeout(done, waitForRunning))]).then(start)
      : start();
    keptRows.set(key, mine);
    const ended = mine.promise.then(
      () => undefined,
      () => undefined,
    );
    runningRows.set(key, ended);
    void ended.then(() => runningRows.get(key) === ended && runningRows.delete(key));
    // A failed load isn't kept, so the next visit tries again.
    mine.promise.then(
      (value) => value === null && keptRows.get(key) === mine && keptRows.delete(key),
      () => keptRows.get(key) === mine && keptRows.delete(key),
    );
    read = mine;
  }
  const rows = await read.promise;
  return rows && { packs: [...rows.packs], entries: [...rows.entries], ...(rows.asOf ? { asOf: rows.asOf } : {}) };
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
    const calendarRows = needsCalendarRows(rows.packs, rows.entries) ? await loadCalendarRows(db, campaignId) : [];
    if (!calendarRows) return null;
    void storeCampaignExtras(userId, campaignId, { settings: settings ?? null, calendarRows });
    const withCalendars = withCalendarRows(rows.packs, rows.entries, calendarRows);
    return settingInPlay(withCalendars.packs, withCalendars.entries, settings ?? null);
  });
  // A failed load isn't kept, so the next visit tries again.
  kept.set(key, loading);
  loading.then((value) => value === null && kept.delete(key), () => kept.delete(key));
  return loading;
}

/** Forget a campaign's setting rules (after the GM changes them), for everyone signed in on this device; all of them without one. */
export function forgetCampaignSetting(campaignId?: string): void {
  const named = (key: string) => campaignId === undefined || key.endsWith(`:${campaignId}`);
  for (const key of [...kept.keys()]) if (named(key)) kept.delete(key);
  // A read of the rows that is still waiting its turn will ask the database after this moment, so it is as fresh as
  // a new one: it stays, and the screens that come now share it. With no campaign named (sign-out, a test's start)
  // everything goes.
  for (const [key, read] of [...keptRows]) if (named(key) && (read.started || campaignId === undefined)) keptRows.delete(key);
  if (campaignId === undefined) runningRows.clear();
}

// An Update, or its Undo, changes every campaign using the pack, open or not (#574): each campaign's kept setting
// rules are forgotten, as after a change the GM makes in it, so the next read has the pack's parts as they are now.
onPackUpdated(() => {
  for (const key of new Set([...kept.keys(), ...keptRows.keys()])) forgetCampaignSetting(key.slice(key.indexOf(':') + 1));
});
