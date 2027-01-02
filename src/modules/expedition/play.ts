// The clock, sessions and expeditions as the campaign keeps them (M5 step 5; docs/04 "Session", "Expedition",
// "Campaign clock"; docs/05 "Expeditions, time and light"; ruled 2026-10-29: D18–D23, D32, E36, afternoon ruling 1).
// One seconds counter per campaign moves only when the GM moves it: the mode's main advance (+N on a long press),
// Advance time, Downtime's +1 day, +1 week or a later day; it goes back by Undo alone (roll back, rollBack.ts). A
// session marks play, never the clock. An expedition keeps where the clock was when it started and who went, and
// its end keeps how long it took; a full rest gives back the ability uses that come back on a rest or a day.
// Each command is an intent with a request id, and names the copy it was made from, so two devices can't
// overwrite each other (supabase/migrations/…_m5_clock.sql). Every one undoes from the log.
import { defineCommand, failed, fromError, isGm, ok, type ChangeTarget, type CommandResult, type CurrentUser, type RunMeta } from '../../core/commands.ts';
import { makePlaceInRequest, type PackPlaceEntry } from './placeFromPack.ts';
import { DEFAULT_TIME } from '../../core/campaignSettings.ts';
import { taggedDb } from '../../core/eventTags.ts';
import type { Json } from '../../core/database.types.ts';
import type { Db } from '../../core/supabase.ts';
import { toCharacterRef, type CharacterRef } from '../characters/commands.ts';
import type { BonusHpColumns } from '../characters/hp.ts';
import { limitedAbilities, type LimitedAbility } from '../characters/playState.ts';
import { clockShown, isPartOfDay, partOfDay, readClock, timeExtraOf, timeUnits, turnsPerHourOf, unitName, type Amount, type TimeUnits } from './clock.ts';
import { chooseWayInRequest } from './exploration.ts';
import { turnPartsSent, type TurnPart } from './groupPlans.ts';
import type { Chance, Mode } from './modes.ts';
import { backAtPlace } from './placePlay.ts';
import type { Advance as ProcedureAdvance, Summary as ProcedureSummaryOf } from './procedure.ts';
import type { TurnClock } from './placeKnowledge.ts';
import type { WayOfExploring } from './wayOfExploring.ts';
import { campaignRow, resetInStep } from './townPlay.ts';
import { advanceSentence, endDowntimeSentence, endExpeditionAtSentence, endExpeditionSentence, endSessionSentence, fastTravelSentence, fullRestSentence, methodSentence, partOfDaySentence, passDowntimeSentence, safePathsSentence, safePlaceSentence, seasonNotNowSentence, sessionNumberSentence, setTimeSentence, startDowntimeSentence, startExpeditionSentence, startSessionSentence, startTimeSentence } from './clockLog.ts';
import { plainLinks, plainTrimmed } from '../library/linkMarks.ts';

/** What one advance (or several summed up) brought: the engine's result. */
export type ProcedureSummary = ProcedureAdvance | ProcedureSummaryOf;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

export interface Clock {
  id: string;
  campaignId: string;
  seconds: number;
  /** The copy this device has: a save from an older one is refused. */
  version: number;
}

export interface Session {
  id: string;
  campaignId: string;
  number: number;
  startedAt: string;
  endedAt: string | null;
  version: number;
}

export interface Expedition {
  id: string;
  campaignId: string;
  /** The exploration mode's id. */
  mode: string;
  /** On the campaign clock. */
  startedAt: number;
  /**
   * Where the step count starts (EB7; Francis, sitting B, 8 Dec 2026): the campaign clock at the last change of
   * method, so the band reads "turn 1" after a crossing. Absent: no change yet, the count reads from `startedAt`.
   */
  stepsFrom?: number;
  endedAt: number | null;
  /** The approved, active characters when it started (a snapshot, E36). */
  whoWent: string[];
  /** How long it took (seconds), once ended; whether the party had its full rest. */
  summary: { seconds: number | null; fullRest: boolean } | null;
  /** The GM used the pack's safe paths in Leave the dungeon (sq-2: logged as expedition.safePaths). */
  safePaths: boolean;
  /**
   * In a safe place? (m8b-0 delivery 5): the GM's answer on End expedition's summary; null until answered (and while
   * under way: Undo of End forgets it). Yes offers Start downtime · Not yet under the summary.
   */
  endedSafe: boolean | null;
  /** When it was started, in real time (so a session started after it is a session resumed mid-dungeon, DG16). */
  createdAt: string | null;
  version: number;
}

/** What Scene shows: the clock, the session running and the expedition under way (each null when there's none). */
export interface SceneState {
  clock: Clock | null;
  session: Session | null;
  expedition: Expedition | null;
  /**
   * The GM said "Not now" to "Which season?" and no session has started since (ruled 2026-10-30): it isn't asked
   * again, on any GM device, until the next session.
   */
  seasonNotNow: boolean;
  /** A session has been played in this campaign before (so a session not running now is paused or ended; B7). */
  played?: boolean;
  /** The newest session's number (running or not, never undone): the paused band's "Session N." (S9). */
  lastSession?: number | null;
  /**
   * Adventure or Downtime (dt-2, M5b step 6a): End expedition leaves the campaign in Adventure, with no expedition
   * running ("in town"); Start downtime and End downtime are their own taps. Missing: read as Downtime (as before).
   */
  campaignMode?: 'adventure' | 'downtime';
  /** The newest expedition's mode (ended or under way, not undone): the current mode between expeditions; null if none. */
  lastMode?: string | null;
}

/** Whether "Not now" (said at `saidAt`) still holds: no session (not undone) has started since. */
export function seasonNotNowHolds(saidAt: string | null, latestSessionStart: string | null): boolean {
  if (!saidAt) return false;
  return latestSessionStart === null || Date.parse(latestSessionStart) <= Date.parse(saidAt);
}

const num =(value: unknown, fallback = 0) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);

export function toClock(row: Record<string, unknown>): Clock {
  return { id: String(row.id), campaignId: String(row.campaign_id), seconds: num(row.seconds), version: num(row.version, 1) };
}

export function toSession(row: Record<string, unknown>): Session {
  return {
    id: String(row.id),
    campaignId: String(row.campaign_id),
    number: num(row.number, 1),
    startedAt: String(row.started_at ?? ''),
    endedAt: typeof row.ended_at === 'string' ? row.ended_at : null,
    version: num(row.version, 1),
  };
}

export function toExpedition(row: Record<string, unknown>): Expedition {
  const summary = isRecord(row.summary) ? row.summary : null;
  return {
    id: String(row.id),
    campaignId: String(row.campaign_id),
    mode: String(row.mode ?? ''),
    startedAt: num(row.started_at),
    ...(typeof row.steps_from === 'number' ? { stepsFrom: row.steps_from } : {}),
    endedAt: typeof row.ended_at === 'number' ? row.ended_at : null,
    whoWent: Array.isArray(row.who_went) ? row.who_went.map(String) : [],
    summary: summary ? { seconds: typeof summary.seconds === 'number' ? summary.seconds : null, fullRest: summary.fullRest === true } : null,
    safePaths: row.safe_paths === true,
    endedSafe: typeof row.ended_safe === 'boolean' ? row.ended_safe : null,
    createdAt: typeof row.created_at === 'string' ? row.created_at : null,
    version: num(row.version, 1),
  };
}

/** The campaign's clock, its running session and its expedition under way. Null if they couldn't be loaded. */
export async function loadScene(db: Db, campaignId: string): Promise<SceneState | null> {
  const [clock, session, expedition, campaign, latest, lastTrip] = await Promise.all([
    db.from('campaign_clocks').select('*').eq('campaign_id', campaignId).maybeSingle(),
    db.from('sessions').select('*').eq('campaign_id', campaignId).is('ended_at', null).eq('undone', false).maybeSingle(),
    db.from('expeditions').select('*').eq('campaign_id', campaignId).is('ended_at', null).eq('undone', false).maybeSingle(),
    db.from('campaigns').select('season_not_now_at, mode').eq('id', campaignId).maybeSingle(),
    db.from('sessions').select('started_at, number').eq('campaign_id', campaignId).eq('undone', false).order('started_at', { ascending: false }).limit(1),
    db.from('expeditions').select('mode').eq('campaign_id', campaignId).eq('undone', false).order('created_at', { ascending: false }).limit(1),
  ]);
  if (clock.error || session.error || expedition.error || campaign.error || latest.error || lastTrip.error) return null;
  return readScene({ clock: clock.data, session: session.data, expedition: expedition.data, campaign: campaign.data, latest: latest.data?.[0] ?? null, lastTrip: lastTrip.data?.[0] ?? null });
}

/** The GM's clock on the campaign store (DC4, #887): the campaign's clock row as the GM reads it; null: none yet. */
export interface GmClock {
  clock: Clock | null;
}

/**
 * The GM's clock slice's read (DC4, #887; docs/specs/device-copy.md, Next day and Next turn): the clock row, under the
 * reader's own rights. One request, with no tick: its answer counts as tick 0, so every tick reads it again and none is
 * skipped (a one-row read; a tick read apart from the row could cover a change the row was read before).
 */
export async function readGmClock(db: Db, campaignId: string): Promise<{ value: GmClock; tick: number } | null> {
  const { data, error } = await db.from('campaign_clocks').select('*').eq('campaign_id', campaignId).maybeSingle();
  if (error) return null;
  return { value: { clock: isRecord(data) ? toClock(data) : null }, tick: 0 };
}

/**
 * The scene from its rows (each null when there is none): the clock, the running session and the expedition under way,
 * the campaign's mode and "Not now", the newest session and the newest expedition. Pure: `loadScene` and the players'
 * Scene on the campaign store (perf P3a, public.scene_for_players) read the same rows through it.
 */
export function readScene(rows: { clock: unknown; session: unknown; expedition: unknown; campaign: unknown; latest: unknown; lastTrip: unknown }): SceneState {
  const record = (value: unknown) => (isRecord(value) ? value : null);
  const [clock, session, expedition, campaign, latest, lastTrip] = [rows.clock, rows.session, rows.expedition, rows.campaign, rows.latest, rows.lastTrip].map(record);
  const campaignMode = campaign?.mode === 'adventure' ? 'adventure' : 'downtime';
  const lastMode = typeof lastTrip?.mode === 'string' ? lastTrip.mode : null;
  const saidAt = typeof campaign?.season_not_now_at === 'string' ? campaign.season_not_now_at : null;
  const latestStart = typeof latest?.started_at === 'string' ? latest.started_at : null;
  return {
    clock: clock ? toClock(clock) : null,
    session: session ? toSession(session) : null,
    expedition: expedition ? toExpedition(expedition) : null,
    seasonNotNow: seasonNotNowHolds(saidAt, latestStart),
    played: latestStart !== null,
    lastSession: typeof latest?.number === 'number' ? latest.number : null,
    campaignMode,
    lastMode,
  };
}

/**
 * The kinds of log line the strip's Undo steps back through: the clock's moves. Move on (place.moveOn, December step
 * 4) is one: it moves the clock by the way's turns in the same request as the place.
 */
export const CLOCK_MOVES = ['time.advance', 'time.advanceBy', 'time.partOfDay', 'time.downtime', 'time.set', 'place.moveOn', 'night.end'] as const;

/** This person's newest move of the clock that isn't undone yet (what the strip's Undo undoes), or null. */
export async function latestClockMove(db: Db, campaignId: string, userId: string): Promise<string | null> {
  const mine = await db
    .from('events')
    .select('id')
    .eq('campaign_id', campaignId)
    .eq('actor_user_id', userId)
    .in('type', [...CLOCK_MOVES])
    .order('seq', { ascending: false })
    .limit(20);
  const ids = (mine.data ?? []).map((e) => (e as { id: string }).id);
  if (mine.error || ids.length === 0) return null;
  const reverted = await db.from('events').select('reverts_event_id').in('reverts_event_id', ids);
  if (reverted.error) return null;
  const gone = new Set((reverted.data ?? []).map((e) => (e as { reverts_event_id: string }).reverts_event_id));
  return ids.find((id) => !gone.has(id)) ?? null;
}

/** A travel day the card started after a move of the clock: its log line, and the group whose day it was. */
export interface DayStart {
  eventId: string;
  group: number;
}

/**
 * The travel days the expedition's groups were moved on to since a move of the clock, not undone yet, newest first,
 * one per request: the travel card starts the morning in its own request after the clock reaches it, so the strip's
 * Undo of that move takes these back too (gate walk, finding 1a: a forced march came back as a fresh day). Only a day
 * that moved an existing row on counts: a group's first day (a new expedition, or a group split off since) was made,
 * not moved on, and stays (review of #617). Empty when there are none; null when they couldn't be read.
 */
export async function dayStartsAfter(db: Db, campaignId: string, expeditionId: string, moveId: string): Promise<DayStart[] | null> {
  const [move, rows, starts] = await Promise.all([
    db.from('events').select('seq, request_id').eq('id', moveId).maybeSingle(),
    db.from('travel_groups').select('id, group_number').eq('campaign_id', campaignId).eq('expedition_id', expeditionId),
    // Seq is compared below, not in the query: a number, newest first, within the last 50 starts.
    db
      .from('events')
      .select('id, seq, request_id, target_id, before, after')
      .eq('campaign_id', campaignId)
      .eq('type', 'travel.dayStart')
      .eq('target_table', 'travel_groups')
      .order('seq', { ascending: false })
      .limit(50),
  ]);
  if (move.error || !move.data || rows.error || starts.error) return null;
  const from = Number((move.data as { seq: number }).seq);
  // The days the move itself started (fix F86/F87: in its own request) go back with it; only later ones are listed.
  const own = (move.data as { request_id?: string | null }).request_id ?? null;
  const groupOf = new Map(((rows.data ?? []) as { id: string; group_number: number }[]).map((r) => [String(r.id), Number(r.group_number)]));
  const dayOf = (snapshot: unknown) => (snapshot && typeof snapshot === 'object' ? (snapshot as { day?: unknown }).day : undefined);
  const after = ((starts.data ?? []) as { id: string; seq: number; request_id: string | null; target_id: string | null; before: unknown; after: unknown }[]).filter((e) => {
    const was = dayOf(e.before);
    const now = dayOf(e.after);
    return Number(e.seq) > from && (own === null || e.request_id !== own) && groupOf.has(String(e.target_id)) && typeof was === 'number' && typeof now === 'number' && was < now;
  });
  if (after.length === 0) return [];
  const reverted = await db.from('events').select('reverts_event_id').in('reverts_event_id', after.map((e) => e.id));
  if (reverted.error) return null;
  const gone = new Set((reverted.data ?? []).map((e) => (e as { reverts_event_id: string }).reverts_event_id));
  const seen = new Set<string>();
  const found: DayStart[] = [];
  for (const e of after) {
    if (gone.has(e.id)) continue;
    const request = e.request_id ?? e.id;
    if (seen.has(request)) continue;
    seen.add(request);
    found.push({ eventId: e.id, group: groupOf.get(String(e.target_id))! });
  }
  return found;
}

/** What stands in the way of undoing a move of the clock that started a travel day (ud-2): the newest later change. */
export interface StandsInTheWay {
  kind: 'move' | 'forcedMarch' | 'other';
  group: number;
  /** A move's place by name (where the group is entering, or arrived), when it has one. */
  place: string | null;
}

/**
 * The newest change, not undone, made to a travel day that a move of the clock started (in the move's own request),
 * after that move: a Move…, a forced march, or something else (a pace, an activity's points). It is why Undo of the
 * move is refused whole (ruled ud-1). Null when nothing stands in the way or it couldn't be read. The mechanism of
 * ud-2 only: no screen says it yet (the refusal's words wait for approval).
 */
export async function standsInTheWay(db: Db, campaignId: string, moveId: string): Promise<StandsInTheWay | null> {
  const move = await db.from('events').select('seq, request_id').eq('id', moveId).maybeSingle();
  const request = (move.data as { request_id?: string | null } | null)?.request_id ?? null;
  if (move.error || !move.data || !request) return null;
  const own = await db.from('events').select('seq, target_id').eq('campaign_id', campaignId).eq('request_id', request).eq('target_table', 'travel_groups');
  const started = (own.data ?? []) as { seq: number; target_id: string | null }[];
  if (own.error || started.length === 0) return null;
  const rows = [...new Set(started.map((e) => String(e.target_id)))];
  const from = Math.max(...started.map((e) => Number(e.seq)));
  const later = await db
    .from('events')
    .select('id, seq, type, request_id, target_id, after, reverts_event_id')
    .eq('campaign_id', campaignId)
    .eq('target_table', 'travel_groups')
    .in('target_id', rows)
    .order('seq', { ascending: false })
    .limit(50);
  if (later.error) return null;
  type Change = { id: string; seq: number; type: string; request_id: string | null; target_id: string | null; after: unknown; reverts_event_id: string | null };
  const since = ((later.data ?? []) as Change[]).filter((e) => Number(e.seq) > from);
  const gone = new Set(since.map((e) => e.reverts_event_id).filter(Boolean));
  const found = since.find((e) => !e.reverts_event_id && !gone.has(e.id));
  if (!found) return null;
  const after = (found.after && typeof found.after === 'object' ? found.after : {}) as { group_number?: unknown; pending_place_name?: unknown };
  const group = Number(after.group_number ?? 1);
  if (found.type === 'travel.forceMarch') return { kind: 'forcedMarch', group, place: null };
  if (found.type !== 'travel.move') return { kind: 'other', group, place: null };
  // Entering a place: its name as the GM has it is in the GM's part of the row (fm-1: travel_group_secrets, changed in
  // the move's own request; only the GM reads those lines). The row itself keeps only the players' name, once shown.
  const secret = found.request_id
    ? await db.from('events').select('after').eq('campaign_id', campaignId).eq('request_id', found.request_id).eq('target_table', 'travel_group_secrets').eq('target_id', String(found.target_id))
    : null;
  const entering = ((secret?.data ?? []) as { after: unknown }[]).map((e) => (e.after as { pending_place_name?: unknown } | null)?.pending_place_name).find((name) => typeof name === 'string' && name);
  if (typeof entering === 'string') return { kind: 'move', group, place: entering };
  if (typeof after.pending_place_name === 'string' && after.pending_place_name) return { kind: 'move', group, place: after.pending_place_name };
  // An arrival: the place is kept with the group's place, made in the move's request.
  const arrived = found.request_id ? await db.from('events').select('after').eq('campaign_id', campaignId).eq('request_id', found.request_id).eq('target_table', 'group_places') : null;
  const placeId = ((arrived?.data ?? []) as { after: unknown }[]).map((e) => (e.after as { place_id?: unknown } | null)?.place_id).find((id) => typeof id === 'string');
  const named = placeId ? await db.from('places').select('name').eq('id', placeId as string).maybeSingle() : null;
  return { kind: 'move', group, place: (named?.data as { name?: string } | null)?.name ?? null };
}

/** Where an expedition started (DG1), as the GM reads it: the place's name and the mode it started in. */
export interface StartPlace {
  name: string;
  mode: string;
}

/** The longest place name Where? takes (the database refuses longer). */
export const PLACE_NAME_MAX = 200;

/** A character who went, as the end of an expedition shows them: name, HP, and what the full rest reads. */
export interface WentCharacter {
  ref: CharacterRef;
  name: string;
  level: number;
  classRef: string | null;
  raceRef: string | null;
  hpCurrent: number | null;
  hpMax: number | null;
  /** The stored bonus hit points (#716: the end card's "+4 temporary", read with `bonusHpNow`). */
  bonusHp: BonusHpColumns;
}

/**
 * The characters in play (Start downtime's full rest, every character once): the campaign's approved, active player
 * characters, oldest first (who an expedition takes along). Null if unreadable.
 */
export async function loadParty(db: Db, campaignId: string): Promise<WentCharacter[] | null> {
  const { data, error } = await db
    .from('actors')
    .select('id')
    .eq('campaign_id', campaignId)
    .eq('kind', 'pc')
    .eq('approval', 'approved')
    .eq('status', 'active')
    .order('created_at');
  if (error) return null;
  return loadWhoWent(db, (data ?? []).map((r) => String((r as { id: unknown }).id)));
}

/** The characters who went, in the snapshot's order (those no longer readable are left out). Null if unreadable. */
export async function loadWhoWent(db: Db, ids: readonly string[]): Promise<WentCharacter[] | null> {
  if (ids.length === 0) return [];
  const { data, error } = await db
    .from('actors')
    .select('id, campaign_id, owner_type, owner_user_id, approval, status, name, level, classes, race_ref, hp_current, hp_max, bonus_hp, bonus_hp_source, bonus_hp_until_rest, bonus_hp_ends_at')
    .in('id', [...ids]);
  if (error) return null;
  return whoWentOf(ids, (data ?? []) as Record<string, unknown>[]);
}

/** The characters who went, in the snapshot's order, from their rows (those not among them are left out). Pure. */
export function whoWentOf(ids: readonly string[], rows: readonly Record<string, unknown>[]): WentCharacter[] {
  return ids.flatMap((id) => {
    const r = rows.find((row) => row.id === id);
    return r ? [wentCharacterOf(r)] : [];
  });
}

/** One character as `loadWhoWent` gives it, from its row (or the campaign store's party part, perf P3d, #738). Pure. */
export function wentCharacterOf(r: Record<string, unknown>): WentCharacter {
  const first = Array.isArray(r.classes) ? (r.classes[0] as { classRef?: unknown } | undefined) : undefined;
  return {
    ref: toCharacterRef(r as Parameters<typeof toCharacterRef>[0]),
    name: String(r.name ?? ''),
    level: typeof r.level === 'number' ? r.level : 1,
    classRef: typeof first?.classRef === 'string' ? first.classRef : null,
    raceRef: typeof r.race_ref === 'string' ? r.race_ref : null,
    hpCurrent: typeof r.hp_current === 'number' ? r.hp_current : null,
    hpMax: typeof r.hp_max === 'number' ? r.hp_max : null,
    bonusHp: {
      bonus_hp: typeof r.bonus_hp === 'number' ? r.bonus_hp : null,
      bonus_hp_source: r.bonus_hp_source ?? null,
      bonus_hp_until_rest: r.bonus_hp_until_rest === true,
      bonus_hp_ends_at: typeof r.bonus_hp_ends_at === 'number' ? r.bonus_hp_ends_at : null,
    },
  };
}

// Commands ---------------------------------------------------------------------------------------------------------

type CampaignTarget = { campaignId: string };
const gmOnly = (user: CurrentUser, target: CampaignTarget) => isGm(user, target.campaignId);

// The row each command's change is on, for its toast's Undo (FX3-15, #937): a session or an expedition its own row, a
// move of the clock the campaign's clock, and Start time and downtime's start and end the campaign's own row (its
// settings, its mode). Each is the row the database's log trigger names (target_table, target_id).
const sessionRow = (session: { id: string }): ChangeTarget => ({ table: 'sessions', id: session.id });
const expeditionRow = (expedition: { id: string }): ChangeTarget => ({ table: 'expeditions', id: expedition.id });
const clockRow = (clock: { id: string }): ChangeTarget => ({ table: 'campaign_clocks', id: clock.id });

async function rpcRow<T>(call: PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>, read: (row: Record<string, unknown>) => T): Promise<CommandResult<T>> {
  const { data, error } = await call;
  if (error) return fromError(error);
  const row = Array.isArray(data) ? data[0] : data;
  return isRecord(row) ? ok(read(row)) : fromError({ code: '42501', message: '' });
}

/**
 * "Not now" on "Which season?" (ruled 2026-10-30): kept with the campaign, so no GM device asks again until the next
 * session starts. Logged Verbose. Gives back when it was said.
 */
export const seasonNotNow = defineCommand({
  name: 'calendar.seasonNotNow',
  describe: seasonNotNowSentence,
  log: 'verbose',
  target: (input: { campaignId: string }) => input,
  allowed: gmOnly,
  run: async (db, _user, input): Promise<CommandResult<string>> => {
    const { data, error } = await db.rpc('season_not_now', { campaign: input.campaignId });
    if (error) return fromError(error);
    return typeof data === 'string' ? ok(data) : fromError({ code: '42501', message: '' });
  },
});

/** Start session (one tap on the GM console; D20). Refused while one is running. */
export const startSession = defineCommand({
  name: 'session.start',
  describe: startSessionSentence,
  // Undo marks the session it made undone (M5 step 5; hard rule 4); the database lists it in public.undoable_makings.
  undo: ['making'],
  target: (input: { campaignId: string }) => input,
  allowed: gmOnly,
  wrote: (_input, session: Session) => sessionRow(session),
  run: (db, _user, input) => rpcRow(db.rpc('start_session', { campaign: input.campaignId }), toSession),
});

/** End session (⋯). Sessions mark play: neither moves game time. */
export const endSession = defineCommand({
  name: 'session.end',
  describe: endSessionSentence,
  target: (input: { campaignId: string; session: Session }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  wrote: (_input, session: Session) => sessionRow(session),
  run: (db, _user, input) => rpcRow(db.rpc('end_session', { session: input.session.id, seen_version: input.session.version }), toSession),
});

/**
 * Set the session number (FX2-14, item 12; fx2-2, fx2-25, B28): the GM's, on the running session, else the latest. A
 * whole number of 1 or more; one used before is allowed (both stay in the log, each with its date). The next session
 * started takes the latest's number plus 1. Logged; Undo is the log's reversing event.
 */
export const setSessionNumber = defineCommand({
  name: 'session.setNumber',
  describe: sessionNumberSentence,
  target: (input: { campaignId: string; number: number }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  wrote: (_input, session: Session) => sessionRow(session),
  run: (db, _user, input) => rpcRow(db.rpc('set_session_number', { campaign: input.campaignId, new_number: input.number }), toSession),
});

/** One session's number and when it started (the numbers' pop-up reads them to say a number is used; fx2-25). */
export interface SessionNumberRow {
  id: string;
  number: number;
  startedAt: string;
}

/** The campaign's sessions (not undone), newest first; null if they couldn't be loaded. */
export async function loadSessionNumbers(db: Db, campaignId: string): Promise<SessionNumberRow[] | null> {
  const { data, error } = await db.from('sessions').select('id, number, started_at').eq('campaign_id', campaignId).eq('undone', false).order('started_at', { ascending: false });
  if (error) return null;
  return ((data ?? []) as Record<string, unknown>[]).map((r) => ({ id: String(r.id), number: Number(r.number), startedAt: String(r.started_at) }));
}

/** Start expedition's answer: the expedition, and how many pieces came back shown at its Where? (0: none, or new). */
export type Started = Expedition & { backShown: number };

/** The toasts' tail when a known place brings its pieces back (g2b gp-5): " · 2 pieces shown again"; nothing for 0. */
export function shownAgainWords(count: number): string {
  if (count <= 0) return '';
  return `, ${count === 1 ? '1 piece' : `${count} pieces`} shown again`;
}

/** Who goes, where and how: what both starts take. */
type StartInput = { campaignId: string; mode: string; placeId?: string | null; packEntry?: PackPlaceEntry | null; regionalTables?: Record<string, unknown>; exploration?: WayOfExploring | null; who?: readonly string[] | null };

/** A place picked from a pack (pull request 2) is made (or found) in this same request, one line and one Undo; else the place picked. */
async function startPlaceOf(db: Db, input: StartInput): Promise<CommandResult<string | null>> {
  if (!input.packEntry) return ok(input.placeId ?? null);
  const made = await makePlaceInRequest(db, input.campaignId, input.packEntry, input.regionalTables);
  return made.ok ? ok(made.value.id) : made;
}

/** What follows a start at a place: the GM's way of exploring there in the start's own request, then what was shown there last time. */
async function settleAtStart(db: Db, user: CurrentUser, input: StartInput, started: Expedition): Promise<CommandResult<Started>> {
  const visits = await db
    .from('group_places')
    .select('id, group_number, place_id')
    .eq('campaign_id', input.campaignId)
    .eq('expedition_id', started.id)
    .eq('undone', false)
    .eq('moved_on', false)
    .order('group_number');
  // The expedition stands either way; a failed seeding says so rather than hiding the start.
  const notBack = (message: string) => failed<Started>(`The expedition started, but the pieces shown last time couldn't be brought back: ${message}`);
  if (visits.error) return notBack(visits.error.message);
  // The expedition stands and its place's pieces still come back if the choice couldn't be kept; it is said at the end.
  const startedAt = (visits.data ?? []).find((v) => v.place_id)?.place_id;
  const chosen = input.exploration && startedAt ? await chooseWayInRequest(db, String(startedAt), input.exploration) : null;
  let backShown = 0;
  for (const visit of visits.data ?? []) {
    if (!visit.place_id) continue;
    // Its own request (a new id and name), as after Where now?: the shows are one line of their own, undone on their own.
    const back = await backAtPlace.run(taggedDb(db, { type: backAtPlace.name, level: 'verbose' }), user, { campaignId: input.campaignId, row: { id: String(visit.id) } });
    if (!back.ok) return notBack(back.message);
    backShown = Math.max(backShown, back.value);
  }
  if (chosen && !chosen.ok) return failed(`The expedition started, but the way of exploring couldn't be kept: ${chosen.message}`);
  return ok({ ...started, backShown });
}

/**
 * Start expedition: one tap plus a mode (D21) and an optional Where? (DG1: a recent place or a typed name); the
 * database keeps the clock's time and who went, and the place for the GM only (DG9), and the campaign goes into
 * Adventure. A Where? visited before starts with what was shown at the end of its last visit (gp-5, "any
 * expedition"; the g2b follow-up ruled 2026-11-02): place.backAt for each group placed there, each its own request
 * (its own Verbose line and Undo), as Where now? does. A place never visited: nothing shown, no line. `exploration`: the
 * GM's way of exploring for that place (scn-9), kept in this same request, so one Undo takes both back; also for a place
 * made at Start. `who`: the characters who go (#2254; TWN14); without it everybody goes. Those in play who are not in it
 * stay, each at their place in their town; one who is in no town can't stay.
 */
export const startExpedition = defineCommand({
  name: 'expedition.start',
  describe: startExpeditionSentence,
  // Undo marks the expedition it made undone (M5 step 5; hard rule 4); the database lists it in public.undoable_makings.
  undo: ['making'],
  target: (input: StartInput & { place?: string | null }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  wrote: (_input, started: Started) => expeditionRow(started),
  run: async (db, user, input): Promise<CommandResult<Started>> => {
    const place = input.place?.trim() ?? '';
    const picked = await startPlaceOf(db, input);
    if (!picked.ok) return picked;
    const placeId = picked.value;
    const who = input.who ? { who: [...input.who] } : {};
    // With a place id (M8b slice 0: a place picked from a pack, which may share its name with another), that place.
    const started = await rpcRow(
      placeId
        ? db.rpc('start_expedition_at', { campaign: input.campaignId, mode_id: input.mode, place: placeId, ...who })
        : db.rpc('start_expedition', { campaign: input.campaignId, mode_id: input.mode, ...(place ? { place_name: place } : {}), ...who }),
      toExpedition,
    );
    if (!started.ok) return started;
    return place || placeId ? settleAtStart(db, user, input, started.value) : ok({ ...started.value, backShown: 0 });
  },
});

/**
 * Fast travel (#2255; TWN14): Start expedition on a known road. In one request those who go leave, the clock moves by the
 * GM's travel time (0 or more; every dawn on the road counts, for those who stay too), and the party stands at the place:
 * one line, one Undo. The place is one of the campaign's, or one from a pack; the rest is as in `startExpedition`.
 */
export const fastTravel = defineCommand({
  name: 'expedition.fastTravel',
  describe: fastTravelSentence,
  // Undo marks the expedition and the visits it made undone; the database lists it in public.undoable_makings.
  undo: ['making'],
  target: (input: StartInput & { travelSeconds: number }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  wrote: (_input, started: Started) => expeditionRow(started),
  run: async (db, user, input): Promise<CommandResult<Started>> => {
    const picked = await startPlaceOf(db, input);
    if (!picked.ok) return picked;
    if (!picked.value) return failed('Pick where the party goes.');
    const started = await rpcRow(
      db.rpc('fast_travel', { campaign: input.campaignId, mode_id: input.mode, place: picked.value, travel_seconds: input.travelSeconds, ...(input.who ? { who: [...input.who] } : {}) }),
      toExpedition,
    );
    return started.ok ? settleAtStart(db, user, input, started.value) : started;
  },
});

/**
 * End expedition (D22: no confirm; its summary shows with Undo). The campaign stays in Adventure, with no expedition
 * running (dt-2, M5b step 6a): the party may set out again at once; Start downtime is its own tap.
 */
export const endExpedition = defineCommand({
  name: 'expedition.end',
  describe: endExpeditionSentence,
  target: (input: { campaignId: string; expedition: Expedition }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  wrote: (_input, ended: Expedition) => expeditionRow(ended),
  run: (db, _user, input) => rpcRow(db.rpc('end_expedition', { expedition: input.expedition.id, seen_version: input.expedition.version }), toExpedition),
});

/**
 * End expedition at a place (#2251; TWN6): away from a town the GM says where the party is, and how long the way there
 * took. The place is one of the campaign's (`placeId`), one from a pack made or found in this same request
 * (`packEntry`), or a typed name (`place`), which makes a settlement when no place has it. In one request the clock moves
 * by the transit time, each group on the journey goes there, and the expedition ends: one line, one Undo.
 */
export const endExpeditionAt = defineCommand({
  name: 'expedition.endAt',
  describe: endExpeditionAtSentence,
  // Undo marks the visits, and a place that the request made, undone; the database lists it in public.undoable_makings.
  undo: ['making'],
  target: (input: { campaignId: string; expedition: Expedition; placeId?: string | null; packEntry?: PackPlaceEntry | null; regionalTables?: Record<string, unknown>; place?: string | null; transitSeconds: number }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  wrote: (_input, ended: Expedition) => expeditionRow(ended),
  run: async (db, _user, input): Promise<CommandResult<Expedition>> => {
    const made = input.packEntry ? await makePlaceInRequest(db, input.campaignId, input.packEntry, input.regionalTables) : null;
    if (made && !made.ok) return made;
    const placeId = made ? made.value.id : input.placeId;
    return rpcRow(
      db.rpc('end_expedition_at', {
        expedition: input.expedition.id,
        ...(placeId ? { place: placeId } : { place_name: input.place?.trim() ?? '' }),
        transit_seconds: input.transitSeconds,
        seen_version: input.expedition.version,
      }),
      toExpedition,
    );
  },
});

/** Full rest (D23), a one-tap line in the end summary: the named ability uses come back for each character who went. */
export const fullRest = defineCommand({
  name: 'expedition.fullRest',
  describe: fullRestSentence,
  target: (input: { campaignId: string; expedition: Expedition; refills: Record<string, string[]> }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  run: (db, _user, input) => rpcRow(db.rpc('full_rest', { expedition: input.expedition.id, refills: input.refills as unknown as Json }), toExpedition),
});

/**
 * Use safe paths (of-5, sq-2): Leave the dungeon's pack procedure, used on the expedition under way. One Simple line,
 * the GM's, with Undo; a second use changes nothing (the database gives the expedition back as it is).
 */
export const leaveBySafePaths = defineCommand({
  name: 'expedition.safePaths',
  describe: safePathsSentence,
  target: (input: { campaignId: string; expedition: Expedition }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  wrote: (_input, expedition: Expedition) => expeditionRow(expedition),
  run: (db, _user, input) => rpcRow(db.rpc('use_safe_paths', { expedition: input.expedition.id }), toExpedition),
});

/**
 * The exploration method by hand (EB7, elb-13 A; frames 69-18 E, 69-19 D): "Exploration method…" in the band's ⋯ picks
 * another method for the expedition under way, at once. One Simple line, the GM's, with Undo (the generic undo puts the
 * method and where its count starts back). The same method again changes nothing. No time passes; the step count starts
 * again at 1 (`stepsFrom`). A crossing changes it in Move on's own request instead (`moveOn`'s `method`).
 */
export const changeMethod = defineCommand({
  name: 'expedition.method',
  describe: methodSentence,
  target: (input: { campaignId: string; expedition: Pick<Expedition, 'id'>; mode: string }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  wrote: (_input, expedition: Expedition) => expeditionRow(expedition),
  run: (db, _user, input) => rpcRow(db.rpc('change_expedition_method', { expedition: input.expedition.id, mode_id: input.mode }), toExpedition),
});

/**
 * In a safe place? (m8b-0 delivery 5, ruled 2026-11-06): the GM's Yes or No on End expedition's summary, kept with the
 * expedition's end. One Verbose line (the Simple log folds a Yes into End's own line); the other button changes it;
 * the same answer again changes nothing. Undo of End forgets it (the database clears it with the end).
 */
export const answerSafePlace = defineCommand({
  name: 'expedition.safePlace',
  describe: safePlaceSentence,
  log: 'verbose',
  target: (input: { campaignId: string; expedition: Expedition; safe: boolean }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  run: (db, _user, input) => rpcRow(db.rpc('answer_safe_place', { expedition: input.expedition.id, safe: input.safe }), toExpedition),
});

/**
 * `rest` (M5b g6, B5): the open rest flows' answers to apply with the move (who is in them, the pack's condition).
 * `camps` (M5b step 4, D20): tonight's camps Next day applies, in the same request, so the move's one Undo takes
 * them back too (applied after the clock moved: a move refused as stale applies nothing).
 * `days` (fix F86/F87): the travel days a move into a new day starts, one per group, each with the day's budget as this
 * device worked it out; the database starts them with the clock, in the same transaction (yesterday's shortfall paid
 * first), so the day's record never lags the clock and the move's one Undo takes them back too.
 */
export interface TravelDayStart {
  group: number;
  day: number;
  total: number;
  pace: 'foot' | 'riding' | 'cart';
  gmPerDay: number | null;
}
// `days` may still be reading when the command is made (DC4, #887): the GM's Next day shows its new time at the tap,
// and the request waits for the travel days at its send, so the move and its days stay one request and one Undo.
// `resetTown` (CS2, ap5-2; #1070): the step plan says the move reaches the morning with a town switch on (sw-3); both
// switches turn off in the same request, after the clock has moved, so the move's one Undo puts them back too.
/** What a step into a new day takes with it, whichever command makes it. */
// `gave`: what each one in `camps` got from the night, as public.apply_camps reads it (`nightResultsSent`), worked out from
// reads that may still run when the command is made, as `days` are; a read that failed refuses the step.
export type StepExtras = { camps?: string[]; gave?: Json | Promise<CommandResult<Json>>; days?: TravelDayStart[] | Promise<TravelDayStart[]>; resetTown?: boolean };
type Advance = StepExtras & { campaignId: string; clock: Clock; seconds: number; rest?: Json | null };
/** `plans` (M10 of the Scene build, #1790): what the turn does with each group's plan on a dungeon map, in the clock's own call: all of it or none.
 *  Still being read when the command is made, as `days` are (#1792): a read that failed refuses the turn. */
type Turn = Advance & { plans?: readonly TurnPart[] | Promise<CommandResult<readonly TurnPart[]>> };
const advance = async (db: Db, input: Turn, meta?: RunMeta) => {
  // Read before the send on Next day (Command.ready below): here at once.
  const days = await input.days;
  const gave = await readGave(input.gave);
  if (!gave.ok) return gave;
  const read = await input.plans;
  if (read && 'ok' in read && !read.ok) return read;
  const plans = read && 'ok' in read ? read.value : read;
  const step = { campaign: input.campaignId, by_seconds: input.seconds, seen_version: input.clock.version, ...(input.rest ? { rest: input.rest } : {}), ...(days?.length ? { days: days as unknown as Json } : {}) };
  const moved = await rpcRow(plans?.length ? db.rpc('take_turn', { ...step, plans: turnPartsSent(plans) }) : db.rpc('advance_clock', step), toClock);
  return afterMove(db, { ...input, gave: gave.value }, moved, meta);
};
const readGave = async (gave: StepExtras['gave']): Promise<CommandResult<Json | undefined>> => (gave instanceof Promise ? gave : ok(gave));
/** The parts of a step that follow the clock's own call, in its request: tonight's camps, then the town switches' reset. */
export const afterMove = async (db: Db, input: Omit<StepExtras, 'gave'> & { campaignId: string; gave?: Json }, moved: CommandResult<Clock>, meta?: RunMeta): Promise<CommandResult<Clock>> => {
  if (!moved.ok || (!input.camps?.length && !input.resetTown)) return moved;
  // The clock has moved (review B1): from here the tap's limit cancels nothing, and a failure of the camps or the
  // reset is "may have changed" (the clock is read again), not a refusal.
  meta?.landed?.();
  if (input.camps?.length) {
    const { error } = await db.rpc('apply_camps', { campaign: input.campaignId, camps: input.camps, ...(Array.isArray(input.gave) && input.gave.length ? { results: input.gave } : {}) });
    if (error) return fromError(error);
  }
  const reset = input.resetTown ? await resetInStep(db, input.campaignId, meta) : null;
  return reset ? fromError(reset) : moved;
};

/** Next day's travel days and its camps' morning are read while the new time shows: the send waits for them, outside its limit (review B1). */
export const readyDays = (input: StepExtras) => (input.days instanceof Promise || input.gave instanceof Promise ? Promise.all([input.days, input.gave]) : null);

/** The key the campaign's clock is known by while a tap on it waits or goes back (DC4, #887). */
export const clockKey = (campaignId: string): string => `clock:${campaignId}`;

/** The change the mode's main advance declares (DC4, #887): the new time, the device's own sum of the step. */
export interface AdvanceChange {
  to: number;
}

/**
 * The mode's main advance (Next turn, or the mode's step), and its long press +N: the clock moves on. Shown at once
 * (dc-3, DC4 #887): its change is the new time, the clock this device has plus the step it sends.
 */
export const advanceTime = defineCommand({
  name: 'time.advance',
  describe: advanceSentence,
  // Undo marks the applied rest's condition undone (M5b g6, B5) and puts back a light it burnt out (M5 step 7, ruled M5-9); the database lists it in public.undoable_makings and public.undoable_deletions.
  undo: ['making', 'deletion'],
  log: 'verbose',
  target: (input: Turn) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  change: (input) => {
    if (!Number.isInteger(input.seconds) || input.seconds < 1) return null;
    const payload: AdvanceChange = { to: input.clock.seconds + input.seconds };
    return { campaignId: input.campaignId, kind: 'time.advance', values: [clockKey(input.campaignId)], payload };
  },
  ready: (input: Turn) => (input.plans instanceof Promise ? Promise.all([input.days, input.gave, input.plans]) : readyDays(input)),
  wrote: (_input, clock: Clock) => clockRow(clock),
  run: (db, _user, input, meta) => advance(db, input, meta),
});

/**
 * Next part of day (M5b step 6a, ST1): a town mode's main advance (its step is a part of the day), during an
 * expedition (the procedure runs, as for any step) or in town between expeditions (a plain move). Simple in the log.
 */
export const nextPartOfDay = defineCommand({
  name: 'time.partOfDay',
  describe: partOfDaySentence,
  // As advanceTime's (#1682, audit row 86): Undo puts back a light it burnt out and takes back a status it made.
  undo: ['making', 'deletion'],
  target: (input: Advance) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  ready: (input: Advance) => readyDays(input),
  wrote: (_input, clock: Clock) => clockRow(clock),
  run: (db, _user, input, meta) => advance(db, input, meta),
});

/**
 * Start downtime (M5b step 6a; ST10 as split by dt-2): a full rest for every character in play (the uses named in
 * `refills` come back: those that return on a rest or a day), then the campaign goes into Downtime; the town
 * switches turn off with it (sw-3). Refused while an expedition is under way. One request: one Undo puts it all back.
 */
export const startDowntime = defineCommand({
  name: 'downtime.start',
  describe: startDowntimeSentence,
  target: (input: { campaignId: string; refills: Record<string, string[]> }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  wrote: (input) => campaignRow(input),
  run: async (db, _user, input): Promise<CommandResult<'downtime'>> => {
    const { error } = await db.rpc('start_downtime', { campaign: input.campaignId, refills: input.refills as unknown as Json });
    return error ? fromError(error) : ok('downtime');
  },
});

/** End downtime (ST11): back to Adventure, no expedition running (M7 adds its summary and clock ticks). */
export const endDowntime = defineCommand({
  name: 'downtime.end',
  describe: endDowntimeSentence,
  target: (input: { campaignId: string }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  wrote: (input) => campaignRow(input),
  run: async (db, _user, input): Promise<CommandResult<'adventure'>> => {
    const { error } = await db.rpc('end_downtime', { campaign: input.campaignId });
    return error ? fromError(error) : ok('adventure');
  },
});

/** Advance time (an amount and a unit): a normal advance. */
export const advanceTimeBy = defineCommand({
  name: 'time.advanceBy',
  describe: advanceSentence,
  // Undo marks the applied rest's condition undone (M5b g6, B5) and puts back a light it burnt out (M5 step 7, ruled M5-9); the database lists it in public.undoable_makings and public.undoable_deletions.
  undo: ['making', 'deletion'],
  target: (input: Advance) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  ready: (input: Advance) => readyDays(input),
  wrote: (_input, clock: Clock) => clockRow(clock),
  run: (db, _user, input, meta) => advance(db, input, meta),
});

/** Downtime's +1 day, +1 week or a later day (D32: only the GM moves game time; real time isn't counted). */
export const passDowntime = defineCommand({
  name: 'time.downtime',
  describe: passDowntimeSentence,
  // Undo puts back a light the clock's move burnt out (M5 step 7, ruled M5-9); the database lists it in public.undoable_deletions.
  undo: ['deletion'],
  target: (input: Advance) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  wrote: (_input, clock: Clock) => clockRow(clock),
  run: (db, _user, input, meta) => advance(db, input, meta),
});

/** Set time…: the clock jumps, and nothing in the procedure runs. No screen sends it since #1682; the log still words and undoes the ones made before. */
export const setTime = defineCommand({
  name: 'time.set',
  describe: setTimeSentence,
  // Undo puts back a light the clock's move burnt out (M5 step 7, ruled M5-9); the database lists it in public.undoable_deletions.
  undo: ['deletion'],
  target: (input: { campaignId: string; clock: Clock; to: number }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  wrote: (_input, clock: Clock) => clockRow(clock),
  run: (db, _user, input) => rpcRow(db.rpc('set_clock', { campaign: input.campaignId, to_seconds: input.to, seen_version: input.clock.version }), toClock),
});

// The first day's start time (M5 gate B13; g1's scope check ruled 2026-11-01, option A) -----------------------------

/** The first day's start time, "Start time" in Rules for this campaign (04 `startTime`). */
export interface StartTime {
  hour: number;
  minute: number;
}

/** The start time until the GM sets one: 06:00, never 00:00 (B13). */
export const DEFAULT_START_TIME: StartTime = { hour: 6, minute: 0 };

/** The saved start time, or null when there's none (or it doesn't read). */
export function startTimeOf(value: unknown): StartTime | null {
  if (!isRecord(value)) return null;
  const { hour, minute } = value;
  return Number.isInteger(hour) && Number.isInteger(minute) && (hour as number) >= 0 && (minute as number) >= 0 ? { hour: hour as number, minute: minute as number } : null;
}

/** "06:00". */
export const startTimeWords = (start: StartTime): string => `${two(start.hour)}:${two(start.minute)}`;

/** Where the start time puts the clock on Day 1, in seconds; null when it doesn't fit this campaign's hour or day. */
export function startSeconds(start: StartTime, units: TimeUnits): number | null {
  const at = start.hour * units.hour! + start.minute * 60;
  return start.minute * 60 < units.hour! && at < units.day! ? at : null;
}

/**
 * The clock has moved (ruled 2026-11-01, B13 option A): past Day 1, or an expedition has been started (and not
 * undone), or a move of the clock (an advance, Advance time, Downtime) stands in the log, not undone.
 * Setting the start time isn't a move. Until it has moved, the start time puts the clock at that time; after, the
 * start time only shows, and the time changes with Advance time. Null if it couldn't be read.
 */
export async function clockHasMoved(db: Db, campaignId: string, seconds: number, units: TimeUnits): Promise<boolean | null> {
  if (seconds >= units.day!) return true;
  const [expeditions, moves] = await Promise.all([
    db.from('expeditions').select('id').eq('campaign_id', campaignId).eq('undone', false).limit(1),
    db.from('events').select('id').eq('campaign_id', campaignId).in('type', [...CLOCK_MOVES]).limit(200),
  ]);
  if (expeditions.error || moves.error) return null;
  if ((expeditions.data ?? []).length > 0) return true;
  const ids = (moves.data ?? []).map((e) => (e as { id: string }).id);
  if (ids.length === 0) return false;
  const reverted = await db.from('events').select('reverts_event_id').in('reverts_event_id', ids);
  if (reverted.error) return null;
  const gone = new Set((reverted.data ?? []).map((e) => (e as { reverts_event_id: string }).reverts_event_id));
  return ids.some((id) => !gone.has(id));
}

/** The campaign's clock and whether it has moved (for the start time in Rules for this campaign); null if unread. */
export async function loadStartClock(db: Db, campaignId: string, units: TimeUnits): Promise<{ clock: Clock; moved: boolean } | null> {
  const found = await db.from('campaign_clocks').select('*').eq('campaign_id', campaignId).maybeSingle();
  if (found.error || !found.data) return null;
  const clock = toClock(found.data as Record<string, unknown>);
  const moved = await clockHasMoved(db, campaignId, clock.seconds, units);
  return moved === null ? null : { clock, moved };
}

export const CLOCK_HAS_MOVED = "The clock has moved since the adventure began, so the start time only shows now. Change it with Advance time.";

/**
 * Start time (B13, ruled 2026-11-01): saves the first day's start time into the campaign's settings and, while the
 * clock hasn't moved, puts the clock at that time on Day 1. One logged change (Simple): the setting and the clock
 * together, and one Undo puts both back. Once the clock has moved it's refused (the start time only shows).
 */
export const setStartTime = defineCommand({
  name: 'time.start',
  describe: startTimeSentence,
  // Undo puts back a light the clock's move burnt out (M5 step 7, ruled M5-9); the database lists it in public.undoable_deletions.
  undo: ['deletion'],
  target: (input: { campaignId: string; start: StartTime; clock: Clock; units: TimeUnits }) => ({
    campaignId: input.campaignId,
  }),
  allowed: gmOnly,
  // The settings always change; the clock only while it stands at another time on Day 1.
  wrote: (input) => campaignRow(input),
  run: async (db, _user, input): Promise<CommandResult<Clock>> => {
    const to = startSeconds(input.start, input.units);
    if (to === null) return { ok: false, reason: 'failed', message: `The start time is a time of day, from 00:00 to ${two(Math.floor(input.units.day! / input.units.hour!) - 1)}:${two(Math.floor(input.units.hour! / 60) - 1)}.` };
    const moved = await clockHasMoved(db, input.campaignId, input.clock.seconds, input.units);
    if (moved === null) return { ok: false, reason: 'failed', message: "Couldn't check the clock. Try again." };
    if (moved) return { ok: false, reason: 'failed', message: CLOCK_HAS_MOVED };
    const current = await db.from('campaigns').select('settings').eq('id', input.campaignId).maybeSingle();
    if (current.error) return fromError(current.error);
    const was = (current.data as { settings?: unknown } | null)?.settings;
    const settings = { ...(isRecord(was) ? was : {}), startTime: { hour: input.start.hour, minute: input.start.minute } };
    const saved = await db.from('campaigns').update({ settings: settings as Json }).eq('id', input.campaignId).select('id');
    if (saved.error) return fromError(saved.error);
    if (input.clock.seconds === to) return ok(input.clock);
    return rpcRow(db.rpc('set_clock', { campaign: input.campaignId, to_seconds: to, seen_version: input.clock.version }), toClock);
  },
});

export const EXPEDITION_COMMANDS = [seasonNotNow, startSession, endSession, setSessionNumber, startExpedition, fastTravel, endExpedition, endExpeditionAt, fullRest, leaveBySafePaths, changeMethod, answerSafePlace, advanceTime, advanceTimeBy, nextPartOfDay, passDowntime, setTime, setStartTime, startDowntime, endDowntime] as const;

// Reading the time ---------------------------------------------------------------------------------------------------

/** The campaign's time units: its time lengths (Rules for this campaign), with the setting's turnsPerHour and extras. */
export function campaignUnits(settings: Record<string, unknown> | null, rulesSets: readonly Record<string, unknown>[]): TimeUnits {
  const time = isRecord(settings?.time) ? settings.time : {};
  const whole = (value: unknown, fallback: number) => (typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : fallback);
  return timeUnits(
    {
      roundSeconds: whole(time.roundSeconds, DEFAULT_TIME.roundSeconds),
      turnMinutes: whole(time.turnMinutes, DEFAULT_TIME.turnMinutes),
      dayHours: whole(time.dayHours, DEFAULT_TIME.dayHours),
      turnsPerHour: turnsPerHourOf(rulesSets),
    },
    timeExtraOf(rulesSets),
  );
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** A length of time in words ("10 minutes", "1 day 2 hours"): the one in core, for the log and the strip alike. */
export { timeWords } from '../../core/timeWords.ts';

const two = (n: number) => String(n).padStart(2, '0');

/**
 * Without a pack calendar, the clock's day as a day and month (M5 gate B13, ruled 2026-11-01): 30-day months, twelve
 * to a year, numbered, not named: "Day 14 · Month 3"; from the second year, "· Year 2" too.
 */
export function plainDate(day: number): string {
  const index = Math.max(0, day - 1);
  const year = Math.floor(index / 360) + 1;
  return `Day ${(index % 30) + 1}, Month ${(Math.floor(index / 30) % 12) + 1}${year > 1 ? `, Year ${year}` : ''}`;
}

/**
 * "Day 3 · Month 1 · 08:10": the clock's date and time of day; with the calendar's date for that day ("14 Reedmonth
 * (spring)", once the calendar start is set), that date; without one, a numbered day and month (B13).
 */
export function clockWords(seconds: number, units: TimeUnits, date?: string | null): string {
  const reading = readClock(seconds, units);
  return `${date ?? plainDate(reading.day)}, ${two(reading.hour)}:${two(reading.minute)}`;
}

/** The mode's main advance: "Next turn", "Next hour", "Next day" (or "Next 4 hours" for a longer step). */
export function advanceLabel(mode: Mode, units: TimeUnits): string {
  if (isPartOfDay(mode.step.unit)) return mode.step.value === 1 ? 'Next part of day' : `Next ${mode.step.value} parts of the day`;
  const unit = unitName(mode.step.unit, units);
  return mode.step.value === 1 ? `Next ${unit}` : `Next ${plural(mode.step.value, unit)}`;
}

/** The step's unit, for counts ("turn", "day"). */
export function stepUnit(mode: Mode, units: TimeUnits): string {
  return unitName(mode.step.unit, units);
}

/**
 * In Adventure with no expedition running (after End expedition, or End downtime; dt-2): the current mode's name, and
 * the part of the day when its step is one ("Settlement · night").
 */
export function betweenLine(mode: Mode, now: number, units: TimeUnits): string {
  return isPartOfDay(mode.step.unit) ? `${mode.name}, ${partOfDay(now, units)}` : mode.name;
}

/**
 * Where an expedition's step count starts (EB7): the last change of method, else its start. Every reader that prints a
 * step number ("turn 3") counts from here; what keys stored rows or a schedule (a travel day, a camp, a check's or the
 * weather's cadence, the rest count, elb-12 A) stays on `startedAt`. Pure.
 */
export function stepsFromOf(expedition: Pick<Expedition, 'startedAt' | 'stepsFrom'>): number {
  return expedition.stepsFrom ?? expedition.startedAt;
}

/**
 * What a shared section's "turn 9" (and a send's) is counted with: the expedition's step on the clock, from the last
 * change of method (`stepsFromOf`, EB7), as the band counts it; a share from before the change has no step to name.
 * Pure.
 */
export function turnClockOf(expedition: Pick<Expedition, 'startedAt' | 'stepsFrom'>, step: Amount, units: TimeUnits): TurnClock {
  return { startedAt: stepsFromOf(expedition), step, units };
}

/** "Delve · turn 3": the mode's name and the expedition's step count, from 1 (from the last change of method, EB7). */
export function expeditionLine(mode: Mode, expedition: Pick<Expedition, 'startedAt' | 'stepsFrom'>, now: number, units: TimeUnits): string {
  // A town mode's step is a part of the day (ST1): the strip shows the part, "Settlement · afternoon".
  if (isPartOfDay(mode.step.unit)) return `${mode.name}, ${partOfDay(now, units)}`;
  const shown = clockShown(now, units, { expedition: { startedAt: stepsFromOf(expedition), step: mode.step } });
  return shown.step ? `${mode.name}, ${shown.step.unit} ${shown.step.number}` : mode.name;
}

/**
 * The step part of an expedition line ("Dungeon, deep, turn 2" → "turn 2"), cut by the mode's name so a name with a
 * comma in it stays whole; the whole line when it has no step. Pure.
 */
export function stepOfLine(line: string, modeName: string): string {
  return line.startsWith(`${modeName}, `) ? line.slice(modeName.length + 2) : line;
}

// The full rest ------------------------------------------------------------------------------------------------------

/** A character who went, as the full rest needs it: their class and race from the setting, and their level. */
export interface Rester {
  id: string;
  level: number;
  klass: Record<string, unknown> | null;
  race: Record<string, unknown> | null;
  /** The powers of the items they carry (`itemPowersOf`; RC-10, #988), whose uses come back as a class ability's. */
  items?: readonly LimitedAbility[];
}

/** For each character, the abilities whose uses come back on a rest or a day (D23); characters with none are left out. */
export function restRefills(characters: readonly Rester[]): Record<string, string[]> {
  const refills: Record<string, string[]> = {};
  for (const c of characters) {
    const names = [...limitedAbilities(c.klass, c.race, c.level), ...(c.items ?? [])]
      .filter((a) => /^(rest|day)$/i.test(a.refill.trim()))
      .map((a) => a.name);
    if (names.length > 0) refills[c.id] = [...new Set(names)];
  }
  return refills;
}

/** The setting's healing rule as text (rulesSets[].healing, shown at a full rest), top pack first; null when none says. */
export function healingText(rulesSets: readonly Record<string, unknown>[]): string | null {
  for (const rules of [...rulesSets].reverse()) {
    const healing = rules.healing;
    const said = plainTrimmed(healing);
    if (said) return said;
    if (isRecord(healing)) {
      const lines = Object.values(healing).filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
      if (lines.length > 0) return plainLinks(lines.join(' '));
    }
  }
  return null;
}

// How chances and the procedure's notes read (the reminder card, card.ts and ReminderCard.tsx, uses them) ---------

/** Faces as words: "1–2", "1", "1, 3". */
export function facesWords(on: readonly number[]): string {
  const sorted = [...new Set(on)].sort((a, b) => a - b);
  const runs: string[] = [];
  for (let i = 0; i < sorted.length; ) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j]! + 1) j += 1;
    runs.push(j > i ? `${sorted[i]}–${sorted[j]}` : String(sorted[i]));
    i = j + 1;
  }
  return runs.join(', ');
}

/** A chance as the prompt says it, the chance first ("Roll 1d6 · on 1–2"); the GM judges one with no chance. */
export function chanceWords(chance: Chance | null): string {
  if (!chance || chance.on.length === 0) return "the GM's call";
  return chance.die ? `Roll 1${chance.die}, on ${facesWords(chance.on)}` : `on ${facesWords(chance.on)}`;
}

/** The procedure's note steps, as one quiet line ("Listen at the dark · Choose a course"); empty when there are none. */
export function noteLine(advance: Pick<ProcedureSummary, 'quiet'>): string {
  return advance.quiet.filter((q) => q.kind === 'note').map((q) => q.name).join(', ');
}
