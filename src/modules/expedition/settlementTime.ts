// A character's time in a settlement, data and logic (STL9, #1146; docs/specs/town-settlement.md SM4; rulings ts-8,
// ts-11, ts-12, ts-26, ts-40, ts-57, sb-1; supabase/migrations/20261212230000_stl9_1146_character_time.sql). No screen
// here: the time tile, "Your time", the left-behind tile and the GM's "who has not acted" pop-up (STL10 #1148, STL11
// #1149, STL7 #1147) call these.
//   * blockAt: the block of time (a word for the pack and the code only, ts-26) a time on the clock is in, with its
//     named part ("dusk"), as the pack lays the day out (betweenAdventures.ts).
//   * liveTimeRecords / loadCharacterTime: what each character did with its blocks, as the reader may read it (the GM
//     every character's; a player only their own, ts-57).
//   * actingBlock: the block an action takes. With Asynchronous off, the clock's block; with Asynchronous on, or for a
//     character left behind while the party is away, the character's next free block up to the clock's (ts-40, ts-8).
//   * notActed: the characters with nothing in a block (ts-56: the GM is told before the clock closes it).
//   * timeWords: the story words of a record ("Wenna spends dusk at the Reed Market", ts-26).
//   * settlement.act (spendTime): a visit, a custom action, a pass or a rest. A player's visit past the block's visits
//     goes to the GM as a request marked "Second visit at <part>" (ts-12); the app refuses nothing.
//   * settlement.answerVisit (answerSecondVisit): the GM's Yes records that visit; No records nothing.
// Each is logged (Simple) with Undo; nothing is erased (hard rule 4).
import { defineCommand, fromError, isGm, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { isOwner, type CharacterRef } from '../characters/commands.ts';
import { toRequest, type Request } from '../requests/requests.ts';
import { partAt, type DayTime } from './betweenAdventures.ts';
import type { TimeUnits } from './clock.ts';

/** What a character does with a block: a visit to a place, its own action, a pass, or a rest. */
export type TimeKind = 'visit' | 'custom' | 'pass' | 'rest';
const KINDS: readonly TimeKind[] = ['visit', 'custom', 'pass', 'rest'];

/** A block of time on the clock: where it starts, how long it is, and the named part it is in. */
export interface TimeBlockAt {
  /** Clock seconds at the block's start. */
  start: number;
  /** Its length in seconds. */
  seconds: number;
  partId: string;
  /** The part's name, as a line says it ("dusk"). */
  partName: string;
  /** The day, counted as the pack's day is (betweenAdventures.ts `partAt`). */
  day: number;
}

/** The block a time on the clock is in. */
export function blockAt(seconds: number, time: DayTime, units: TimeUnits): TimeBlockAt {
  const at = partAt(seconds, time, units);
  const length = Math.max(1, Math.floor(at.part.length / at.part.blocks));
  const start = at.day * units.day! + at.part.start + at.block * length;
  return { start, seconds: length, partId: at.part.id, partName: at.part.name, day: at.day };
}

/** One record of a character's time. */
export interface TimeRecord {
  id: string;
  actorId: string;
  /** The stay it belongs to: the character's settlement row then. */
  stayId: string;
  /** The settlement. */
  placeId: string;
  kind: TimeKind;
  blockStart: number;
  blockSeconds: number;
  partId: string;
  partName: string;
  /** A visit's place (a town entry's key) and the name it was seen by; a rest's where given. */
  spot: string | null;
  spotName: string | null;
  /** A custom action's words. */
  words: string | null;
  /** The second-visit request the GM said Yes to, when it came from one. */
  requestId: string | null;
  /** Who recorded it: the player, or the GM. */
  setBy: string | null;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim() : null);

/** The records not undone, in the order given; a row the app can't read is left out. */
export function liveTimeRecords(rows: readonly unknown[]): TimeRecord[] {
  return rows.flatMap((row): TimeRecord[] => {
    if (!isRecord(row) || row.undone === true) return [];
    const id = text(row.id);
    const actorId = text(row.actor_id);
    const stayId = text(row.stay_id);
    const placeId = text(row.place_id);
    const partId = text(row.part_id);
    const partName = text(row.part_name);
    const kind = KINDS.find((k) => k === row.kind);
    const blockStart = Number(row.block_start);
    const blockSeconds = Number(row.block_seconds);
    if (!id || !actorId || !stayId || !placeId || !partId || !partName || !kind || !Number.isFinite(blockStart) || !(blockSeconds > 0)) return [];
    return [{ id, actorId, stayId, placeId, kind, blockStart, blockSeconds, partId, partName, spot: text(row.spot), spotName: text(row.spot_name), words: text(row.words), requestId: text(row.request_id), setBy: text(row.created_by) }];
  });
}

/** What the reader may read of the campaign's time records (the GM every one; a player their own); null on a failed read. */
export async function loadCharacterTime(db: Db, campaignId: string): Promise<TimeRecord[] | null> {
  const { data, error } = await db.from('character_time').select('*').eq('campaign_id', campaignId).eq('undone', false).order('block_start').order('created_at');
  return error ? null : liveTimeRecords(data ?? []);
}

/** What an action needs to find its block. */
export interface ActingAt {
  /** The character's records (others' are ignored). */
  records: readonly TimeRecord[];
  actorId: string;
  clockSeconds: number;
  /** When the character arrived in the settlement (public.campaign_whereabouts). */
  arrivedSeconds: number;
  /** Asynchronous on, or the character left behind while an expedition is under way. */
  anyBlock: boolean;
  time: DayTime;
  units: TimeUnits;
}

/** The most blocks the search for a free one walks (a year of 4-hour blocks), so a bad pack can't loop for ever. */
const MOST_BLOCKS = 2200;

/**
 * The block an action takes (ts-40): with `anyBlock` off, the clock's own block; on, the character's first block with
 * nothing in it, from the one it arrived in up to the clock's; with none free, the clock's block (a visit there then
 * goes to the GM as a second visit, ts-12).
 */
export function actingBlock(at: ActingAt): TimeBlockAt {
  const now = blockAt(at.clockSeconds, at.time, at.units);
  if (!at.anyBlock) return now;
  const used = new Set(at.records.filter((r) => r.actorId === at.actorId).map((r) => r.blockStart));
  let block = blockAt(Math.min(at.arrivedSeconds, at.clockSeconds), at.time, at.units);
  for (let walked = 0; walked < MOST_BLOCKS && block.start < now.start; walked++) {
    if (!used.has(block.start)) return block;
    block = blockAt(block.start + block.seconds, at.time, at.units);
  }
  return now;
}

/** The characters (of those given) with nothing in the block that starts at `blockStart` (ts-56). */
export function notActed(records: readonly TimeRecord[], actorIds: readonly string[], blockStart: number): string[] {
  const acted = new Set(records.filter((r) => r.blockStart === blockStart).map((r) => r.actorId));
  return actorIds.filter((id) => !acted.has(id));
}

/** The story words of a record (ts-26): "Wenna spends dusk at the Reed Market". Never the word "block". */
export function timeWords(record: Pick<TimeRecord, 'kind' | 'partName' | 'spotName' | 'words'>, name: string): string {
  switch (record.kind) {
    case 'visit':
      return `${name} spends ${record.partName} at ${record.spotName ?? 'a place in town'}`;
    case 'custom':
      return `${name} spends ${record.partName}: “${record.words ?? ''}”`;
    case 'pass':
      return `${name} lets ${record.partName} pass`;
    case 'rest':
      return record.spotName ? `${name} rests through ${record.partName} at ${record.spotName}` : `${name} rests through ${record.partName}`;
  }
}

/** The character's player, or the campaign's GM (for any character). */
const playsOrGm = (user: CurrentUser, character: CharacterRef) => isGm(user, character.campaignId) || isOwner(user, character);

/** A character's action for a block (settlement.act). */
export interface SpendTimeInput {
  character: CharacterRef;
  kind: TimeKind;
  /** The block it takes (actingBlock). */
  block: Pick<TimeBlockAt, 'start' | 'seconds' | 'partId' | 'partName'>;
  /** The visits a block allows (the pack's `block.visits`); 1 when absent. */
  visits?: number;
  /** A visit's place (or a rest's): the town entry's key and the name the player saw. */
  spot?: { key: string; name: string } | null;
  /** A custom action's words. */
  words?: string | null;
}

/** What settlement.act did: the record made, or the request a second visit became. */
export type SpendTimeResult = { kind: 'recorded'; record: TimeRecord } | { kind: 'asked'; request: Request };

/** Reads the function's answer ({"action": …} or {"request": …}). */
export function readSpent(data: unknown): SpendTimeResult | null {
  if (!isRecord(data)) return null;
  if (isRecord(data.request)) return { kind: 'asked', request: toRequest(data.request) };
  const [record] = isRecord(data.action) ? liveTimeRecords([data.action]) : [];
  return record ? { kind: 'recorded', record } : null;
}

/**
 * settlement.act: what the character does with a block (ts-11, ts-12, ts-40). The database checks the block is never
 * after the clock's, and is the clock's own while Asynchronous is off for a character not left behind. A visit moves the
 * character there (public.campaign_whereabouts). A player's visit past the block's visits becomes a request to the GM.
 */
export const spendTime = defineCommand({
  name: 'settlement.act',
  log: 'simple',
  target: (input: SpendTimeInput) => input.character,
  allowed: playsOrGm,
  wrote: (_input, spent: SpendTimeResult) => (spent.kind === 'recorded' ? { table: 'character_time', id: spent.record.id } : { table: 'requests', id: spent.request.id }),
  run: async (db, _user, input): Promise<CommandResult<SpendTimeResult>> => {
    const words = input.words?.trim();
    const { data, error } = await db.rpc('spend_time', {
      actor: input.character.id,
      kind: input.kind,
      block_start: Math.floor(input.block.start),
      block_seconds: Math.floor(input.block.seconds),
      part_id: input.block.partId,
      part_name: input.block.partName,
      visits: Math.max(1, Math.floor(input.visits ?? 1)),
      ...(input.spot ? { spot: input.spot.key, spot_name: input.spot.name } : {}),
      ...(words ? { words } : {}),
    });
    if (error) return fromError(error);
    const spent = readSpent(data);
    return spent ? ok(spent) : fromError({ code: '42501', message: '' });
  },
});

/** A request that is a second visit (settlement.act made it): its place and part, from the request's prompt. */
export function secondVisitOf(request: Pick<Request, 'kind' | 'prompt'>): { spotName: string; partName: string } | null {
  const visit = request.kind === 'askGm' && isRecord(request.prompt.settlementVisit) ? request.prompt.settlementVisit : null;
  const spotName = visit ? text(visit.spotName) : null;
  const partName = visit ? text(visit.partName) : null;
  return spotName && partName ? { spotName, partName } : null;
}

/** settlement.answerVisit: the GM's Yes records the second visit asked for, in its block; No records nothing. */
export const answerSecondVisit = defineCommand({
  name: 'settlement.answerVisit',
  log: 'simple',
  wrote: (input) => ({ table: 'requests', id: input.request.id }),
  target: (input: { request: Request; yes: boolean }) => ({ campaignId: input.request.campaignId }),
  allowed: (user: CurrentUser, target: { campaignId: string }) => isGm(user, target.campaignId),
  run: async (db, _user, input): Promise<CommandResult<Request>> => {
    const { data, error } = await db.rpc('answer_settlement_visit', { request: input.request.id, yes: input.yes, seen_version: input.request.version });
    if (error) return fromError(error);
    const row = Array.isArray(data) ? data[0] : data;
    return isRecord(row) ? ok(toRequest(row)) : fromError({ code: '42501', message: '' });
  },
});

export const SETTLEMENT_TIME_COMMANDS = [spendTime, answerSecondVisit] as const;
