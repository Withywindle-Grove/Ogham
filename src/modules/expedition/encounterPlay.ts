// Encounter waiting (M5b step 2; docs/05 "Encounter waiting", ruled 2026-10-30, D11 and S2-4;
// supabase/migrations/20261103100000_m5b_2_waiting_encounters.sql). A hit of an encounter check queues one card on the
// GM console; the GM starts it when it suits (in M5b, Start opens the row's text and its stat block references,
// read-only; the fight arrives with M6, ruled 2026-11-03), views it, or dismisses it (Undo).
//   * The card reads its hit (check_results): the check's name, when it fell, and the row the GM tapped (check.setRoll),
//     so a row picked after the card was queued shows on it. Undoing the hit hides its card.
//   * The GM's alone: players never receive waiting encounters (row-level security).
//   * A night hit's "Which watch?" waits for camp (m5b-4): `watch` stays empty until then.
import { defineCommand, fromError, isGm, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { Json } from '../../core/database.types.ts';
import type { Db } from '../../core/supabase.ts';
import type { CheckLine } from './card.ts';
import { ENCOUNTER_STEP_COMMANDS } from './encounterSteps.ts';
import { allRows } from '../library/allRows.ts';
import { toCheckResult, type CheckResult } from './reminderPlay.ts';
import { encounterKey, type EncounterChange } from './encounterTaps.ts';
import { MOST_MET } from './placeCreatures.ts';
import { keyedName } from './placeTree.ts';
import { rowLabel, type ReadTable, type TableRow } from './tables.ts';
import { dismissEncounterSentence, meetEncounterSentence, queueEncounterSentence, startEncounterSentence } from './clockLog.ts';

/**
 * One piece a card from a place was made for (EN2, encounter.meet): the place's piece by its id, or the pack's stat
 * block or person by theirs, with a count: a whole number from 1 to 999, or a dice count as the book writes it ("1d4",
 * "1d4 × 10"; sitting C, C2 "A"), which the GM rolls. The card's Detail rows read it (EN5).
 */
export interface MeetPiece {
  piece?: string;
  /** The bare id; "<meta.id>:<id>" only for a required pack's, where the place's own pack has another by that id (#2126). */
  statBlockId?: string;
  npcId?: string;
  count?: number | string;
  /**
   * The creatures' own hit points at the place (#2010; chp-1 to chp-4), one for each, in the pack's order; null stands
   * once for a line of the place that gives none: the stat block's own. Left out when no line gives one.
   */
  hp?: readonly (number | null)[];
}

// A dice count as the book writes it, the same shape as in public.meet_encounter: "1d4", "d6", "2d6+1", "1d4 × 10".
const DICE_COUNT = /^([0-9]{0,2})d([0-9]{1,3})(?: ?([+−-]) ?([0-9]{1,3}))?(?: ?[×x*] ?([0-9]{1,3}))?$/i;

/** A dice count's parts: `many` dice of `sides`, `add` to their sum, and the sum `times` (null when it isn't multiplied). Null for other words. */
export function diceCountOf(said: string): { many: number; sides: number; add: number; times: number | null } | null {
  const parts = DICE_COUNT.exec(said.trim());
  if (!parts) return null;
  const [, many, sides, sign, add, times] = parts;
  return { many: many ? Number(many) : 1, sides: Number(sides), add: add ? Number(add) * (sign === '+' ? 1 : -1) : 0, times: times ? Number(times) : null };
}

/**
 * A pack's or a piece's count as `encounter.meet` keeps it: a whole number from 1 to `MOST_MET`, or a dice count as written
 * ("1d4", "1d4 × 10"; C2 "A"), a multiplied one only when its highest roll is in those limits; else none.
 */
export function keptCount(count: string | null): number | string | undefined {
  if (count === null) return undefined;
  const within = (n: number) => n >= 1 && n <= MOST_MET;
  const dice = diceCountOf(count);
  if (dice) return dice.times === null || within((dice.many * dice.sides + dice.add) * dice.times) ? count : undefined;
  return /^\d+$/.test(count) && within(Number(count)) ? Number(count) : undefined;
}

export interface WaitingEncounter {
  id: string;
  campaignId: string;
  expeditionId: string | null;
  /** The hit it came from; null for a card made at a place (EN2: exactly one of the two sources is set). */
  checkResultId: string | null;
  /** The place it was met at (EN2); null (or left out) for a hit's card. */
  placeId?: string | null;
  /** The pieces picked at that place; empty for a hit's card. */
  pieces?: MeetPiece[];
  /** The group that meets them in a split party, for a place's card; null otherwise. */
  groupNumber?: number | null;
  /** The characters that the GM picked for it (#2278, a fight in a town): it waits until the GM ends it, whatever the expedition. Null or left out: its group is in it. */
  who?: readonly string[] | null;
  watch: string | null;
  state: 'waiting' | 'started' | 'dismissed';
  createdAt: string;
  version: number;
}

/** A waiting card with the hit it came from. */
export interface EncounterCard {
  encounter: WaitingEncounter;
  hit: CheckResult;
}

/** A waiting card made at a place (EN5, `encounter.meet`): no hit behind it; the place's name as the GM's card reads it. */
export interface MetCard {
  encounter: WaitingEncounter;
  hit: null;
  /** "4. The Customs Shed" (the place's key and name); null when the place can't be read. */
  placeName: string | null;
}

/** Either card in "Waiting for you": a hit's, or one made at a place. */
export type WaitingCard = EncounterCard | MetCard;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

export function toWaitingEncounter(row: Record<string, unknown>): WaitingEncounter {
  return {
    id: String(row.id),
    campaignId: String(row.campaign_id),
    expeditionId: typeof row.expedition_id === 'string' ? row.expedition_id : null,
    checkResultId: typeof row.check_result_id === 'string' ? row.check_result_id : null,
    placeId: typeof row.place_id === 'string' ? row.place_id : null,
    pieces: Array.isArray(row.pieces) ? (row.pieces.filter(isRecord) as MeetPiece[]) : [],
    groupNumber: typeof row.group_number === 'number' ? row.group_number : null,
    ...(Array.isArray(row.who) ? { who: row.who.map(String) } : {}),
    watch: typeof row.watch === 'string' && row.watch.trim() ? row.watch : null,
    state: row.state === 'started' ? 'started' : row.state === 'dismissed' ? 'dismissed' : 'waiting',
    createdAt: String(row.created_at ?? ''),
    version: typeof row.version === 'number' ? row.version : 1,
  };
}

/**
 * The cards waiting on this expedition, newest first: queued, not started or dismissed, and their hit not undone.
 * Null if unreadable (a player reads nothing: the database gives them no rows).
 */
export async function loadWaitingEncounters(db: Db, campaignId: string, expeditionId: string): Promise<EncounterCard[] | null> {
  const { data, error } = await db
    .from('waiting_encounters')
    .select('*')
    .eq('campaign_id', campaignId)
    .eq('expedition_id', expeditionId)
    .eq('state', 'waiting')
    .eq('undone', false)
    .order('created_at', { ascending: false });
  if (error) return null;
  // A card made at a place has no hit (EN2); the place's card is shown by EN5, so this list keeps the hits' cards.
  const waiting = hitCardsWaiting((data ?? []) as Record<string, unknown>[]);
  if (waiting.length === 0) return [];
  const hits = await db
    .from('check_results')
    .select('*')
    .in(
      'id',
      waiting.map((w) => w.checkResultId),
    )
    .eq('undone', false);
  if (hits.error) return null;
  return encounterCardsOf((data ?? []) as Record<string, unknown>[], (hits.data ?? []) as Record<string, unknown>[]);
}

/** The waiting rows queued by a hit (a card made at a place has none, EN2), in the rows' order. Pure. */
function hitCardsWaiting(rows: readonly Record<string, unknown>[]): (WaitingEncounter & { checkResultId: string })[] {
  return rows.map(toWaitingEncounter).filter((w): w is WaitingEncounter & { checkResultId: string } => w.checkResultId !== null);
}

/**
 * The hits' cards from the waiting rows (newest first) and the hits read for them (not undone): a card whose hit is not
 * among them is left out. Pure: loadWaitingEncounters and the GM's Scene's slice (ST3b, #1202) share it.
 */
export function encounterCardsOf(rows: readonly Record<string, unknown>[], hits: readonly Record<string, unknown>[]): EncounterCard[] {
  const byId = new Map(hits.map((r) => [String(r.id), toCheckResult(r)]));
  return hitCardsWaiting(rows).flatMap((encounter) => {
    const hit = byId.get(encounter.checkResultId);
    return hit ? [{ encounter, hit }] : [];
  });
}

/** The waiting rows made at a place (EN5), in the rows' order. Pure. */
function metWaiting(rows: readonly Record<string, unknown>[]): (WaitingEncounter & { placeId: string })[] {
  return rows.map(toWaitingEncounter).filter((w): w is WaitingEncounter & { placeId: string } => w.checkResultId === null && typeof w.placeId === 'string');
}

/**
 * The cards made at a place from the waiting rows (newest first) and their places' rows (id, name, pack_key): each
 * named "4. The Customs Shed", or null when its place is not among them. Pure: loadMetEncounters and the GM's Scene's
 * slice (ST3b, #1202) share it.
 */
export function metCardsOf(rows: readonly Record<string, unknown>[], places: readonly Record<string, unknown>[]): MetCard[] {
  const names = new Map(places.map((r) => [String(r.id), keyedName(typeof r.pack_key === 'string' ? r.pack_key : null, String(r.name ?? ''))]));
  return metWaiting(rows).map((encounter) => ({ encounter, hit: null, placeName: names.get(encounter.placeId) || null }));
}

/**
 * The cards made at a place (EN5) waiting on this expedition, newest first, with each place's name (its key in front,
 * "4. The Customs Shed"). Null if unreadable; a player reads none (row-level security).
 */
export async function loadMetEncounters(db: Db, campaignId: string, expeditionId: string): Promise<MetCard[] | null> {
  const { data, error } = await db
    .from('waiting_encounters')
    .select('*')
    .eq('campaign_id', campaignId)
    .eq('expedition_id', expeditionId)
    .eq('state', 'waiting')
    .eq('undone', false)
    .order('created_at', { ascending: false });
  if (error) return null;
  const rows = (data ?? []) as Record<string, unknown>[];
  const met = metWaiting(rows);
  if (met.length === 0) return [];
  const places = await db.from('places').select('id, name, pack_key').in('id', [...new Set(met.map((w) => w.placeId))]);
  return metCardsOf(rows, (places.data ?? []) as Record<string, unknown>[]);
}

/** "Encounter waiting · Wandering check · Abbey › Mortal: Pilgrims · 1d6", or "· no row yet" before the table pick. */
export function cardWords(card: EncounterCard): string {
  return ['Encounter waiting', card.hit.name, card.hit.rowText ?? 'no row yet'].join(', ');
}

/**
 * What Start (and View) show for the GM: the row the hit read, found again on its table by its range, and the stat
 * blocks it names (their names and one-line descriptions; read-only). Empty when the table or row can't be found.
 */
export function rowOfHit(hit: CheckResult, tables: ReadonlyMap<string, ReadTable>): { table: ReadTable; row: TableRow } | null {
  const table = hit.tableId ? tables.get(hit.tableId) : undefined;
  if (!table || !hit.roll) return null;
  const row = table.rows.find((r) => rowLabel(r) === hit.roll);
  return row ? { table, row } : null;
}

/**
 * Whether a hit on this card line queues an Encounter waiting card: an encounter check's hit does (the mode's
 * wandering check, a place's own); a lost check's doesn't; one of the GM's own checks does when it's marked
 * Encounter check.
 */
export function hitQueuesEncounter(check: Pick<CheckLine, 'source' | 'checkId' | 'encounter' | 'lost'>, reminders: readonly { id: string; encounterCheck: boolean }[] | null): boolean {
  if (check.lost) return false;
  if (check.source === 'gm') {
    const own = reminders?.find((r) => r.id === check.checkId);
    if (own) return own.encounterCheck;
  }
  return check.encounter;
}

// Commands ---------------------------------------------------------------------------------------------------------

type CampaignTarget = { campaignId: string };
const gmOnly = (user: CurrentUser, target: CampaignTarget) => isGm(user, target.campaignId);

async function rpcRow(call: PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>): Promise<CommandResult<WaitingEncounter>> {
  const { data, error } = await call;
  if (error) return fromError(error);
  const row = Array.isArray(data) ? data[0] : data;
  return isRecord(row) ? ok(toWaitingEncounter(row)) : fromError({ code: '42501', message: '' });
}

/** The change of a tap on one waiting card (ST4, #1204), shown at once on the GM's Scene. */
const cardChange = (kind: string, input: { campaignId: string; encounter: WaitingEncounter }, watch?: string) => {
  const payload: EncounterChange = watch === undefined ? { encounterId: input.encounter.id } : { encounterId: input.encounter.id, watch };
  return { campaignId: input.campaignId, kind, values: [encounterKey(input.encounter.id)], payload };
};

/** The characters picked for an encounter (#2278); left out where nobody picks: then its group is in it. */
const pickedFor = (who: readonly string[] | null | undefined) => (who ? { who: [...who] } : {});

/** A hit of an encounter check queues its card (one per hit). Logged Verbose (the hit is the Simple line); Undo takes the card away. */
export const queueEncounter = defineCommand({
  name: 'encounter.queue',
  describe: queueEncounterSentence,
  // Undo marks the waiting encounter it made undone (M5b step 2); the database lists it in public.undoable_makings.
  undo: ['making'],
  log: 'verbose',
  target: (input: { campaignId: string; result: CheckResult; who?: readonly string[] | null }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  run: (db, _user, input) => rpcRow(db.rpc('queue_encounter', { result: input.result.id, ...pickedFor(input.who) })),
});

/** A table's row by what a check's result keeps of it: the table's id and the row's numbers. */
export interface ResolvedRow {
  tableId: string | null;
  roll: string;
}

/** Reads the rows whose encounter is resolved, their tables by the pack's ids; null when they couldn't be read. */
export type ResolvedLoad = () => Promise<readonly ResolvedRow[] | null>;

/**
 * The table rows whose encounter the GM ended with Resolve encounter, which that end stands for (#2368; F24): the hits,
 * not undone, of the cards that `startEncounter` closed; its Undo opens the card again. A row read by hand made no
 * encounter, so it is not among them. The GM's alone (row-level security); null when either read failed.
 */
export async function loadResolvedRows(db: Db, campaignId: string): Promise<ResolvedRow[] | null> {
  const [cards, hits] = await Promise.all([
    allRows((from, to) => db.from('waiting_encounters').select('id, check_result_id').eq('campaign_id', campaignId).eq('state', 'started').eq('undone', false).order('id').range(from, to)),
    allRows((from, to) => db.from('check_results').select('id, table_id, roll').eq('campaign_id', campaignId).eq('outcome', 'hit').eq('undone', false).order('id').range(from, to)),
  ]);
  if (!cards || !hits) return null;
  const ended = new Set(cards.map((card) => card.check_result_id));
  return hits.flatMap((hit) => (hit.roll && ended.has(hit.id) ? [{ tableId: hit.table_id, roll: hit.roll }] : []));
}

/** Whether an encounter was ended (`startEncounter`) and that stands; null when it couldn't be read. */
export async function encounterHasEnded(db: Db, id: string): Promise<boolean | null> {
  const { data, error } = await db.from('waiting_encounters').select('state').eq('id', id).maybeSingle();
  return error ? null : data?.state === 'started';
}

/** Start: in M5b it marks the card started and opens the row's text (M6 turns it into a fight). Logged Simple; Undo puts it back. */
export const startEncounter = defineCommand({
  name: 'encounter.start',
  describe: startEncounterSentence,
  wrote: (input) => ({ table: 'waiting_encounters', id: input.encounter.id }),
  target: (input: { campaignId: string; encounter: WaitingEncounter }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  change: (input) => cardChange('encounter.start', input),
  run: (db, _user, input) => rpcRow(db.rpc('start_encounter', { encounter: input.encounter.id, seen_version: input.encounter.version })),
});

/** Dismiss: the card goes. Logged Simple; Undo brings it back. */
export const dismissEncounter = defineCommand({
  name: 'encounter.dismiss',
  describe: dismissEncounterSentence,
  target: (input: { campaignId: string; encounter: WaitingEncounter }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  change: (input) => cardChange('encounter.dismiss', input),
  run: (db, _user, input) => rpcRow(db.rpc('dismiss_encounter', { encounter: input.encounter.id, seen_version: input.encounter.version })),
});

/** Which watch? (M5b step 4, D18): a night hit's card names the watch that was awake ("2nd watch · Reed, Moss"). The GM's; Undo clears it. */
export const setEncounterWatch = defineCommand({
  name: 'encounter.watch',
  wrote: (input) => ({ table: 'waiting_encounters', id: input.encounter.id }),
  log: 'verbose',
  target: (input: { campaignId: string; encounter: WaitingEncounter; watch: string }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  change: (input) => cardChange('encounter.watch', input, input.watch),
  run: (db, _user, input) => rpcRow(db.rpc('set_encounter_watch', { encounter: input.encounter.id, watch: input.watch, seen_version: input.encounter.version })),
});

/**
 * A waiting encounter made at a place (EN2, enc-19): for the pieces picked there (one, or all of them), with no check
 * behind it. In a split party `group` is the group that meets them; `who`: those the GM picked in a town (#2278). Logged
 * Verbose, the GM's line (SB-5); Undo takes the card away.
 */
export const meetEncounter = defineCommand({
  name: 'encounter.meet',
  describe: meetEncounterSentence,
  // Undo marks the card made at a place undone, never removed (EN2); the database lists it in public.undoable_makings.
  undo: ['making'],
  log: 'verbose',
  target: (input: { campaignId: string; placeId: string; pieces: readonly MeetPiece[]; group?: number | null; who?: readonly string[] | null }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  run: (db, _user, input) => rpcRow(db.rpc('meet_encounter', { place: input.placeId, pieces: input.pieces as unknown as Json, party_group: input.group ?? undefined, ...pickedFor(input.who) })),
});

export const ENCOUNTER_COMMANDS = [queueEncounter, startEncounter, dismissEncounter, setEncounterWatch, meetEncounter, ...ENCOUNTER_STEP_COMMANDS] as const;
