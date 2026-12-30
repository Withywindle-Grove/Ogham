// Party XP and the share-out, as logged commands (the level-up loop, LU2: docs/specs/level-up-loop.md, "The data" and
// "The commands"; supabase/migrations/20261211050000_lu2_824_party_xp.sql).
//   * Party XP is one line a thing that fed it (lu-1, lu-5, lu-6): its source (`foes`, `treasure`, `gm`, or a pack's
//     own), a whole number, what fed it in words, and what it came from. Every member reads it. A line is never
//     deleted: an edit or a removal is a change, and Undo puts it back.
//   * A treasure counted for XP is a `treasure` line naming the treasure (lu-3). The database keeps how many units of
//     which inventory line each counted (public.party_xp_counts, LU7b) and carries them along a split and a merge, so
//     no unit counts twice and one added to a counted stack counts once.
//   * The share-out (xp.shareOut) marks the lines the GM saw shared, writes one record a character (its XP given and
//     its parts, for where-from, lu-10) and raises each character's XP (`actors.classes[].xp`), in one request.
//   * xp.give raises characters' XP at once (lu-29), a GM ruling with its reason; or puts XP into party XP.
// These are the commands' thin shells: each is the GM's alone and calls its database function. What feeds them, the
// split and the screens are the later tickets' (LU3 to LU6). xp.shareOut declares the row it wrote (`wrote`, for its
// toast's Undo; LU4), with its case in src/testing/answeredRows/; the others gain one with their toast.
import { defineCommand, failed, fromError, isGm, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import type { Json } from '../../core/database.types.ts';
import type { LogSentence } from '../../core/events.ts';

/** The three sources every setting has (lu-5); a pack may add its own (lu-6). */
export const CORE_XP_SOURCES = ['foes', 'treasure', 'gm'] as const;

/** What a line of party XP came from: a kind ("fight", "encounter", "inventory_line", …) and that thing's id. */
export interface PartyXpFrom {
  kind: string;
  ref: string;
}

/** One line of party XP. */
export interface PartyXpLine {
  id: string;
  campaignId: string;
  source: string;
  amount: number;
  /** What fed it, in words ("Bog lurker"). */
  what: string;
  from: PartyXpFrom | null;
  /** The share-out it went out in; null while it waits. */
  sharedIn: string | null;
  /** Taken out by the GM before sharing. */
  removed: boolean;
  undone: boolean;
  version: number;
  createdAt: string;
  /** A treasure's count: the units it counted, by the inventory line they are on now (read with the lines). */
  counted?: { lineId: string; units: number }[];
}

/**
 * The parts of one character's share (lu-10, where-from), as the split worked them out: each source's part, each bonus
 * by name, and what the one-level cap and training took. Stored as given; the database reads none of it.
 */
export interface XpShareParts {
  sources?: { source: string; amount: number }[];
  bonuses?: { name: string; amount: number }[];
  capLost?: number;
  trainingLost?: number;
  /**
   * The day and place it was given out, in words ("Day 14, in Brindle"; LU13, lu-37), for the player's Last share-out
   * row. Absent on a record made before LU13: the row then has no line under it.
   */
  when?: string;
}

/** One character's record of one share-out. */
export interface XpShare {
  id: string;
  campaignId: string;
  shareOut: string;
  actorId: string;
  given: number;
  parts: XpShareParts;
  undone: boolean;
  createdAt: string;
}

/** XP for one character: one whole number a class, in the order of the character's classes. */
export interface XpGain {
  actorId: string;
  gains: number[];
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

export function toPartyXpLine(row: Record<string, unknown>): PartyXpLine {
  return {
    id: String(row.id),
    campaignId: String(row.campaign_id),
    source: String(row.source ?? ''),
    amount: typeof row.amount === 'number' ? row.amount : 0,
    what: String(row.what ?? ''),
    from: typeof row.from_kind === 'string' && typeof row.from_ref === 'string' ? { kind: row.from_kind, ref: row.from_ref } : null,
    sharedIn: typeof row.shared_in === 'string' ? row.shared_in : null,
    removed: row.removed === true,
    undone: row.undone === true,
    version: typeof row.version === 'number' ? row.version : 1,
    createdAt: String(row.created_at ?? ''),
    ...(Array.isArray(row.party_xp_counts)
      ? { counted: row.party_xp_counts.filter(isRecord).map((c) => ({ lineId: String(c.line_id), units: typeof c.units === 'number' ? c.units : 0 })) }
      : {}),
  };
}

export function toXpShare(row: Record<string, unknown>): XpShare {
  return {
    id: String(row.id),
    campaignId: String(row.campaign_id),
    shareOut: String(row.share_out),
    actorId: String(row.actor_id),
    given: typeof row.given === 'number' ? row.given : 0,
    parts: isRecord(row.parts) ? (row.parts as XpShareParts) : {},
    undone: row.undone === true,
    createdAt: String(row.created_at ?? ''),
  };
}

type CampaignTarget = { campaignId: string };
const gmOnly = (user: CurrentUser, target: CampaignTarget) => isGm(user, target.campaignId);
type RpcAnswer = PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>;

async function firstRow<T>(call: RpcAnswer, read: (row: Record<string, unknown>) => T): Promise<CommandResult<T>> {
  const { data, error } = await call;
  if (error) return fromError(error);
  const row = Array.isArray(data) ? data[0] : data;
  return isRecord(row) ? ok(read(row)) : fromError({ code: '42501', message: '' });
}

const gainsJson = (gives: readonly XpGain[]): Json => gives.map((give) => ({ actor: give.actorId, gains: [...give.gains] }));

/** What a new line of party XP holds. */
interface NewLine {
  campaignId: string;
  source: string;
  amount: number;
  what: string;
  from?: PartyXpFrom;
}

/** An amount of XP in words: "1,200 XP". */
const xpWords = (amount: unknown) => `${typeof amount === 'number' ? amount.toLocaleString('en') : '0'} XP`;

/** The log line of xp.addToParty (LU3; lu-1): every member's line, by what fed it and its XP. */
const addSentence: LogSentence = (entry, { by }) => {
  const after = entry.main.after ?? {};
  return by(`added ${xpWords(after.amount)} to party XP (${String(after.what ?? 'XP')})`);
};

/** The log line of xp.editPartyLine: the log keeps only what changed, the amount, the words, or both. */
const editSentence: LogSentence = (entry, { by }) => {
  const after = entry.main.after ?? {};
  return by(`changed a line of party XP${typeof after.amount === 'number' ? ` to ${xpWords(after.amount)}` : ''}${typeof after.what === 'string' ? ` (${after.what})` : ''}`);
};

/** The log line of the share-out (LU4): who got what, from the records this reader may see (a player, their own characters'). */
const shareOutSentence: LogSentence = (entry, { names, by, named }) => {
  const got = entry.events
    .filter((e) => e.targetTable === 'xp_shares' && e.after && !e.before)
    .map((e) => {
      const parts = e.after!.parts as { capKept?: unknown } | null | undefined;
      // Keep on a capped share (LU5, lu-12): the GM's house rule is said on the line.
      const kept = typeof parts?.capKept === 'number' && parts.capKept > 0 ? ' kept past the one-level limit' : '';
      return `${named(names.characters, e.after!.actor_id, 'a character')} +${typeof e.after!.given === 'number' ? e.after!.given.toLocaleString('en') : '0'}${kept}`;
    });
  return by(`shared out party XP${got.length > 0 ? ` (${got.join(', ')})` : ''}`);
};

/**
 * The log line of xp.give (LU6, lu-28, lu-29): into party XP, its line; to characters, who got what, from the XP each
 * class gained (the reason is the fiat line's own, under it).
 */
const giveSentence: LogSentence = (entry, { names, by, named }) => {
  const { main } = entry;
  if (main.targetTable === 'party_xp_lines') return by(`gave ${xpWords(main.after?.amount)} into party XP`);
  const xpOf = (row: Record<string, unknown> | null) =>
    (Array.isArray(row?.classes) ? row.classes : []).reduce((sum: number, c) => sum + (typeof (c as { xp?: unknown })?.xp === 'number' ? (c as { xp: number }).xp : 0), 0);
  const got = entry.events
    .filter((e) => e.targetTable === 'actors' && e.before && e.after)
    .map((e) => `${named(names.characters, e.targetId, 'a character')} +${(xpOf(e.after) - xpOf(e.before)).toLocaleString('en')}`);
  return by(`gave XP${got.length > 0 ? ` (${got.join(', ')})` : ''}`);
};

const addLine = (db: Db, input: NewLine) =>
  firstRow(
    db.rpc('add_party_xp', {
      campaign: input.campaignId,
      source: input.source,
      amount: input.amount,
      what: input.what,
      from_kind: input.from?.kind,
      from_ref: input.from?.ref,
    }),
    toPartyXpLine,
  );

/** xp.addToParty: a line of party XP (foes at a fight's or encounter's end, treasure at a settlement, the GM's). */
export const addToPartyXp = defineCommand({
  name: 'xp.addToParty',
  describe: addSentence,
  // The level-up loop (LU2, #824): Undo marks the party XP line, the XP given or the share-out's records undone. The
  // database lists it in public.undoable_makings (20261211050000).
  undo: ['making'],
  target: (input: NewLine) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  // Its toast's Undo (LU13, the foes' XP at a card's close): the line it made, taken out by the Undo.
  wrote: (_input, line: PartyXpLine) => ({ table: 'party_xp_lines', id: line.id }),
  run: (db, _user, input) => addLine(db, input),
});

/** xp.editPartyLine: a waiting line's amount and words. Refused once it is shared or taken out. */
export const editPartyXpLine = defineCommand({
  name: 'xp.editPartyLine',
  describe: editSentence,
  target: (input: { campaignId: string; lineId: string; amount: number; what: string; seenVersion?: number }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  run: (db, _user, input, meta) =>
    firstRow(
      db.rpc('edit_party_xp_line', { line: input.lineId, amount: input.amount, what: input.what, seen_version: meta?.seenVersion ?? input.seenVersion }),
      toPartyXpLine,
    ),
});

/** xp.removePartyLine: a waiting line taken out. It stays, marked; Undo puts it back. */
export const removePartyXpLine = defineCommand({
  name: 'xp.removePartyLine',
  describe: (_entry, { by }) => by('took a line out of party XP'),
  target: (input: { campaignId: string; lineId: string; seenVersion?: number }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  run: (db, _user, input, meta) =>
    firstRow(db.rpc('remove_party_xp_line', { line: input.lineId, seen_version: meta?.seenVersion ?? input.seenVersion }), toPartyXpLine),
});

/** One character's part of a share-out: the XP a class and its parts. */
export interface ShareInput extends XpGain {
  parts: XpShareParts;
}

/**
 * xp.shareOut: the waiting lines the GM saw (`lineIds`) go out in one share-out; each character's record is written
 * and its XP raised, in one request, one Undo. Refused when a line has changed since.
 */
export const shareOutPartyXp = defineCommand({
  name: 'xp.shareOut',
  describe: shareOutSentence,
  // The level-up loop (LU2, #824): Undo marks the party XP line, the XP given or the share-out's records undone. The
  // database lists it in public.undoable_makings (20261211050000).
  undo: ['making'],
  target: (input: { campaignId: string; lineIds: string[]; shares: ShareInput[] }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  // Its toast's Undo (LU4): the first record it wrote; the Undo takes the whole request back.
  wrote: (_input, shares: XpShare[]) => (shares[0] ? { table: 'xp_shares', id: shares[0].id } : null),
  run: async (db, _user, input): Promise<CommandResult<XpShare[]>> => {
    // The day and place (LU13): words or nothing; the database reads none of the parts, so the shape is checked here.
    if (input.shares.some((share) => share.parts.when !== undefined && (typeof share.parts.when !== 'string' || share.parts.when.length > SHARE_WHEN_MAX))) {
      return failed("The share-out's day and place must be words of 120 characters or fewer.");
    }
    const { data, error } = await db.rpc('share_out_party_xp', {
      campaign: input.campaignId,
      lines: input.lineIds,
      shares: input.shares.map((share) => ({ actor: share.actorId, gains: [...share.gains], parts: share.parts as Json })),
    });
    if (error) return fromError(error);
    const rows = Array.isArray(data) ? data.filter(isRecord) : [];
    return rows.length > 0 ? ok(rows.map(toXpShare)) : fromError({ code: '42501', message: '' });
  },
});

/** What xp.give gives: XP straight to characters, or a line into party XP (lu-29). */
export type GiveXpInput =
  | { campaignId: string; to: 'characters'; gives: XpGain[] }
  | { campaignId: string; to: 'party'; amount: number; what: string };

/**
 * xp.give (the GM's exception, lu-29): XP to characters, taken at once with no gate; or into party XP, where it waits
 * for safety. A GM ruling: its reason rides on the log line (runCommand's `reason`).
 */
export const giveXp = defineCommand({
  name: 'xp.give',
  describe: giveSentence,
  // The level-up loop (LU2, #824): Undo marks the party XP line, the XP given or the share-out's records undone. The
  // database lists it in public.undoable_makings (20261211050000).
  undo: ['making'],
  target: (input: GiveXpInput) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  fiat: () => true,
  // Its toast's Undo (LU6, #829): the line it put into party XP, or the first character it raised; the Undo takes the
  // whole request back.
  wrote: (_input, given: { actorIds: string[]; line: PartyXpLine | null }) =>
    given.line ? { table: 'party_xp_lines', id: given.line.id } : given.actorIds[0] ? { table: 'actors', id: given.actorIds[0] } : null,
  run: async (db, _user, input): Promise<CommandResult<{ actorIds: string[]; line: PartyXpLine | null }>> => {
    if (input.to === 'party') {
      const made = await addLine(db, { campaignId: input.campaignId, source: 'gm', amount: input.amount, what: input.what });
      return made.ok ? ok({ actorIds: [], line: made.value }) : made;
    }
    const { data, error } = await db.rpc('give_xp', { campaign: input.campaignId, gives: gainsJson(input.gives) });
    if (error) return fromError(error);
    return ok({ actorIds: Array.isArray(data) ? data.map(String) : [], line: null });
  },
});

/**
 * A campaign's party XP lines not yet shared out, oldest first (every member reads them, lu-1), and its treasure lines
 * shared out before, which `countedTreasure` needs so a treasure is never counted twice; null when they can't be read.
 * One request, bounded to what the readers use, not every line the campaign ever had (review of #1049, nit 4).
 */
export async function loadPartyXpLines(db: Db, campaignId: string): Promise<PartyXpLine[] | null> {
  const { data, error } = await db
    .from('party_xp_lines')
    .select('*, party_xp_counts(line_id, units)')
    .eq('campaign_id', campaignId)
    .or(`shared_in.is.null,from_kind.eq.${TREASURE_FROM}`)
    .order('created_at');
  if (error) return null;
  return (data ?? []).filter(isRecord).map(toPartyXpLine);
}

/** The XP an encounter already gave to party XP: its standing lines' sum, or null for none. 'unread' when the read failed, so it is never offered twice. */
export async function loadEncounterXp(db: Db, campaignId: string, encounterId: string): Promise<number | null | 'unread'> {
  const { data, error } = await db.from('party_xp_lines').select('amount, removed, undone').eq('campaign_id', campaignId).eq('from_kind', ENCOUNTER_FROM).eq('from_ref', encounterId);
  if (error) return 'unread';
  const standing = (data ?? []).filter(isRecord).map(toPartyXpLine).filter((line) => !line.removed && !line.undone);
  return standing.length > 0 ? standing.reduce((sum, line) => sum + line.amount, 0) : null;
}

/** The campaign's Treasure gives XP (04 `treasureXp`): false turns the pack's figure off; true or anything else follows it. */
export async function loadTreasureXp(db: Db, campaignId: string): Promise<boolean | null> {
  const { data } = await db.from('campaigns').select('settings').eq('id', campaignId).maybeSingle();
  const settings = (data as { settings?: unknown } | null)?.settings;
  const said = isRecord(settings) ? settings.treasureXp : undefined;
  return typeof said === 'boolean' ? said : null;
}

/** The rows Share party XP reads for Who shares (LU4, E36): the approved, active characters and hirelings, oldest first. */
export async function loadShareActors(db: Db, campaignId: string): Promise<Record<string, unknown>[] | null> {
  const { data, error } = await db
    .from('actors')
    .select('id, name, kind, level, classes, race_ref, fields, edited_fields, creation, expertise, portrait_asset_id, approval, status, created_at')
    .eq('campaign_id', campaignId)
    .in('kind', ['pc', 'hireling'])
    .eq('approval', 'approved')
    .eq('status', 'active')
    .order('created_at');
  return error ? null : ((data ?? []) as Record<string, unknown>[]);
}

/** The longest day and place a share-out record keeps (`XpShareParts.when`). */
export const SHARE_WHEN_MAX = 120;

/**
 * A character's last share-out record not undone (LU13, lu-37: the Player tab's Last share-out row); null before the
 * first, 'unread' when it can't be read.
 */
export async function loadLastShare(db: Db, actorId: string): Promise<XpShare | null | 'unread'> {
  const { data, error } = await db.from('xp_shares').select('*').eq('actor_id', actorId).eq('undone', false).order('created_at', { ascending: false }).limit(1);
  if (error) return 'unread';
  const row = (data ?? [])[0];
  return isRecord(row) ? toXpShare(row) : null;
}

/**
 * The XP each character was given by share-outs made at or after `since` and not undone (LU5, the one-level cap by the
 * session, B3), summed by character; null when they can't be read.
 */
export async function loadSharesSince(db: Db, campaignId: string, since: string): Promise<Map<string, number> | null> {
  const { data, error } = await db.from('xp_shares').select('actor_id, given').eq('campaign_id', campaignId).eq('undone', false).gte('created_at', since);
  if (error) return null;
  const given = new Map<string, number>();
  for (const row of (data ?? []).filter(isRecord)) {
    const id = String(row.actor_id);
    given.set(id, (given.get(id) ?? 0) + (typeof row.given === 'number' ? row.given : 0));
  }
  return given;
}

/** How many units of each inventory line the standing lines of party XP have counted (lu-3): never again. */
export function countedTreasure(lines: readonly PartyXpLine[]): Map<string, number> {
  const counted = new Map<string, number>();
  for (const line of lines) {
    if (line.undone) continue;
    for (const { lineId, units } of line.counted ?? []) counted.set(lineId, (counted.get(lineId) ?? 0) + units);
  }
  return counted;
}

/** What a treasure's line came from: its inventory line (`from_kind`). */
export const TREASURE_FROM = 'inventory_line';

/** What an encounter's party XP line names it came from: the waiting encounter. */
export const ENCOUNTER_FROM = 'encounter';

export const PARTY_XP_COMMANDS = [addToPartyXp, editPartyXpLine, removePartyXpLine, shareOutPartyXp, giveXp] as const;
