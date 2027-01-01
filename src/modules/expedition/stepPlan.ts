// The step plan (spec clock-step-plan CS1, ap5-1): one step of time worked out whole, from the scene's state at the tap
// and the step asked for. An advance (Next turn, the mode's step, Advance time, Next part of day, Move on) gives either
// "the night check first" (SC-5-1) or the plan: the clock's move, the rest to apply with the next rest's due point
// (SC-g6-3, EB7), the camps to close (D20), whether the travel days are read (F86/F87), whether the town switches turn
// off (sw-3), the card's lines and the names. The town's step between expeditions and Downtime's jump have their own
// plans. `advanceStep` (stepAdvance.ts) asks for an advance's plan and sends it; the Scene screen
// (`src/app/SceneTime.tsx`) the other two. Pure: no database, no React state. The dungeon turn's Next turn parts join
// here (ap5-1).
import { groupName } from '../../core/partyGroups.ts';
import { cardFrom, perGroup, type CardLine } from './card.ts';
import { morningLines, type CampEntry } from './camp.ts';
import type { CampRow } from './campPlay.ts';
import { isPartOfDay, morningStarts, partOfDay, type TimeUnits } from './clock.ts';
import type { Mode } from './modes.ts';
import { checksOf, nightAnswers, nightBroke, nightPlan, type NightAsked } from './nightCheck.ts';
import { clockWords, stepUnit, stepsFromOf, type Expedition, type ProcedureSummary } from './play.ts';
import { stepSeconds } from './procedure.ts';
import type { CheckResult } from './reminderPlay.ts';
import type { ScheduleInfo } from './reminders.ts';
import { answerOf, forcedWithoutCamp, nextRestDue, restToApply, withForcedOpen, type NextDue, type RestApply, type RestFlow, type StepCount } from './restFlow.ts';
import { expeditionDay } from './sceneReading.ts';
import { dueOnJump, type Schedule } from './schedule.ts';
import type { CharacterRest, Condition } from './statusPlay.ts';
import { anyOn, endedWords, reachesMorning, type TownSwitches } from './townSwitches.ts';

/** The scene's state at the tap: what the step's rules read. */
export interface StepScene {
  units: TimeUnits;
  /** The expedition's mode; null when none is under way. */
  mode: Mode | null;
  /** The mode whose morning the town switches wait for: the expedition's, or in town the mode picked there. */
  morningMode: Mode | null;
  /** The mode's rest rule now (`restNow`): its period, in seconds. */
  rest: { every: number } | null;
  /** The pack's condition for Push on. */
  restCondition: Condition | null;
  /** One rest flow per group in play (`restFlows`). */
  flows: readonly RestFlow[];
  /** The characters' rest rows (their answers). */
  rests: readonly CharacterRest[];
  names: (id: string) => string;
  /** The groups in play, each with its members. */
  groups: readonly { number: number; ids: readonly string[] }[];
  /** The expedition's camps not applied yet, with what was done in them. */
  openCamps: readonly { camp: CampRow; entries: readonly CampEntry[] }[];
  /** The groups' travel rows (their day and forced marches). */
  travelRows: readonly { group: number; day: number; forced: number }[];
  /** Whether the camp rule has an eat step and a sleep step (the morning's camp line names who didn't eat, how they slept). */
  camp: { eating: boolean; sleeping: boolean };
  /** The camp's night step checks. */
  nightChecks: ReadonlySet<string>;
  /** The night already asked on this device. */
  nightAsked: NightAsked | null;
  /** The check results recorded lately, read only when `readsNightResults` says so (else none). */
  nightResults: readonly CheckResult[];
  switches: TownSwitches | null;
}

/** An advance of the expedition's clock: the procedure's move from `from` to `to`. */
export interface AdvanceStep {
  kind: 'advance';
  expedition: Pick<Expedition, 'id' | 'startedAt' | 'stepsFrom'>;
  from: number;
  to: number;
  command: 'advance' | 'advanceBy' | 'partOfDay' | 'moveOn';
  /** The step's name, as the toast says it ("Next day"). */
  title: string;
  /** The move's card lines, already split into groups (the night check's keys are each group's). */
  lines: readonly CardLine[];
  /** A Move on that changes the method (EB7): the new method's mode. */
  method: Mode | null;
}

/** The town's step between expeditions (dt-2): the picked mode's step. */
export interface TownStep {
  kind: 'town';
  from: number;
  mode: Mode;
}

/**
 * A group's night to its end (SB26, #1805): no encounter check and no rest falls due for it on the way, and nothing of the
 * procedure runs. A group that is awake meanwhile has its own checks, as in every move of the clock.
 */
export interface NightStep {
  kind: 'night';
  expedition: AdvanceStep['expedition'];
  from: number;
  /** The night's end; `from` where the clock is there already, or past it. */
  to: number;
  schedules: readonly Schedule[];
  info: ReadonlyMap<string, ScheduleInfo>;
  /** Every group's number, and those whose night is open, this one's too. */
  groups: readonly number[];
  asleep: ReadonlySet<number>;
  /** What Advance time finds in the same hours, for the groups that are awake; null: no time passes, or the step can't be read. */
  summary: ProcedureSummary | null;
}

/** Downtime's jump (ST10). */
export interface DowntimeStep {
  kind: 'downtime';
  from: number;
  seconds: number;
  /** The jump's words ("3 days", "to the first of Thaw"). */
  words: string;
  schedules: readonly Schedule[];
  info: ReadonlyMap<string, ScheduleInfo>;
}

/** A camp that a step closes, as its morning is worked out from it. */
export interface CampClosing {
  /** Its group's characters. */
  members: readonly string[];
  entries: readonly CampEntry[];
  /** The night check brought an encounter, and the camp has a Sleep step to mark in who slept well all the same. */
  broken: boolean;
  /** A quick camp has no Sleep step: no row of the pack says how anyone slept (csw-7). */
  quick?: boolean;
}

export interface AdvancePlan {
  from: number;
  to: number;
  seconds: number;
  /** The rest to apply with the move (its `nextDue` the next rest's due point), or none. */
  rest: RestApply | null;
  /** The camps to close, by id. */
  camps: string[];
  /** The camps that give a morning: each group's newest of them (one left open from an evening before gives none beside it). */
  campNights: CampClosing[];
  /** Whether the move starts a new day's travel (the screen reads the travel view and sends the days). */
  readsTravelDays: boolean;
  /** The town switches turn off (sw-3): the card's line; null when they stay. */
  town: CardLine | null;
  /** The card's lines: the move's own (the night check left out once asked or answered), the rest, the camps. */
  lines: { due: CardLine[]; rest: CardLine[]; camps: CardLine[] };
  rested: string[];
  pushedOn: string[];
}

export type AdvanceOutcome = { stop: CardLine[]; asked: NightAsked; toast: string } | { plan: AdvancePlan };

export interface TownPlan {
  command: 'advance' | 'partOfDay';
  from: number;
  to: number;
  seconds: number;
  /** The toast's words for the time reached ("Morning"); the reset's words follow once it is sent. */
  words: string;
  town: CardLine | null;
}

/** The morning, as `night.end` takes it. */
export interface NightPlan {
  to: number;
  seconds: number;
  /** When the group's next rest falls due, counted from the night's end; null where the mode has no rest rule, and outdoors, where a night is not the rest day. */
  nextDue: NextDue | null;
  readsTravelDays: boolean;
  town: CardLine | null;
  /** What fell due on the way: the GM's reminders, the setting's and the recharges, and the awake groups' checks, split into groups. */
  lines: CardLine[];
}

export interface DowntimePlan {
  from: number;
  to: number;
  seconds: number;
  /** The reminders that fell due in the gap, merged into one card with counts. */
  lines: CardLine[];
  title: string;
  toast: string;
  /** The town switches turn off at a morning the jump passes (ap5-6, sw-3); sent with the jump by CSP-3. */
  town: CardLine | null;
}

const info = (key: string, name: string, group: CardLine['group'], icon: CardLine['icon'], note: string | null = null): CardLine => ({
  key,
  group,
  decision: 'info',
  name,
  icon,
  count: 1,
  note,
  check: null,
  tableId: null,
  recharge: null,
  nextAt: null,
  stepId: null,
});

const capital = (words: string) => `${words.charAt(0).toUpperCase()}${words.slice(1)}`;

/**
 * The morning's reset (sw-3): a move that reaches the next morning (in a mode whose step is a part of the day, the
 * morning part, 6a; otherwise the day's change) turns both town switches off. The card's line, or null.
 */
function townReset(scene: StepScene, from: number, to: number): CardLine | null {
  const { units, switches, morningMode } = scene;
  const morningAt = morningMode && isPartOfDay(morningMode.step.unit) ? morningStarts(units) : 0;
  if (!anyOn(switches) || !reachesMorning(from, to, units.day, morningAt)) return null;
  return info(`town:${to}`, `${endedWords(switches!)}, morning`, 'gm', 'note');
}

/** The expedition's day index (ap5-5), not the campaign's day the Scene shows; -1 when it doesn't step by days. */
function dayOf(scene: StepScene, step: Pick<AdvanceStep, 'expedition'>) {
  const perStep = scene.mode ? stepSeconds(scene.mode, scene.units) : null;
  return (at: number) => expeditionDay(at, step.expedition.startedAt, scene.mode?.pace === 'day' ? perStep : null) ?? -1;
}

/** The next rest's due point, a rest period after `at`; null without a rest rule or a step that can be read. */
function restDueAfter(scene: StepScene, step: Pick<AdvanceStep, 'expedition'>, at: number, crossing: StepCount | null): NextDue | null {
  const seconds = scene.mode ? stepSeconds(scene.mode, scene.units) : null;
  return scene.rest && seconds ? nextRestDue({ at: at + scene.rest.every, from: stepsFromOf(step.expedition), seconds, unit: stepUnit(scene.mode!, scene.units), crossing }) : null;
}

/**
 * Camp (D20): a move into a new day closes the evening's camps in the same request (one Undo). Move on (5b-0, pt-f2)
 * closes none: camps are a day-scale thing a move between linked places doesn't apply (dec-4).
 */
function campsClosing(scene: StepScene, step: AdvanceStep) {
  if (step.command === 'moveOn') return [];
  const day = dayOf(scene, step);
  return scene.openCamps.filter((c) => scene.mode?.pace === 'day' && c.camp.day < day(step.to));
}

/** Whether the plan needs the recorded check results (a night check recorded at this time counts as answered). */
export function readsNightResults(scene: StepScene, step: AdvanceStep): boolean {
  return campsClosing(scene, step).length > 0 && scene.nightChecks.size > 0;
}

function advancePlan(scene: StepScene, step: AdvanceStep): AdvanceOutcome {
  const { units, flows, rests, names } = scene;
  const { from, to, expedition } = step;
  const day = dayOf(scene, step);
  // The open rest flows (B5): the database applies their answers with the move (resting counts as rest; Push on and
  // unanswered get the condition, stacked) and restarts their countdown; one log line is the record, and one
  // information line on the card says so.
  // SC-g6-3 (ruled B, 2026-11-03): the countdown restarts where the move starts, so the next rest falls due a rest
  // period on; the log line names it as the strip counts it ("next rest due turn 20"). A crossing (EB7) starts the
  // band's count where the party arrives, in the new method's step.
  const crossStep = step.method ? stepSeconds(step.method, units) : null;
  const crossing = step.method && crossStep ? { from: to, seconds: crossStep, unit: stepUnit(step.method, units) } : null;
  const nextDue = restDueAfter(scene, step, from, crossing);
  // A group that forced the march today and has no camp tonight (ruled B 2026-11-03): Next day applies its rest as
  // unanswered, Push on (with a camp, camp's Sleep step opened the flow and its answers apply as usual).
  const uncamped = forcedWithoutCamp(scene.travelRows, scene.openCamps.map((c) => c.camp), day(from), day(to));
  const applying = restToApply(withForcedOpen(flows, uncamped), scene.restCondition, nextDue, scene.mode?.rest?.end?.night === 'stays');
  const restOf = (id: string) => rests.find((r) => r.actorId === id);
  const rested = applying ? applying.actors.filter((id) => answerOf(restOf(id)) === 'resting').map(names) : [];
  const pushedOn = applying ? applying.actors.filter((id) => answerOf(restOf(id)) !== 'resting').map(names) : [];
  const campsNow = campsClosing(scene, step);
  // SC-5-1 (ruled B by Francis, 2026-11-03): a move that applies the evening's camps first stops at the camp's night
  // check. Only those lines go on the card and the clock stays, so a hit finds the camp open and its waiting card
  // asks Which watch?; the next Next day moves on (clock, camps and morning, one Undo) without the night check again.
  // A night check recorded at this time (on any GM device, or before a reload) counts as answered; one recorded with
  // Encounter check (⋯) counts only after the camp was made (a midday one isn't the night's).
  const recorded = checksOf(scene.nightResults, expedition.id);
  const answered = nightAnswers(recorded.filter((r) => r.atSeconds === from), campsNow.map((c) => c.camp));
  const night = nightPlan({ lines: step.lines, nightChecks: scene.nightChecks, camps: campsNow.map((c) => c.camp.id), from, asked: scene.nightAsked, answered });
  if ('stop' in night) return { stop: night.stop, asked: night.asked, toast: `The night check first, then ${step.command === 'advanceBy' ? 'Advance time' : step.title} again` };
  // A move into a new day starts each group's travel day with it (fix F86/F87); Move on and Next part of day don't.
  const readsTravelDays = step.command !== 'moveOn' && step.command !== 'partOfDay' && day(to) > day(from);
  // The morning's camp line: the fire out and the bundles used, who didn't eat, how the night went.
  const membersOf = (group: number) => scene.groups.find((g) => g.number === group)?.ids ?? [];
  const camps: CardLine[] = campsNow.map((c) => {
    const members = membersOf(c.camp.group);
    const said = morningLines({ entries: c.entries, now: to, names, members, eating: scene.camp.eating, sleeping: scene.camp.sleeping });
    const who = scene.groups.length > 1 ? `, Group ${c.camp.group}` : '';
    return info(`camp:${c.camp.id}`, `Camp${who}, ${said.length ? said.join(', ') : 'the night passed'}`, 'rest', 'camp', c.camp.quick ? 'Quick camp' : null);
  });
  // One answer for a group (SB11): it is named whole. Its characters are named only where their rows differ.
  const restWords = applying ? withForcedOpen(flows, uncamped).filter((f) => f.open).map((f) => {
    const who = flows.length > 1 ? groupName(f.group) : 'the party';
    const resting = f.members.filter((id) => answerOf(restOf(id)) === 'resting');
    if (resting.length === f.members.length) return `${who} rested`;
    if (resting.length === 0) return `${who} pushed on`;
    return `rested: ${resting.map(names).join(', ')}, pushed on: ${f.members.filter((id) => !resting.includes(id)).map(names).join(', ')}`;
  }).join(', ') : '';
  const rest = applying ? [info(`rested:${from}`, `Rest, ${restWords}`, 'rest', 'rest')] : [];
  return {
    plan: {
      from,
      to,
      seconds: to - from,
      rest: applying,
      camps: campsNow.map((c) => c.camp.id),
      campNights: campsNow.filter((c) => !campsNow.some((o) => o.camp.group === c.camp.group && o.camp.day > c.camp.day)).map(({ camp, entries }) => ({ members: membersOf(camp.group), entries, broken: scene.camp.sleeping && nightBroke(recorded, scene.nightChecks, camp), ...(camp.quick ? { quick: true } : {}) })),
      readsTravelDays,
      town: townReset(scene, from, to),
      lines: { due: night.move, rest, camps },
      rested,
      pushedOn,
    },
  };
}

/** In town (dt-2): the picked mode's step moves the clock; nothing in the procedure runs. Null: its step can't be read. */
function townPlan(scene: StepScene, step: TownStep): TownPlan | null {
  const per = stepSeconds(step.mode, scene.units);
  if (!per) return null;
  const partly = isPartOfDay(step.mode.step.unit);
  const to = step.from + per;
  const where = partly ? partOfDay(to, scene.units) : clockWords(to, scene.units, null);
  return { command: partly ? 'partOfDay' : 'advance', from: step.from, to, seconds: per, words: capital(where), town: townReset(scene, step.from, to) };
}

/** A night to its end: the clock's move, the rest's new countdown from the morning, and what else fell due on the way. */
function nightPlanOf(scene: StepScene, { expedition, from, to, schedules, info: found, groups, asleep, summary }: NightStep): NightPlan {
  const day = dayOf(scene, { expedition });
  const awake = summary !== null && groups.some((n) => !asleep.has(n));
  // The night had its own check (nrs-3), so the GM's own encounter checks do not fall due in it. For a group that is awake
  // the engine says which do, and which a place's own check stands in for.
  const reminders = awake ? summary.reminders : dueOnJump(schedules.filter((s) => !s.encounterCheck), from, to);
  const prompts = awake ? summary.prompts.filter((p) => p.kind === 'check') : [];
  const lines = cardFrom({ prompts, rest: null, reminders, to }, { info: found, mode: scene.mode, units: scene.units, startedAt: expedition.startedAt });
  return {
    to,
    seconds: to - from,
    nextDue: scene.mode?.pace === 'day' ? null : restDueAfter(scene, { expedition }, to, null),
    readsTravelDays: day(to) > day(from),
    town: townReset(scene, from, to),
    lines: awake ? perGroup(lines, groups, asleep) : lines,
  };
}

/** Downtime's jump: the reminders that fell due in the gap, and its words. Null: a jump of nothing. */
function downtimePlan(scene: StepScene, step: DowntimeStep): DowntimePlan | null {
  if (step.seconds < 1) return null;
  const to = step.from + step.seconds;
  const due = dueOnJump(step.schedules, step.from, to);
  const to_ = step.words.startsWith('to ');
  return {
    from: step.from,
    to,
    seconds: step.seconds,
    lines: due.length > 0 ? cardFrom({ prompts: [], rest: null, reminders: due, to }, { info: step.info }) : [],
    title: to_ ? `To ${step.words.slice(3)}` : step.words,
    toast: to_ ? `Moved on ${step.words}` : `${capital(step.words)} passed`,
    town: townReset(scene, step.from, to),
  };
}

/** The step plan: one step of time worked out whole from the scene at the tap (CS1). */
export function stepPlan(scene: StepScene, step: AdvanceStep): AdvanceOutcome;
export function stepPlan(scene: StepScene, step: TownStep): TownPlan | null;
export function stepPlan(scene: StepScene, step: DowntimeStep): DowntimePlan | null;
export function stepPlan(scene: StepScene, step: NightStep): NightPlan;
export function stepPlan(scene: StepScene, step: AdvanceStep | TownStep | DowntimeStep | NightStep): AdvanceOutcome | TownPlan | DowntimePlan | NightPlan | null {
  if (step.kind === 'advance') return advancePlan(scene, step);
  if (step.kind === 'town') return townPlan(scene, step);
  if (step.kind === 'night') return nightPlanOf(scene, step);
  return downtimePlan(scene, step);
}
