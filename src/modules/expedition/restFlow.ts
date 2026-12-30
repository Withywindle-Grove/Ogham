// Rest on an expedition (docs/specs/scene-build.md, SB11; docs/05 "Rest"; docs/06 "Rest flow";
// supabase/migrations/20261102330000_m5b_g6_rest_flow.sql). One flow per group: the rest falls due when the group's
// countdown runs out, or the GM calls one from ⋯. The group has one answer, Rest or Push on: the caller's player or the
// GM gives it for everyone. The GM's Next turn applies it in the same request as the clock's move (Push on and unanswered
// get the pack's condition, stacked), restarts the countdown and writes one log line. A character who pushed on keeps
// "Rest due, you pushed on" until they rest. The database keeps a row for each character, so the one answer is read from
// the rows (`answerOfGroup`). The pure part and the three commands live here.
import { defineCommand, fromError, isGm, ok, type ChangeTarget, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { Json } from '../../core/database.types.ts';
import type { PartyGroup } from '../../core/partyGroups.ts';
import { mayChangeStatus, restNow, restStoreChange, toCharacterRest, type CharacterRest, type Condition } from './statusPlay.ts';
import type { CharacterRef } from '../characters/commands.ts';
import { dueStep, type TimeUnits } from './clock.ts';
import type { Mode } from './modes.ts';
import { stepSeconds } from './procedure.ts';
import { answerRestSentence, callRestSentence } from './clockLog.ts';
import { playsAs } from './sceneSuggestions.ts';
import type { WayOfExploring } from './wayOfExploring.ts';

/** What a character's own row says for the rest under way. */
export type RestAnswer = 'resting' | 'pushing' | 'waiting';

export const answerOf = (rest: CharacterRest | undefined): RestAnswer =>
  !rest ? 'waiting' : rest.chosenAt !== null ? 'resting' : rest.pushingAt !== null ? 'pushing' : 'waiting';

/** The group's one answer to an open rest. */
export type GroupAnswer = 'rest' | 'push';

/**
 * The one answer the group's rows hold: every member's the same, given at or after `from` (one from before the countdown
 * started, an earlier expedition's, counts for nothing, #1505). Null while nobody answered, and while the rows differ, as
 * when somebody joins the group after its answer.
 */
export function answerOfGroup(rows: readonly (CharacterRest | undefined)[], from: number): GroupAnswer | null {
  const first = answerOf(rows[0]);
  if (first === 'waiting') return null;
  const same = rows.every((r) => answerOf(r) === first && ((first === 'resting' ? r?.chosenAt : r?.pushingAt) ?? -1) >= from);
  if (!same) return null;
  return first === 'resting' ? 'rest' : 'push';
}

/** One group's rest flow now. */
export interface RestFlow {
  group: number;
  /** The characters and hirelings in play in this group. */
  members: string[];
  /** Where its countdown started: the expedition's start, the last rest applied to it, or by turns its last morning. */
  from: number;
  /** The countdown ran out: the rest is due this step (B8: due now, not next turn). */
  due: boolean;
  /** A rest called out of turn since the countdown started (⋯ Rest), and the character it was called on. */
  called: { at: number; by: string | null } | null;
  /**
   * The group forced the march today and has made camp tonight: rest is due in camp's Sleep step (ruled 2026-11-03,
   * SC-4-3 A; the forced march no longer opens the flow at once). Undoing the march closes it again.
   */
  forced: boolean;
  /** Due, called or forced: an answer is asked for, and the GM's Next turn applies it. */
  open: boolean;
  /** Steps until it falls due (0 when open). */
  stepsLeft: number;
  /** The group's answer while it is open; null: it waits for one. */
  answer: GroupAnswer | null;
  /** Resting is switched off here: only a called rest opens it. */
  restingOff?: true;
  /** The group's night is open (SB26, the GM's reading alone): nothing opens it, and no move applies it; its morning is its rest. */
  asleep?: true;
}

/** Every group's flow: `groups` in play (each with its members), the rest rows, and the mode's rule on the clock. */
export function restFlows(input: {
  groups: readonly { number: number; members: readonly string[] }[];
  rests: readonly CharacterRest[];
  startedAt: number;
  now: number;
  /** The rule's period, in seconds. */
  every: number;
  /** One step of the mode, in seconds. */
  step: number;
  /** The groups that forced the march today and are in camp tonight (camp's Sleep step: "Rest due (forced march)"). */
  forcedGroups?: ReadonlySet<number>;
  /** Resting is switched off where the party is (`regionAllows`, SB8): nothing falls due; a rest a person calls still opens. */
  restingOff?: boolean;
  /** Where the way of exploring goes by days, a night is not the rest day (SB26): the count goes on through it. Elsewhere it starts again in the morning. */
  byDays?: boolean;
  /** The groups whose night is open. */
  asleep?: ReadonlySet<number>;
}): RestFlow[] {
  const { rests, startedAt, now, every } = input;
  const step = input.step > 0 ? input.step : every;
  return input.groups.map(({ number, members }) => {
    const rows = members.map((id) => rests.find((r) => r.actorId === id));
    const applied = Math.max(startedAt, ...rows.map((r) => r?.periodFrom ?? startedAt));
    // A night outdoors leaves `periodFrom` as it was, and a call and its answer with it (#2106); by turns, whoever slept
    // counts from that morning all the same.
    const from = input.byDays ? applied : Math.max(applied, ...rows.map((r) => r?.restedAt ?? startedAt));
    const asleep = input.asleep?.has(number) ?? false;
    const due = !asleep && !input.restingOff && every > 0 && now - from >= every;
    const caller = rows.find((r) => r && r.calledAt !== null && r.calledAt >= applied);
    const called = caller ? { at: caller.calledAt!, by: caller.calledBy } : null;
    const forced = !asleep && !input.restingOff && (input.forcedGroups?.has(number) ?? false);
    const open = !asleep && (due || called !== null || forced);
    const stepsLeft = open ? 0 : Math.max(1, Math.ceil((from + every - now) / step));
    const answer = open ? answerOfGroup(rows, applied) : null;
    return { group: number, members: [...members], from, due, called, forced, open, stepsLeft, answer, ...(input.restingOff ? { restingOff: true as const } : {}), ...(asleep ? { asleep: true as const } : {}) };
  });
}

/** Every group's flow now by the mode's rest rule: the one reading that the Scene and the player's "!" share. None without a rule. */
export function restFlowsNow(input: {
  mode: Mode | null;
  /** How the place is explored (SB1): whose rule of the mode's counts. */
  way: WayOfExploring | null;
  units: TimeUnits;
  startedAt: number;
  now: number;
  groups: readonly PartyGroup[];
  rests: readonly CharacterRest[];
  travel: Iterable<{ group: number; day: number; forced: number }>;
  camps: Iterable<{ group: number; day: number; appliedAt?: number | null }>;
  restingOff?: boolean;
  asleep?: ReadonlySet<number>;
}): RestFlow[] {
  const { mode, way, units, startedAt, now, rests } = input;
  const step = mode ? stepSeconds(mode, units) : null;
  const rule = restNow(mode, units, startedAt, now, step, way);
  if (!rule) return [];
  return restFlows({
    groups: input.groups.map((g) => ({ number: g.number, members: g.ids })),
    rests,
    startedAt,
    now,
    every: rule.every,
    step: step ?? rule.every,
    forcedGroups: forcedRestGroups(input.travel, input.camps),
    restingOff: input.restingOff,
    byDays: mode?.pace === 'day',
    asleep: input.asleep,
  });
}

/**
 * Whether an open flow still waits for its answer (#1505, Francis's game feedback, 20 Dec): once it is given, nothing
 * waits for the GM, so the "Rest is due" item leaves the "!"; the answer still applies with the next move (B5).
 */
export const restAwaitsAnswer = (flow: RestFlow): boolean => flow.open && flow.answer === null;

/** What an open rest asks of a player: the answer ('due', the caller's), or to elect a caller ('elect'). */
export type RestAsk = 'due' | 'elect';

/** The campaign's caller, where that character is in the flow's group: who answers for it (as private.scene_caller). */
export const callerIn = (flow: RestFlow, caller: string | null): string | null => (caller !== null && flow.members.includes(caller) ? caller : null);

/**
 * What the flow asks of the player of the characters `mine` (SB11): the caller's player gives the answer; with no caller
 * in the group, every player in it is told to elect one. Null: nothing waits, or it waits for somebody else.
 */
export function restAsks(flow: RestFlow, caller: string | null, mine: readonly string[]): RestAsk | null {
  if (!restAwaitsAnswer(flow)) return null;
  const theirs = callerIn(flow, caller);
  if (theirs !== null) return mine.includes(theirs) ? 'due' : null;
  return flow.members.some((id) => mine.includes(id)) ? 'elect' : null;
}

/** What all the flows ask of the player, each thing once, the answer first. */
export function restAsksOf(flows: readonly RestFlow[], caller: string | null, mine: readonly string[]): RestAsk[] {
  const asked = flows.map((flow) => restAsks(flow, caller, mine));
  return (['due', 'elect'] as const).filter((ask) => asked.includes(ask));
}

/**
 * The groups whose rest a forced march makes due tonight (D4, ruled 2026-11-03 SC-4-3 A): today's travel row counts a
 * forced march, and the group has a camp for that same day that Next day hasn't applied yet.
 */
export function forcedRestGroups(rows: Iterable<{ group: number; day: number; forced: number }>, camps: Iterable<{ group: number; day: number; appliedAt?: number | null }>): Set<number> {
  const open = [...camps].filter((c) => c.appliedAt === null || c.appliedAt === undefined);
  return new Set([...rows].filter((r) => r.forced > 0 && open.some((c) => c.group === r.group && c.day === r.day)).map((r) => r.group));
}

/**
 * The groups that forced the march today and come to Next day with no camp that evening (ruled B 2026-11-03, camp
 * follow-up ⚑): Next day applies their rest as unanswered (Push on: the pack's condition, stacked). `today` is the day
 * the move starts on and `toDay` the day it reaches (0 the first; `toDay` > `today` only when the move reaches a new
 * day). A stale row (a day already past) counts for nothing, so a second Next day never applies it again.
 */
export function forcedWithoutCamp(
  rows: Iterable<{ group: number; day: number; forced: number }>,
  camps: Iterable<{ group: number; day: number }>,
  today: number,
  toDay: number,
): Set<number> {
  if (today < 0 || toDay <= today) return new Set();
  const all = [...camps];
  return new Set([...rows].filter((r) => r.forced > 0 && r.day === today && !all.some((c) => c.group === r.group && c.day === r.day)).map((r) => r.group));
}

/** The flows with these groups' rest open too (Next day's forced rest without a camp, unanswered). */
export const withForcedOpen = (flows: readonly RestFlow[], groups: ReadonlySet<number>): RestFlow[] =>
  groups.size === 0 ? [...flows] : flows.map((f) => (groups.has(f.group) && !f.open && !f.restingOff && !f.asleep ? { ...f, forced: true, open: true, stepsLeft: 0 } : f));

/** Whether a character pushed on during this expedition and hasn't rested since. */
export const pushedOn = (rest: CharacterRest | undefined, startedAt: number): boolean => !!rest && rest.pushedOnAt !== null && rest.pushedOnAt >= startedAt;

/** What the GM's Next turn sends: everyone in an open flow, and the pack's condition for those who didn't rest. */
export interface RestApply {
  actors: string[];
  condition: { name: string; conditionId: string | null; icon: string | null; stacks: boolean; levels: Condition['levels']; note: string | null; /** No rest ends it (07 `rest.night`, #2462). */ outlastsRest?: true } | null;
  /** When the next rest falls due (SC-g6-3, ruled B 2026-11-03): for the log line's "next rest due turn 20". */
  nextDue?: NextDue | null;
}

/** A due time on the clock and its step as the time strip counts it ("turn 20"). */
export interface NextDue {
  at: number;
  unit: string;
  number: number;
}

/** A step count: where it starts on the clock, its step's seconds and its word ("turn"). */
export interface StepCount {
  from: number;
  seconds: number;
  unit: string;
}

/**
 * The next rest's due time and its step as the band will count it ("next rest due turn 20"): `count` is the band's
 * count now (`stepsFromOf`); `crossing` (EB7) the count a move that changes the method starts, where the party arrives,
 * in the new method's step. Pure.
 */
export function nextRestDue(due: StepCount & { at: number; crossing: StepCount | null }): NextDue {
  const count = due.crossing ?? due;
  return { at: due.at, unit: count.unit, number: dueStep(due.at, count.from, count.seconds) };
}

export function restToApply(flows: readonly RestFlow[], condition: Condition | null, nextDue: NextDue | null = null, outlastsRest = false): RestApply | null {
  const actors = flows.filter((f) => f.open).flatMap((f) => f.members);
  if (actors.length === 0) return null;
  return {
    actors,
    condition: condition ? { name: condition.name, conditionId: condition.id, icon: condition.icon, stacks: condition.stacks, levels: condition.levels, note: condition.note, ...(outlastsRest ? { outlastsRest: true as const } : {}) } : null,
    nextDue,
  };
}

// Commands ---------------------------------------------------------------------------------------------------------

type Character = { id: string; campaignId: string; ownerUserId: string | null };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

async function restRows(call: PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>): Promise<CommandResult<CharacterRest[]>> {
  const { data, error } = await call;
  if (error) return fromError(error);
  return ok((Array.isArray(data) ? data : []).filter(isRecord).map(toCharacterRest));
}

/** Who an answer is for: the campaign and the characters (each this person's to play). */
export interface RestAnswerTarget {
  campaignId: string;
  characters: Character[];
}

/**
 * Rest, Push on, or back to waiting, character by character: a player for their own characters and hirelings; the GM for
 * anyone. The Scene answers with `answerGroupRest`; its ⋯ Rest uses this one to take back the answer `callRest` gives.
 * Logged (Verbose): the applied rest's one line is the record.
 */
export const answerRest = defineCommand({
  name: 'rest.answer',
  describe: answerRestSentence,
  log: 'verbose',
  target: (input: { target: RestAnswerTarget; answer: 'rest' | 'push' | 'wait' }) => input.target,
  allowed: (user: CurrentUser, target: RestAnswerTarget) =>
    target.characters.length > 0 && target.characters.every((c) => c.campaignId === target.campaignId && mayChangeStatus(user, c)),
  wrote: (_input, rests: CharacterRest[]): ChangeTarget | null => (rests[0] ? { table: 'character_rests', id: rests[0].id } : null),
  // The rest's target by name, not as `input.target`: a call beside `.target` reads as an answered row's (undoNamesItsRow.test.ts).
  change: ({ target, answer }) => restStoreChange('rest.answer', target, { actorIds: target.characters.map((c) => c.id), answer }),
  run: (db, _user, input) => restRows(db.rpc('answer_rest', { actors: input.target.characters.map((c) => c.id), answer: input.answer })),
});

/**
 * Calls a rest for the character's whole group, opening the flow now (merged with a due one). The database also answers
 * Rest for that one character. Logged (Simple); the applied line names the character.
 */
export const callRest = defineCommand({
  name: 'rest.call',
  describe: callRestSentence,
  log: 'simple',
  target: (input: { character: Character }) => input.character,
  allowed: mayChangeStatus,
  // Its row (FX3-15, #849): the caller's own rest row, one of the group's rows call_rest marks (each logged); the first
  // it gives back where the caller's is not among them; null when it marked none.
  wrote: (input, rests: CharacterRest[]): ChangeTarget | null => {
    const row = rests.find((r) => r.actorId === input.character.id) ?? rests[0];
    return row ? { table: 'character_rests', id: row.id } : null;
  },
  run: (db, _user, input) => restRows(db.rpc('call_rest', { actor: input.character.id })),
});

/** Whose rest one answer is for: a group, and the caller's character (null: the group has none, or the GM answers). */
export interface GroupRestTarget {
  campaignId: string;
  group: number;
  caller: CharacterRef | null;
  /** The group's characters, whose rows show the answer at once; left out, it shows once the database answers. */
  members?: readonly string[];
}

/**
 * Rest or Push on for everyone in the group, in one answer (#1662; docs/specs/scene-build.md, SB11): the caller's player,
 * or the GM. The database checks that they play the caller of that group now, and that an expedition is open. Each
 * character's own rest is written, so the log line is the answer's own. Answers the rests it changed.
 */
export const answerGroupRest = defineCommand({
  name: 'rest.answerGroup',
  describe: answerRestSentence,
  log: 'verbose',
  target: (input: { target: GroupRestTarget; answer: GroupAnswer }) => input.target,
  allowed: (user: CurrentUser, { campaignId, caller }: GroupRestTarget) => isGm(user, campaignId) || playsAs(user, campaignId, caller),
  change: ({ target, answer }) => (target.members ? restStoreChange('rest.answerGroup', target, { actorIds: [...target.members], answer }) : null),
  wrote: (_input, rests: CharacterRest[]): ChangeTarget | null => (rests[0] ? { table: 'character_rests', id: rests[0].id } : null),
  run: (db, _user, input) => restRows(db.rpc('answer_group_rest', { campaign: input.target.campaignId, group_no: input.target.group, answer: input.answer })),
});

/** The rest payload as the database takes it. */
export const restArg = (rest: RestApply): Json => rest as unknown as Json;

export const REST_COMMANDS = [answerRest, callRest, answerGroupRest] as const;
