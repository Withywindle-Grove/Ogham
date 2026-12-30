// Setting rules attached to a campaign (docs/07-content-packs.md, docs/04-data-model.md CampaignPack): the GM
// attaches packs from their own library, with optional-rule choices (starting at their defaults); players read
// the player-facing parts. They stack in one order (homebrew on top by default) with the GM's per-entry
// exceptions, and each campaign can have its own homebrew pack. Every change here is logged in the campaign.
import { readSourceTitles, type SourceTitles } from './sourceTitles.ts';
import { readStatBlockLayout, type StatBlockLayout } from './statBlockLayout.ts';
import { storedDowntime, storedGroups, storedOptionOrder, storedParts } from './storedLists.ts';
import { storedPrefers } from './supplementList.ts';
import { requiredIds } from './libraryList.ts';
import type { SupplementGroup } from './supplementGroups.ts';
import type { SupplementPart } from './supplementParts.ts';
import { defineCommand, failed, fromWrite, isGm, ok, type CommandResult } from '../../core/commands.ts';
import type { Json } from '../../core/database.types.ts';
import type { Db } from '../../core/supabase.ts';
import { readEntries, rowsOf, withHiddenParts, withSentHiddenParts } from './entryRead.ts';
import { encumbranceModeOf, ruleGroupPicksOf, withRuleGroupPick, type EncumbranceMode } from '../../core/campaignSettings.ts';
import { defaultChoices, readOptions, type Choices } from './options.ts';
import type { EntryKind, PackEntry, PackKind } from './packFile.ts';
import { ruleGroupsOf, type RuleSource } from './ruleGroups.ts';
import { ruleSourcesOf, type RuleSourcePack } from './attachedPacks.ts';
import { moveInStack, placeNewPack, stackOrder, type PriorityChange, type StackPack } from './stack.ts';
import { packRefId } from './packMeta.ts';
import { homebrewStartSentence, rulesAttachSentence, rulesDetachSentence, rulesOptionsSentence, rulesPreferSentence, rulesReorderSentence } from './libraryLog.ts';

export interface CampaignPack {
  /** The link between the campaign and the pack. */
  id: string;
  campaignId: string;
  packId: string;
  name: string;
  /** The pack's short name for popups (meta.shortName), or its name. */
  shortName: string;
  /** The pack's own `meta.id`, which another pack's pinned copy names (sn-1b, `pinnedFrom`); absent without one. */
  metaId?: string;
  /** The id other packs' "<meta.id>:<id>" links name it by: its `meta.id`, else its short name's slug (packMeta.ts; December 5a). */
  refId?: string | null;
  version: string;
  kind: PackKind;
  optionChoices: Choices;
  priority: number;
  /**
   * The GM's exceptions: entries ("kind:id" → name) this pack wins whatever the order. The GM gets them all; a
   * player only those for entries they can read (ruled 2026-10-29, A4: the exceptions themselves are the GM's).
   */
  overrides: Record<string, string>;
  /** The campaign's own homebrew pack (never in anyone's library). */
  campaignHomebrew: boolean;
  /**
   * The pack's content stamp (`packs.content_rev`, perf fix 2b): a whole number the database bumps whenever the pack's
   * entries or hidden fields change. The on-device copy of the pack's entries is used only while it matches. Absent
   * in fixtures built by hand (tests): read as 0.
   */
  contentRev?: number;
  /**
   * The pack's format version (`packs.format_version`), which says how its places' `type` reads (lb-18, E-D2:
   * `placeTypeOf`); the device's copy carries it too (E-D5). Absent in fixtures built by hand (tests).
   */
  formatVersion?: number;
  /** The pack's sources map (07 `meta.sourceTitles`, G-212): code → the book's own title; absent or {} without one. */
  sourceTitles?: SourceTitles;
  /** How the pack lays out its stat blocks (07 `meta.statBlockLayout`, pf-13); absent or null without one. */
  statBlockLayout?: StatBlockLayout | null;
  /** The pack's parts (sp-8; storedLists.ts), when its file has a `parts` list: the campaign allows its toolkit and adventure parts one by one (campaignAllowed.ts). */
  parts?: SupplementPart[];
  /** The pack's groups (sp-10, sp-11), when its file has a `groups` list: the campaign allows a pick-many group's members one by one. */
  groups?: SupplementGroup[];
  /** The pack's `downtime` section (07, Downtime; storedLists.ts), when its file has one: its activities (magicLists.ts). */
  downtime?: Record<string, unknown>;
  /** Its optional rules by id, in its file's order (#462; storedLists.ts); absent for a pack stored without it. */
  optionOrder?: string[];
  /** The setting a supplement or add-on was written for (`meta.prefers`, sp-9, else the first pack it `requires`): a pack id, words only ("Written for …"); absent without one. */
  prefers?: string;
  /** The packs it needs (`meta.requires`, by meta id): an add-on's setting; absent for a pack that needs none. */
  requires?: string[];
}

/** The packs a pack's extra meta says it needs, when it names any (`meta.requires`). */
function requiresOf(extraMeta: unknown): { requires?: string[] } {
  const requires = extraMeta && typeof extraMeta === 'object' && !Array.isArray(extraMeta) ? requiredIds((extraMeta as { requires?: unknown }).requires) : [];
  return requires.length > 0 ? { requires } : {};
}

/**
 * An entry in the campaign's setting rules; `entryId` is its row (an item line points back to it). `removed`: the pack's
 * newest version left it out while something here still used it, so it is kept, marked removed (#316): read by name,
 * offered nowhere (the stack marks it off, `resolveStack`).
 */
export type CampaignEntry = PackEntry & { packId: string; entryId?: string; removed?: true; /** An item sent as its face (`withFacesMarked`, itemFace.ts). */ face?: true };

const asStrings = (value: unknown): Record<string, string> =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, String(v)]))
    : {};
const asChoices = (value: unknown): Choices => asStrings(value);

/**
 * The GM's exceptions, by link (ruled 2026-10-29, A4): kept where only the GM reads them; the database gives a
 * player only those for entries the player can read, so their device picks the same winning version.
 */
async function loadExceptions(db: Db, campaignId: string): Promise<Map<string, Record<string, string>> | null> {
  const { data, error } = await db.rpc('campaign_exceptions', { campaign: campaignId });
  if (error || !data) return null;
  return exceptionsOf(data);
}

/** The exceptions as `campaign_exceptions` sends them, by link. */
const exceptionsOf = (rows: readonly { id: string; overrides: Json }[]) => new Map(rows.map((row) => [row.id, asStrings(row.overrides)]));

/** A pack's own `meta.id` (kept with its other meta), as `{ metaId }`, or nothing without one (sn-1b). */
const metaIdOf = (meta: unknown): { metaId?: string } => {
  const value = meta && typeof meta === 'object' && !Array.isArray(meta) ? (meta as { id?: unknown }).id : null;
  return typeof value === 'string' && value.trim() ? { metaId: value.trim() } : {};
};

/** A pack's optional short name (meta.shortName, kept with its other meta), for popups. */
const shortNameOf = (meta: unknown): string | null => {
  const value = meta && typeof meta === 'object' && !Array.isArray(meta) ? (meta as { shortName?: unknown }).shortName : null;
  return typeof value === 'string' && value.trim() ? value.trim() : null;
};

/** A pack's stored `parts`, `groups`, `downtime` and order of its rules (storedLists.ts), each only when its file has one. */
const listsOf = (meta: unknown): Pick<CampaignPack, 'parts' | 'groups' | 'downtime' | 'optionOrder'> => {
  const parts = storedParts(meta);
  const groups = storedGroups(meta);
  const downtime = storedDowntime(meta);
  const optionOrder = storedOptionOrder(meta);
  return { ...(parts ? { parts } : {}), ...(groups ? { groups } : {}), ...(downtime ? { downtime } : {}), ...(optionOrder ? { optionOrder } : {}) };
};

/** The setting rules attached to a campaign, top of the stack first. Null if they couldn't be loaded. */
export async function loadCampaignPacks(db: Db, campaignId: string): Promise<CampaignPack[] | null> {
  const [{ data, error }, secrets] = await Promise.all([
    db
      .from('campaign_packs')
      .select('id, campaign_id, pack_id, option_choices, priority, packs(name, version, kind, campaign_id, extra_meta, content_rev, format_version)')
      .eq('campaign_id', campaignId),
    loadExceptions(db, campaignId),
  ]);
  if (error || !secrets) return null;
  return packsOf(data, secrets);
}

/** A link of the campaign to a pack, with its pack, as the read of `campaign_packs` above embeds it (and `campaign_rules` sends it). */
type PackLinkRow = {
  id: string;
  campaign_id: string;
  pack_id: string;
  option_choices: Json;
  priority: number;
  packs: { name: string; version: string; kind: string; campaign_id: string | null; extra_meta: Json; content_rev: number; format_version: number } | null;
};

/** The setting rules from their links and the GM's exceptions, top of the stack first: the one shape both reads give. */
export function packsOf(data: readonly PackLinkRow[], secrets: ReadonlyMap<string, Record<string, string>>): CampaignPack[] {
  return stackOrder(
    data.map((row) => ({
      id: row.id,
      campaignId: row.campaign_id,
      packId: row.pack_id,
      name: row.packs?.name ?? 'Setting rules',
      shortName: shortNameOf(row.packs?.extra_meta) ?? row.packs?.name ?? 'Setting rules',
      ...metaIdOf(row.packs?.extra_meta),
      refId: packRefId(row.packs?.extra_meta, row.packs?.name ?? ''),
      sourceTitles: readSourceTitles(row.packs?.extra_meta),
      statBlockLayout: readStatBlockLayout(row.packs?.extra_meta),
      ...listsOf(row.packs?.extra_meta),
      ...(storedPrefers(row.packs?.extra_meta) ? { prefers: storedPrefers(row.packs?.extra_meta) } : {}),
      ...requiresOf(row.packs?.extra_meta),
      version: row.packs?.version ?? '',
      kind: (row.packs?.kind ?? 'setting') as PackKind,
      optionChoices: asChoices(row.option_choices),
      priority: row.priority,
      overrides: secrets.get(row.id) ?? {},
      campaignHomebrew: row.packs?.campaign_id === row.campaign_id,
      contentRev: typeof row.packs?.content_rev === 'number' ? row.packs.content_rev : 0,
      ...(typeof row.packs?.format_version === 'number' ? { formatVersion: row.packs.format_version } : {}),
    })),
  );
}

/**
 * The campaign's seen stamp (`campaign_rules_revs.seen_rev`, perf fix 2b): bumped by the database when what a member
 * may read changes without any pack changing (an item no longer known, a pack attached, detached, moved or its
 * options changed, an exception changed; an item made known moves the known-items stamp instead, ST2 #1199). A
 * campaign with no row yet is at 0. Null when it couldn't be read.
 */
export async function loadSeenRev(db: Db, campaignId: string): Promise<number | null> {
  return (await loadRulesStamps(db, campaignId))?.seenRev ?? null;
}

/**
 * The campaign's two stamps in one read: the seen stamp (`loadSeenRev`) and the known-items stamp
 * (`campaign_rules_revs.known_rev`; ST2, #1199), which moves when the party first holds an item and the seen stamp no
 * longer does. A campaign with no row yet is at 0 for both. Null when it couldn't be read.
 */
export async function loadRulesStamps(db: Db, campaignId: string): Promise<{ seenRev: number; knownRev: number } | null> {
  const { data, error } = await db.from('campaign_rules_revs').select('seen_rev, known_rev').eq('campaign_id', campaignId).maybeSingle();
  if (error) return null;
  return { seenRev: data?.seen_rev ?? 0, knownRev: data?.known_rev ?? 0 };
}

/**
 * The ids of the items that the party knows (it has held them): what decides, with the shop's list, which items a
 * player's own read of the library holds. Null if they couldn't be loaded.
 */
export async function loadKnownItems(db: Db, campaignId: string): Promise<ReadonlySet<string> | null> {
  const ids = new Set<string>();
  for (let from = 0; ; from += LIBRARY_PAGE) {
    const { data, error } = await db.from('known_items').select('item_id').eq('campaign_id', campaignId).order('item_id').range(from, from + LIBRARY_PAGE - 1);
    if (error) return null;
    for (const { item_id } of data) ids.add(item_id);
    if (data.length < LIBRARY_PAGE) return ids;
  }
}

/** How many entries one request for the campaign's library asks for (the database sends at most 1,000). */
export const LIBRARY_PAGE = 1000;
/** How many times one page of the library is asked for at most, and the least waits between the tries (ms). */
const LIBRARY_TRIES = 3;
const LIBRARY_WAITS = [500, 1500];
const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/**
 * Is a failed read worth another try? Yes when the database stopped the query at its time limit (57014), ran short
 * of room or connections (53…, 08…, PGRST000 to PGRST003), or the request never got an answer (no code, no status).
 * No for everything else: a refusal or a wrong request gives the same answer again.
 */
export function worthAnotherTry(error: unknown, status?: number): boolean {
  const code = codeOf(error);
  // No code: the request never got an answer (status 0), or a server in front of the database answered for it. Only
  // a server's own failure (500 and up) is worth another try; its refusal (401, 403, 429…) is final.
  if (code === '') return status === undefined || status === 0 || status >= 500;
  return code === '57014' || code.startsWith('53') || code.startsWith('08') || /^PGRST00[0-3]$/.test(code);
}

function codeOf(error: unknown): string {
  const code = typeof error === 'object' && error !== null ? (error as { code?: unknown }).code : undefined;
  return typeof code === 'string' ? code : '';
}

/**
 * How many times a page is asked for after this failure. A query the database stopped at its time limit cost it the
 * whole limit: it is asked for once more only, so a busy database isn't loaded three times over.
 */
function triesFor(error: unknown): number {
  return codeOf(error) === '57014' ? 2 : LIBRARY_TRIES;
}
type LibraryRow = { id: string; pack_id: string; kind: string; pack_entry_id: string; name: string; data: Json; removed: boolean };

/**
 * Every entry of the campaign's setting rules this person may see in THIS campaign (players: the player-facing kinds
 * only, and an item only when this campaign has opened it). With `packIds`, only those packs' entries (the on-device
 * cache downloads just the packs whose stamp moved); without, every attached pack's.
 * Asked of the database by campaign (`campaign_library`; ruled hd-2, 2026-11-11): a pack's entries carry no campaign,
 * so a plain read of them can't keep one campaign's reveal out of another campaign on the same pack.
 */
export async function loadCampaignEntries(
  db: Db,
  campaignId: string,
  packIds?: readonly string[],
  /** The wait before another try of a page; the tests wait no time. */
  wait: (ms: number) => Promise<void> = sleep,
  /** true when the reader plays in this campaign (#969): a player holds no hidden part, so none is asked for. */
  asPlayer = false,
): Promise<CampaignEntry[] | null> {
  let ids = packIds ? [...packIds] : null;
  if (!ids) {
    const links = await db.from('campaign_packs').select('pack_id').eq('campaign_id', campaignId);
    if (links.error) return null;
    ids = links.data.map((link) => link.pack_id);
  }
  if (ids.length === 0) return [];
  const wanted = ids;
  // A page at a time by key (the last id received), not by offset: each page costs the database the same.
  const data: LibraryRow[] = [];
  for (let after: string | null = null; ; ) {
    const args = { campaign: campaignId, packs: wanted, page_size: LIBRARY_PAGE, ...(after ? { after_id: after } : {}) };
    let page: { data: LibraryRow[] | null; error: unknown; status?: number } = await db.rpc('campaign_library', args);
    // A page the database gave up on, or that never reached it, is asked for again (it only reads, so asking twice
    // changes nothing): on 5 December one page passed the database's time limit while three devices reloaded, and the
    // whole character screen failed to open for it. A refusal or a wrong request is final.
    for (let tried = 1; page.error && tried < triesFor(page.error) && worthAnotherTry(page.error, page.status); tried += 1) {
      // Up to as much again is added to the wait, so three devices that failed together don't ask together again.
      const ms = LIBRARY_WAITS[Math.min(tried - 1, LIBRARY_WAITS.length - 1)]!;
      await wait(ms + Math.floor(Math.random() * ms));
      page = await db.rpc('campaign_library', args);
    }
    if (page.error || !page.data) return null;
    data.push(...page.data);
    if (page.data.length < LIBRARY_PAGE) break;
    after = page.data[page.data.length - 1]!.id;
  }
  // The GM gets items' hidden fields back; players never receive them, and a player's device doesn't ask (#969). Which
  // entries are kept, marked removed (#316), comes with each row (spec review, finding 9): a plain read of the entries
  // hides an item that starts unidentified from a player, whose face campaign_library sends, so its mark came from there
  // or not at all.
  const whole = await withHiddenParts(db, libraryRowsOf(data), { asPlayer });
  if (!whole) return null;
  return entriesOf(whole);
}

/** The rows `campaign_library` sends, with their data as an object, ready for their hidden parts. */
const libraryRowsOf = (rows: readonly LibraryRow[]) => rows.map((row) => ({ ...row, packId: row.pack_id, data: (row.data ?? {}) as Record<string, unknown> }));

/** The entries from `campaign_library`'s rows with their hidden parts laid over: the one shape both reads give. */
function entriesOf(rows: readonly (Omit<LibraryRow, 'data'> & { data: Record<string, unknown> })[]): CampaignEntry[] {
  return rows.map((row) => ({
    entryId: row.id,
    packId: row.pack_id,
    kind: row.kind as EntryKind,
    packEntryId: row.pack_entry_id,
    name: row.name,
    data: row.data,
    ...(row.removed === true ? { removed: true as const } : {}),
  }));
}

/** A pack the device holds a copy of, with the stamps the copy was stored under (SB-2, #880). */
export interface HeldPack {
  packId: string;
  contentRev: number;
  seenRev: number;
  /** The known-items stamp the copy was patched up to (ST2, #1199); a copy without one holds 0. */
  knownRev?: number;
}

/** The setting rules from their one read (`campaign_rules`; SB-2, #880). */
export interface CampaignRules {
  /** The setting rules attached to the campaign, top of the stack first, as `loadCampaignPacks` gives them. */
  packs: CampaignPack[];
  /** The campaign's seen stamp the answer was read under, as `loadSeenRev` gives it. */
  seenRev: number;
  /** The packs whose entries this answer carries: every pack but those the device holds under the same stamps. */
  sent: string[];
  /** The entries of the packs sent, as `loadCampaignEntries` gives them for those packs. */
  entries: CampaignEntry[];
  /** The campaign's known-items stamp the answer was read under (ST2, #1199). */
  knownRev: number;
  /**
   * From the packs not sent: the items made known since the held copies' known-items stamp, and the patches naming
   * one, as `entries` gives entries (ST2, #1199). Each replaces the held copy's entry with the same row id.
   */
  known: CampaignEntry[];
  /** The calendar rows the database lets this person see, as `loadCalendarRows` gives them. */
  calendarRows: CalendarRow[];
}

/** The answer of `campaign_rules`, as the database sends it: one key per read of the chain it replaces. */
interface RulesAnswer {
  links: PackLinkRow[];
  exceptions: { id: string; overrides: Json }[];
  seen_rev: number;
  sent: string[];
  entries: LibraryRow[];
  secrets: { id: string; data: Record<string, unknown> }[];
  calendars: CalendarRow[];
  /** ST2, #1199 (…_st2_1199_known_items_read.sql). */
  known_rev: number;
  known: LibraryRow[];
}

/**
 * The campaign's setting rules in one read (SB-2, #880; spec speed-batch): the packs with their stamps and the GM's
 * exceptions, the seen stamp, the entries (with the hidden parts this person may read) of every pack the device does not
 * hold under the same stamps, and the calendar rows, in place of the chain of `loadCampaignPacks` and `loadSeenRev`,
 * then `loadCampaignEntries`, then `loadCalendarRows`. The database function sends what that chain sent, under the
 * reader's own rights (hard rule 5). A read the database (or a server in front of it) gave up on is asked for again as
 * a page of the library was (`worthAnotherTry`); one that got no answer, or was aborted, is not. `unreached` when no answer came from the
 * database (offline: the request never reached it, as a failed stamp read was), null when the database refused or gave
 * up on it (as a failed library page was), or when it was aborted.
 */
export async function loadCampaignRules(
  db: Db,
  campaignId: string,
  held: readonly HeldPack[],
  signal?: AbortSignal,
  /** The wait before another try; the tests wait no time. */
  wait: (ms: number) => Promise<void> = sleep,
): Promise<CampaignRules | 'unreached' | null> {
  const args = {
    campaign: campaignId,
    held: held.map((h) => ({ pack: h.packId, content_rev: h.contentRev, seen_rev: h.seenRev })),
    // The held copies' known-items stamp (ST2, #1199): what was made known since is sent to patch them. With no copy
    // held, every pack is sent whole and nothing is asked.
    ...(held.length > 0 ? { known: Math.min(...held.map((h) => h.knownRev ?? 0)) } : {}),
  };
  const ask = () => {
    const call = db.rpc('campaign_rules', args);
    return signal ? call.abortSignal(signal) : call;
  };
  // No code and no status: the request never got an answer (offline). Not asked again: the stored copy serves at once,
  // as it did when the stamp reads failed (they had no second try).
  const unreached = (answer: { error: unknown; status?: number }) => codeOf(answer.error) === '' && !answer.status;
  let answer: { data: Json | null; error: unknown; status?: number } = await ask();
  for (let tried = 1; answer.error && !signal?.aborted && !unreached(answer) && tried < triesFor(answer.error) && worthAnotherTry(answer.error, answer.status); tried += 1) {
    const ms = LIBRARY_WAITS[Math.min(tried - 1, LIBRARY_WAITS.length - 1)]!;
    await wait(ms + Math.floor(Math.random() * ms));
    if (signal?.aborted) break;
    answer = await ask();
  }
  if (signal?.aborted) return null;
  if (answer.error) return unreached(answer) ? 'unreached' : null;
  if (!answer.data) return null;
  // The function's own answer (supabase/migrations/…_sb2_880_campaign_rules.sql): its keys are always there.
  const rules = answer.data as unknown as RulesAnswer;
  const secrets = new Map(rules.secrets.map((s) => [s.id, s.data]));
  return {
    packs: packsOf(rules.links, exceptionsOf(rules.exceptions)),
    seenRev: rules.seen_rev,
    sent: rules.sent,
    entries: entriesOf(withSentHiddenParts(libraryRowsOf(rules.entries), secrets)),
    knownRev: rules.known_rev,
    known: entriesOf(withSentHiddenParts(libraryRowsOf(rules.known), secrets)),
    calendarRows: rules.calendars,
  };
}

/**
 * Players see the date and season (ruled 2026-10-30; 05 S17-11): a player's device doesn't read calendars with the
 * rest of the setting rules, so it asks the database for the part of them players may see (their GM-only fields
 * never come back), and for which pack's calendar the GM's exception prefers, so stacking picks the same one as the
 * GM's device. The GM already has them. Null when it couldn't be read.
 */
export async function addCampaignCalendars(
  db: Db,
  campaignId: string,
  packs: CampaignPack[],
  entries: CampaignEntry[],
): Promise<{ packs: CampaignPack[]; entries: CampaignEntry[] } | null> {
  if (!needsCalendarRows(packs, entries)) return { packs, entries };
  const rows = await loadCalendarRows(db, campaignId);
  if (!rows) return null;
  return withCalendarRows(packs, entries, rows);
}

/** A player's calendar row as the database sends it (`campaign_calendars`); the device cache stores them as received. */
export interface CalendarRow {
  id: string;
  pack_id: string;
  pack_entry_id: string;
  name: string;
  data: unknown;
  preferred: boolean;
}

/** Whether the calendars need asking for: the GM's entries already have them; no packs, nothing to ask. */
export function needsCalendarRows(packs: readonly CampaignPack[], entries: readonly CampaignEntry[]): boolean {
  return !entries.some((e) => e.kind === 'calendar') && packs.length > 0;
}

/** The calendar rows the database lets this person see, as sent. Null when they couldn't be read. */
export async function loadCalendarRows(db: Db, campaignId: string): Promise<CalendarRow[] | null> {
  const { data, error } = await db.rpc('campaign_calendars', { campaign: campaignId });
  if (error) return null;
  return data ?? [];
}

/** The calendar rows joined to the packs and entries (the pure half of addCampaignCalendars). */
export function withCalendarRows(packs: CampaignPack[], entries: CampaignEntry[], rows: readonly CalendarRow[]): { packs: CampaignPack[]; entries: CampaignEntry[] } {
  if (rows.length === 0) return { packs, entries };
  const calendars: CampaignEntry[] = rows.map((row) => ({
    entryId: row.id,
    packId: row.pack_id,
    kind: 'calendar',
    packEntryId: row.pack_entry_id,
    name: row.name,
    data: row.data && typeof row.data === 'object' && !Array.isArray(row.data) ? (row.data as Record<string, unknown>) : {},
  }));
  const preferred = rows.filter((row) => row.preferred);
  return {
    packs: packs.map((pack) => {
      const mine = preferred.filter((row) => row.pack_id === pack.packId);
      return mine.length === 0 ? pack : { ...pack, overrides: { ...pack.overrides, ...Object.fromEntries(mine.map((row) => [`calendar:${row.pack_entry_id}`, row.name])) } };
    }),
    entries: [...entries, ...calendars],
  };
}

/** The campaign's stack as the stacking rules need it, or a plain message. */
async function loadStack(db: Db, campaignId: string): Promise<StackPack[] | string> {
  const [{ data, error }, secrets] = await Promise.all([
    db.from('campaign_packs').select('id, pack_id, priority, pack_name, packs(kind)').eq('campaign_id', campaignId),
    loadExceptions(db, campaignId),
  ]);
  if (error || !secrets) return "Couldn't read this campaign's setting rules. Try again.";
  return data.map((row) => ({
    id: row.id,
    packId: row.pack_id,
    name: row.pack_name,
    priority: row.priority,
    kind: (row.packs?.kind ?? 'setting') as PackKind,
    overrides: secrets.get(row.id) ?? {},
  }));
}

/** Writes new priorities one link at a time, in the order given (the log line leads with the first). */
async function writePriorities(db: Db, changes: PriorityChange[]): Promise<CommandResult<null>> {
  for (const change of changes) {
    const written = fromWrite(await db.from('campaign_packs').update({ priority: change.priority }).eq('id', change.id).select('id'));
    if (!written.ok) return written;
  }
  return ok(null);
}

/** A pack link as the rule sources read it, its pack's meta beside it. */
interface SourceLink {
  pack_id: string;
  pack_name: string;
  priority: number;
  option_choices: unknown;
  packs: { kind: string; extra_meta: Json; format_version: number } | null;
}

/**
 * The campaign's optional rules by pack, top of the stack first, with each pack's own choices: what the `ruleKey`
 * groups are worked out from (07: one choice per group). Null when they couldn't be read. Its read is an adapter: the
 * links with their packs' meta and the options feed the one builder (`ruleSourcesOf`, spec setting-in-play), so a pack
 * in chapters reads as one here too. A supplement's lists are built from the options read (what a clash reads).
 * `joining`: a pack about to be attached, read as if its link were already there.
 */
async function loadRuleSources(db: Db, campaignId: string, joining: SourceLink): Promise<RuleSource[] | null> {
  const links = await db.from('campaign_packs').select('id, pack_id, priority, pack_name, option_choices, packs(kind, extra_meta, format_version)').eq('campaign_id', campaignId);
  if (links.error) return null;
  const all: SourceLink[] = [...links.data, joining];
  const ids = all.map((row) => row.pack_id);
  const options = rowsOf(await readEntries(db, { packIds: ids, kinds: ['option'], hidden: true }));
  if (!options) return null;
  const packs = all.map((row): RuleSourcePack => {
    const meta = row.packs?.extra_meta;
    const prefers = storedPrefers(meta);
    return {
      packId: row.pack_id,
      name: row.pack_name,
      shortName: shortNameOf(meta) ?? row.pack_name,
      kind: (row.packs?.kind ?? 'setting') as PackKind,
      optionChoices: asChoices(row.option_choices),
      priority: row.priority,
      ...metaIdOf(meta),
      refId: packRefId(meta, row.pack_name),
      sourceTitles: readSourceTitles(meta),
      ...listsOf(meta),
      ...(prefers ? { prefers } : {}),
      ...requiresOf(meta),
      ...(typeof row.packs?.format_version === 'number' ? { formatVersion: row.packs.format_version } : {}),
    };
  });
  return ruleSourcesOf(packs, (packId) =>
    options.filter((o) => o.packId === packId).map((o) => ({ kind: 'option' as const, packEntryId: o.packEntryId, name: o.name, data: o.data })),
  );
}

/** The campaign's settings as stored (an object), or null when they couldn't be read. */
async function loadSettings(db: Db, campaignId: string): Promise<Record<string, unknown> | null> {
  const found = await db.from('campaigns').select('settings').eq('id', campaignId).maybeSingle();
  if (found.error) return null;
  const value = found.data?.settings;
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/** A topic a newly attached pack brings a rival rule for ("New choice for <topic>", 07). */
export interface NewChoice {
  ruleKey: string;
  topic: string;
}

const ALREADY_ATTACHED_WORDS = 'Those setting rules are already in this campaign.';
/** The choices in use couldn't be read or saved, so the pack isn't attached (#1984). */
export const CHOICES_NOT_KEPT_WORDS = "Couldn't keep the campaign's rule choices as they are, so the setting rules weren't added. Try again.";

/**
 * Before a pack is attached (07, `ruleKey`): for every group the new pack joins, the choice in use stays as it was,
 * pinned as the GM's pick when there was none, so the new rule changes nothing until the GM confirms it. Gives back
 * the topics with a new choice to offer. Saved before the link is, and a read or a save that fails refuses: once
 * attached, the new pack's rule would decide at once (#1984). A pin left by an attach that then failed names the pack
 * that decides already. A topic in `answered` is one the GM gave to the new pack before it was added (#2100): not
 * pinned, not offered.
 */
async function keepChoicesBeforeAttach(db: Db, campaignId: string, joining: SourceLink, answered: readonly string[]): Promise<CommandResult<NewChoice[]>> {
  const [sources, settings] = await Promise.all([loadRuleSources(db, campaignId, joining), loadSettings(db, campaignId)]);
  if (!sources || !settings) return failed(CHOICES_NOT_KEPT_WORDS);
  const picks = ruleGroupPicksOf(settings);
  const without = sources.filter((s) => s.packId !== joining.pack_id);
  const before = ruleGroupsOf(without, picks);
  const joined = ruleGroupsOf(sources, picks).filter((g) => g.offers.length > 1 && !answered.includes(g.ruleKey) && g.offers.some((o) => o.source.packId === joining.pack_id));
  let next = settings;
  for (const group of joined) {
    const standing = before.find((g) => g.ruleKey === group.ruleKey);
    if (standing && !group.picked) next = withRuleGroupPick(next, group.ruleKey, standing.winner.source.packId);
  }
  if (next !== settings) {
    const saved = fromWrite(await db.from('campaigns').update({ settings: next as Json }).eq('id', campaignId).select('id'));
    if (!saved.ok) return failed(CHOICES_NOT_KEPT_WORDS);
  }
  return ok(joined.map((g) => ({ ruleKey: g.ruleKey, topic: g.topic })));
}

/** The campaign's load method, saved with any other `change` of its settings; nothing is written when neither moves. */
async function saveLoadMethod(db: Db, campaignId: string, mode: EncumbranceMode, change: (settings: Record<string, unknown>) => Record<string, unknown> = (s) => s): Promise<CommandResult<null>> {
  const settings = await loadSettings(db, campaignId);
  if (!settings) return failed("Couldn't read the campaign's settings to change its load method. Try again.");
  const changed = change(settings);
  if (changed === settings && encumbranceModeOf(settings) === mode) return ok(null);
  const encumbrance = settings.encumbrance && typeof settings.encumbrance === 'object' && !Array.isArray(settings.encumbrance) ? settings.encumbrance : {};
  const next = { ...changed, encumbrance: { ...encumbrance, mode } };
  const moved = fromWrite(await db.from('campaigns').update({ settings: next as Json }).eq('id', campaignId).select('id'));
  return moved.ok ? ok(null) : moved;
}

/** The pack is in the campaign, but its way of counting load, which the GM said yes to, couldn't be saved (#2100). */
export const LOAD_NOT_CHANGED_WORDS = "The setting rules were added, but the way load counts couldn't be changed. Change it in Rules for this campaign.";

/**
 * The GM attaches setting rules from their own library; optional rules start at their defaults unless given. `load`: the
 * GM said yes to the pack's own way of counting load (#2100), so the campaign's load method moves in the same logged
 * change, and the pack's rule counts for the topics (`ruleKeys`) that decide it. Without it the method never moves.
 */
export const attachPack = defineCommand({
  name: 'rules.attach',
  describe: rulesAttachSentence,
  target: (input: { campaignId: string; packId: string; optionChoices?: Choices; load?: { mode: EncumbranceMode; ruleKeys: readonly string[] } }) => ({ campaignId: input.campaignId }),
  allowed: (user, target) => isGm(user, target.campaignId),
  run: async (db, _user, input): Promise<CommandResult<{ id: string; newChoices: NewChoice[] }>> => {
    let choices = input.optionChoices;
    if (!choices) {
      // An option kept, marked removed (#316), is no longer the pack's: a campaign attaching it now never gets its choice.
      // The defaults are read from the readable part (#965): a campaign starts at what players may read.
      const options = rowsOf(await readEntries(db, { packIds: [input.packId], kinds: ['option'], removed: false }));
      if (!options) return failed("Couldn't read the optional rules. Try again.");
      choices = defaultChoices(readOptions(options.map((o) => ({ kind: 'option' as const, packEntryId: o.packEntryId, name: o.name, data: o.data }))));
    }
    const [stack, pack] = await Promise.all([loadStack(db, input.campaignId), db.from('packs').select('name, kind, extra_meta, format_version').eq('id', input.packId).maybeSingle()]);
    if (typeof stack === 'string') return failed(stack);
    if (pack.error) return failed(CHOICES_NOT_KEPT_WORDS);
    if (stack.some((link) => link.packId === input.packId)) return failed(ALREADY_ATTACHED_WORDS);
    // New rules go on top, under any homebrew at the top. Added before the others move, so the log line names them.
    const { priority, shift } = placeNewPack(stack, (pack.data?.kind ?? 'setting') as PackKind);
    const kept = await keepChoicesBeforeAttach(db, input.campaignId, { pack_id: input.packId, pack_name: pack.data?.name ?? '', priority, option_choices: choices, packs: pack.data }, input.load?.ruleKeys ?? []);
    if (!kept.ok) return kept;
    const result = await db
      .from('campaign_packs')
      .insert({ campaign_id: input.campaignId, pack_id: input.packId, option_choices: choices as Json, priority })
      .select('id');
    if (result.error?.code === '23505') return failed(ALREADY_ATTACHED_WORDS);
    const saved = fromWrite(result);
    if (!saved.ok) return saved;
    const shifted = await writePriorities(db, shift);
    if (!shifted.ok) return shifted;
    if (input.load) {
      // After the link: a pack that couldn't be added must not leave the campaign counting its way. The new pack is on
      // top, so its rule decides its topic without a pick; a pick that names another pack moves to it.
      const { mode, ruleKeys } = input.load;
      const moved = await saveLoadMethod(db, input.campaignId, mode, (settings) =>
        ruleKeys.filter((key) => ruleGroupPicksOf(settings)[key]).reduce((next, key) => withRuleGroupPick(next, key, input.packId), settings),
      );
      if (!moved.ok) return failed(LOAD_NOT_CHANGED_WORDS);
    }
    return ok({ id: saved.value.id, newChoices: kept.value });
  },
});

/** The GM changes the optional-rule choices of attached setting rules. */
/**
 * The GM changes optional rules: one pack's choices (`campaignPackId`), and in the same logged change any other packs'
 * a change moves too (`others`: an add-on its parent hides goes back to its default, A1; a preset, A8) and the
 * campaign's load method when the change moves the setting's (`encumbranceMode`, A3, bq3-13). Undo is the same command
 * with what each had before.
 */
export const setPackOptions = defineCommand({
  name: 'rules.setOptions',
  describe: rulesOptionsSentence,
  target: (input: {
    campaignId: string;
    campaignPackId: string;
    optionChoices: Choices;
    others?: readonly { campaignPackId: string; optionChoices: Choices }[];
    encumbranceMode?: EncumbranceMode;
  }) => ({ campaignId: input.campaignId }),
  allowed: (user, target) => isGm(user, target.campaignId),
  run: async (db, _user, input): Promise<CommandResult<{ id: string }>> => {
    const first = fromWrite(await db.from('campaign_packs').update({ option_choices: input.optionChoices as Json }).eq('id', input.campaignPackId).select('id'));
    if (!first.ok) return first;
    for (const other of input.others ?? []) {
      if (other.campaignPackId === input.campaignPackId) continue;
      const saved = fromWrite(await db.from('campaign_packs').update({ option_choices: other.optionChoices as Json }).eq('id', other.campaignPackId).select('id'));
      if (!saved.ok) return saved;
    }
    if (input.encumbranceMode === undefined) return first;
    const moved = await saveLoadMethod(db, input.campaignId, input.encumbranceMode);
    return moved.ok ? first : moved;
  },
});

/** The GM detaches setting rules from the campaign (they stay in the library). The campaign's homebrew stays. */
export const detachPack = defineCommand({
  name: 'rules.detach',
  describe: rulesDetachSentence,
  target: (input: { campaignId: string; campaignPackId: string }) => ({ campaignId: input.campaignId }),
  allowed: (user, target) => isGm(user, target.campaignId),
  run: async (db, _user, input): Promise<CommandResult<{ id: string }>> => {
    const link = await db.from('campaign_packs').select('pack_id').eq('id', input.campaignPackId).maybeSingle();
    // The campaign's own homebrew goes like any other (ruled 2026-10-24); saving homebrew again brings it back.
    const removed = fromWrite(await db.from('campaign_packs').delete().eq('id', input.campaignPackId).select('id'));
    if (!removed.ok || !link.data) return removed;
    // A ruleKey group this pack decided falls back to the next pack's choice (07), in the same logged change.
    const settings = await loadSettings(db, input.campaignId);
    if (!settings) return removed;
    const gone = link.data.pack_id;
    const lost = Object.entries(ruleGroupPicksOf(settings)).filter(([, packId]) => packId === gone);
    if (lost.length === 0) return removed;
    const next = lost.reduce((acc, [ruleKey]) => withRuleGroupPick(acc, ruleKey, null), settings);
    const fallen = fromWrite(await db.from('campaigns').update({ settings: next as Json }).eq('id', input.campaignId).select('id'));
    return fallen.ok ? removed : fallen;
  },
});

/** The GM moves setting rules one place up or down the stack (higher ones win when two have the same entry). */
export const moveSettingRules = defineCommand({
  name: 'rules.reorder',
  describe: rulesReorderSentence,
  target: (input: { campaignId: string; campaignPackId: string; direction: 'up' | 'down' }) => ({ campaignId: input.campaignId }),
  allowed: (user, target) => isGm(user, target.campaignId),
  run: async (db, _user, input): Promise<CommandResult<null>> => {
    const stack = await loadStack(db, input.campaignId);
    if (typeof stack === 'string') return failed(stack);
    return writePriorities(db, moveInStack(stack, input.campaignPackId, input.direction));
  },
});

/**
 * The GM's exception for one entry: these setting rules' version wins whatever the order (campaignPackId), or
 * back to the order (null). The entry's name is kept with it, so the log can say which entry. Every exception is
 * kept where only the GM reads it (ruled 2026-10-29, A4).
 */
export const preferEntry = defineCommand({
  name: 'rules.prefer',
  describe: rulesPreferSentence,
  target: (input: { campaignId: string; key: string; name: string; campaignPackId: string | null }) => ({ campaignId: input.campaignId }),
  allowed: (user, target) => isGm(user, target.campaignId),
  run: async (db, _user, input): Promise<CommandResult<null>> => {
    const stack = await loadStack(db, input.campaignId);
    if (typeof stack === 'string') return failed(stack);
    // The chosen pack first, so the log line leads with it.
    const ordered = [...stack].sort((a, b) => Number(b.id === input.campaignPackId) - Number(a.id === input.campaignPackId));
    for (const link of ordered) {
      const kept = link.overrides;
      const others = Object.fromEntries(Object.entries(kept).filter(([key]) => key !== input.key));
      const next = link.id === input.campaignPackId ? { ...others, [input.key]: input.name } : others;
      if (JSON.stringify(next) === JSON.stringify(kept)) continue;
      const written = fromWrite(await db.from('campaign_pack_secrets').update({ overrides: next }).eq('id', link.id).select('id'));
      if (!written.ok) return written;
    }
    return ok(null);
  },
});

/**
 * The campaign's own homebrew pack (one-off items, custom foes, anything made in the editor): made the first
 * time it's needed, on top of the stack. Returns its pack id; if it already exists, that one.
 */
export const startHomebrew = defineCommand({
  name: 'rules.homebrew',
  describe: homebrewStartSentence,
  target: (input: { campaignId: string; campaignName: string }) => ({ campaignId: input.campaignId }),
  allowed: (user, target) => isGm(user, target.campaignId),
  run: async (db, user, input): Promise<CommandResult<string>> => {
    const found = await db.from('packs').select('id').eq('campaign_id', input.campaignId).maybeSingle();
    if (found.error) return failed("Couldn't check for this campaign's homebrew. Try again.");
    let packId = found.data?.id;
    if (!packId) {
      const made = fromWrite(
        await db
          .from('packs')
          .insert({ owner_user_id: user.id, campaign_id: input.campaignId, name: `${input.campaignName} homebrew`, kind: 'homebrew', format_version: 2 })
          .select('id'),
      );
      if (!made.ok) return made;
      packId = made.value.id;
    }
    const linked = await db.from('campaign_packs').select('id').eq('campaign_id', input.campaignId).eq('pack_id', packId).maybeSingle();
    if (linked.error) return failed("Couldn't check for this campaign's homebrew. Try again.");
    if (linked.data) return ok(packId);
    const stack = await loadStack(db, input.campaignId);
    if (typeof stack === 'string') return failed(stack);
    const { priority } = placeNewPack(stack, 'homebrew');
    const attached = fromWrite(await db.from('campaign_packs').insert({ campaign_id: input.campaignId, pack_id: packId, priority }).select('id'));
    return attached.ok ? ok(packId) : attached;
  },
});
