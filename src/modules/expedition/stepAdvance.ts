// What happens when time moves on (docs/specs/scene-advance.md, SA2; #1640; ap6-4): one step of an expedition's clock,
// from the tap to what it brought. It asks the step plan (stepPlan.ts), sends the clock's command or Move on, starts the
// travel days with it, counts an arrival, and gives back the card's lines, the toasts' words and the one Undo. The rules
// moved here unchanged from the Scene screen (`src/app/SceneTime.tsx`), whose Next turn, compact strip, Advance time and
// Move on call it and draw what it gives back. It draws nothing, holds no React state and shows no toast. It does not
// know how a command is queued: the caller hands it "run this command".
// Three things are handed in because they live in the app (`StepHandedIn`): the travel morning, the arrival's count and
// the refusal's words.
import { fromError, ok, type Command, type CommandRegistry, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { Json } from '../../core/database.types.ts';
import { taggedDb } from '../../core/eventTags.ts';
import { groupName } from '../../core/partyGroups.ts';
import type { Db } from '../../core/supabase.ts';
import { groupArrived, type CountOnArrival } from './arrival.ts';
import { cardFrom, checkNowLines, markHexEntered, perGroup, type CardLine } from './card.ts';
import { undoClockMove, type ClockUndo, type ClockUndone } from './clockUndo.ts';
import { nightResultsSent, type NightResult } from './groupNights.ts';
import type { TurnPart } from './groupPlans.ts';
import type { PartyLight } from './lightPlay.ts';
import { FALLBACK_MODES, modeById, type Check, type Mode } from './modes.ts';
import { closeWaitingAsks } from './moveOnAsks.ts';
import type { MethodChange } from './moveOnRows.ts';
import type { NightAsked } from './nightCheck.ts';
import { moveOn, type MovedOn, type MoveOnInput, type WayTaken } from './placeMove.ts';
import { advanceTime, advanceTimeBy, nextPartOfDay, noteLine, type Clock, type Expedition, type ProcedureSummary, type TravelDayStart } from './play.ts';
import type { HexTables } from './placeRegion.ts';
import { checkNow, enteringHex, type Expedition as Running, type Situation } from './procedure.ts';
import { loadCheckResults } from './reminderPlay.ts';
import type { ScheduleInfo } from './reminders.ts';
import { restArg } from './restFlow.ts';
import { readsNightResults, stepPlan, type AdvancePlan, type AdvanceStep, type CampClosing, type StepScene } from './stepPlan.ts';
import { stepToasts, type StepToast } from './stepSaid.ts';
import { loadTravelGroups, type TravelGroup } from './travelPlay.ts';
import { loadTurnParts, type TurnReads } from './turnPlans.ts';

/** Move on (5b-0): a move between linked places, run as the clock's advance by its turns (pt-f2). */
export interface MoveOnStep {
  /** The group that goes (#2692). */
  group: number;
  /** The campaign's place; null: `makes` is made from the pack first, by the move itself (#2302). */
  placeId: string | null;
  makes?: MoveOnInput['makes'];
  /** The place as this device knows it, to show at the tap. */
  place?: MoveOnInput['place'];
  turns: number;
  way: WayTaken | null;
  /** The check of the place a crossing passes, when it has its own (frame 13). */
  throughCheck: Check | null;
  /** While the party is split: what the moving group's own place gives its check, in place of the first group's. Null: the party is together. */
  standing?: Partial<Situation> | null;
  /** The place it goes into has its "none" in force (dg-4). */
  intoNone: boolean;
  /** The tables and the terrain of the hex it enters (#2805), which `summary` was worked out with too; null: it enters no other hex. */
  hexTables: HexTables | null;
  method: MethodChange | null;
  /** The lock the GM let them through (EB8), with the toast's sentence. */
  opens: { route: string; label: string | null; words: string } | null;
  /** The caller's ask it answers (sl-1). */
  ask: string | null;
  /** The toast's second line: the way, its time and what follows. */
  line: string;
}

/** Which step: the mode's main advance, the next part of the day, Advance time, or a Move on. */
export type StepAsked = 'advance' | 'partOfDay' | 'advanceBy' | { moveOn: MoveOnStep };

/** The new day's travel, read at the time the step reaches. */
export interface TravelMorning {
  /** Each group's travel row as the day before left it. */
  rows: ReadonlyMap<number, TravelGroup>;
  /** The days to start, one a group, each with its budget. */
  starts: () => TravelDayStart[];
  /** What a started day says in its toast. */
  words: (who: string, day: number, before: TravelGroup, after: TravelGroup) => string;
  /** In a mode stepped by turns, what each group's plan on a dungeon map asks of the app (#1792). */
  turn?: TurnReads;
}

export interface StepHandedIn {
  /**
   * Reads the travel morning at a time; null: what it is worked out from is not read yet, so no day starts with the clock.
   * Its `turn` is read only when a group's plan stands.
   */
  travelMorning: ((at: number) => Promise<TravelMorning | null>) | null;
  /** What these camps' night gives each one; null: it can't be read, so the step is refused (the spells would be lost unsaid). */
  campMorning: (camps: readonly CampClosing[]) => Promise<NightResult[] | null>;
  /** Why, then. */
  campUnread: string;
  /** The treasure count an arrival runs (`groupArrived`). */
  count: CountOnArrival;
  /** Why no step can be taken when the clock, the expedition or its step can't be read. */
  stepUnread: string;
}

/** The step's one Undo, for the caller to run once the step has finished: the clock, then the season set for it. */
export interface StepUndoChain {
  /** Takes back the clock's move, then its travel days (`undoClockMove`). */
  clock: (run: ClockUndo['run']) => Promise<ClockUndone>;
  /** The season's own Undo follows, only when `clock` answered `undone`. */
  thenSeason: boolean;
}

export interface StepAdvance {
  registry: CommandRegistry;
  db: Db;
  user: CurrentUser;
  campaignId: string;
  /** Runs one command as the caller queues it; null: it was refused (the caller has said why) or did not run. */
  run: <I, T, O>(command: Command<I, T, O>, input: I) => Promise<O | null>;
  clock: Clock | null;
  expedition: Expedition | null;
  /** The Scene's state at the tap, as the step plan reads it. */
  scene: Omit<StepScene, 'nightResults'>;
  step: StepAsked;
  /** The step's name, as its toast and the card say it ("Next day", "Moved to The jetty"). */
  title: string;
  /** What the procedure gives for the step; null: the mode's step can't be read. */
  summary: ProcedureSummary | null;
  scheduleInfo: ReadonlyMap<string, ScheduleInfo>;
  skippedHooks: readonly string[];
  /** The groups' numbers, for the checks each group rolls. */
  groupNumbers: readonly number[];
  /** The groups whose night is open (SB26): they roll no check, and no plan of theirs is carried out. */
  asleep?: ReadonlySet<number>;
  /** The campaign's ways of exploring, for a crossing's. */
  modes: readonly Mode[];
  /** The engine as Encounter check reads it at a time, for a Move on's own check. */
  checkEngine: (at: number) => Running | null;
  /** The card and the lit lights at the tap, for "nothing due". */
  card: readonly CardLine[];
  lights: readonly PartyLight[];
  compact: boolean;
  /** Whether the waiting items stand behind the GM's two doors (`nothingDue`). */
  popUps: boolean;
  /** The words of the season saved for this step ("Today is …"), or null. */
  season: string | null;
  handedIn: StepHandedIn;
  /** Just before the command is sent. */
  sending: () => void;
}

export type StepAdvanced =
  /** Nothing moved. `words`: why, for the GM; null when the caller's `run` has said it. */
  | { result: 'refused'; words: string | null }
  /** The night check first (SC-5-1): its lines go on the card and the clock stays. */
  | { result: 'stopped'; lines: CardLine[]; asked: NightAsked; toast: string }
  | {
      result: 'moved';
      /** The time reached. */
      at: number;
      /** The card's fresh lines, already split into groups. */
      lines: CardLine[];
      notes: string;
      /** The town switches turned off with the move (sw-3). */
      townOff: boolean;
      /** The open rest was applied with the move. */
      rested: boolean;
      /** In the order to show them. */
      toasts: StepToast[];
      undo: StepUndoChain;
    };

/** One step of the expedition's clock. A read that throws after the command was sent throws here too. */
export async function advanceStep(a: StepAdvance): Promise<StepAdvanced> {
  const { db, campaignId, clock, expedition, summary, scene, handedIn } = a;
  if (!clock || !summary || !expedition) return { result: 'refused', words: handedIn.stepUnread };
  const moving = typeof a.step === 'string' ? null : a.step.moveOn;
  const step = askedOfPlan(a, summary, expedition);
  // A night check recorded at this time (on any GM device, or before a reload) counts as answered.
  const nightResults = readsNightResults({ ...scene, nightResults: [] }, step) ? await loadCheckResults(db, campaignId, 24) : [];
  // Unread, an encounter in the night would pass for a quiet one, and give spells that the table did not earn.
  if (!nightResults) return { result: 'refused', words: handedIn.campUnread };
  const planned = stepPlan({ ...scene, nightResults }, step);
  if ('stop' in planned) return { result: 'stopped', lines: planned.stop, asked: planned.asked, toast: planned.toast };
  const { plan } = planned;

  // A move into a new day starts each group's travel day with it (fix F86/F87): the database starts the days with the
  // clock, so the day's record never waits for a travel card to be open.
  // DC4 (#887): read, not waited for: the command waits for the days at its send, so the time shows at the tap.
  let travelUnread = false;
  const morningRead =
    plan.readsTravelDays && handedIn.travelMorning
      ? handedIn.travelMorning(plan.to).catch(() => {
          // The day still moves; its toast says the travel days did not start (cs-22; review B7).
          travelUnread = true;
          return null;
        })
      : null;
  const daysRead = morningRead?.then((found) => found?.starts() ?? []);
  const plansRead = carriesOutPlans(a) ? loadTurnParts(db, { campaignId, asleep: a.asleep, seconds: clock.seconds, perStep: scene.mode?.perStep ?? null, reads: async () => (await handedIn.travelMorning?.(clock.seconds))?.turn ?? null }) : null;

  // Next turn, the Scene's own (pts-14): it says nothing but what went wrong; the band shows the time at the tap (dc-3).
  const quiet = a.step === 'advance' && !a.compact;
  const undo: StepUndoChain = {
    clock: (run) => undoClockMove({ db, campaignId, userId: a.user.id, expeditionId: expedition.id, split: scene.groups.length > 1, run }),
    thenSeason: a.season !== null,
  };
  a.sending();
  const sent = await send(a, clock, plan, daysRead, plansRead);
  if (!sent) return { result: 'refused', words: null };

  // The party has arrived: before the step's next read, so one that throws never skips the count (#1417 item 2).
  if (moving) groupArrived({ registry: a.registry, db, user: a.user, campaignId, group: moving.group }, ok({ placeId: (sent as MovedOn).placeId }), handedIn.count);
  const parts = await plansRead;
  if (parts?.ok) arriveByPlan(a, parts.value);
  const morning = (await morningRead) ?? null;
  const days = (await daysRead) ?? [];
  const dayWords = morning && days.length > 0 && !quiet ? await wordsOfDays(a, expedition, morning, days) : [];
  // dec-4 piece d: after a move, its encounter check goes on the card as Encounter check (⋯) puts it there, at the time
  // the move lands. The town switches turned off with the move have their line too (sw-3, CS2).
  const brought = [...plan.lines.due, ...plan.lines.rest, ...plan.lines.camps, ...(plan.town ? [plan.town] : []), ...(moving ? moveChecks(a, moving, plan.to, expedition) : [])];
  const lines = moving?.hexTables ? markHexEntered(brought) : brought;
  const toasts = stepToasts({
    title: a.title,
    at: plan.to,
    fresh: lines,
    card: a.card,
    lights: a.lights,
    compact: a.compact,
    popUps: a.popUps,
    season: a.season,
    travelUnread,
    dayWords,
    moving: moving && { line: moving.line, opens: moving.opens?.words ?? null, method: moving.method?.name ?? null },
    mode: scene.mode,
    units: scene.units,
    expedition,
    quiet,
  });
  return { result: 'moved', at: plan.to, lines, notes: noteLine(summary), townOff: plan.town !== null, rested: plan.rest !== null, toasts, undo };
}

/** The step as the plan reads it; a crossing (EB7) brings the new method's mode. */
function askedOfPlan(a: StepAdvance, summary: ProcedureSummary, expedition: Expedition): AdvanceStep {
  const { mode, units } = a.scene;
  const method = typeof a.step === 'string' ? null : a.step.moveOn.method;
  return {
    kind: 'advance',
    expedition,
    from: summary.from,
    to: summary.to,
    command: typeof a.step === 'string' ? a.step : 'moveOn',
    title: a.title,
    lines: perGroup(cardFrom(summary, { info: a.scheduleInfo, mode, units, startedAt: expedition.startedAt, skippedHooks: a.skippedHooks }), a.groupNumbers, a.asleep),
    method: method ? (modeById(a.modes, method.id) ?? modeById(FALLBACK_MODES, method.id) ?? null) : null,
  };
}

/** Only Next turn moves the markers (reading 1): never Advance by, a part of the day or a day's step. */
const carriesOutPlans = (a: StepAdvance) => a.step === 'advance' && a.scene.mode?.pace === 'turn';

/** What follows a group's move to a place, for each group the turn moved: its waiting asks to move on close, and the place's count runs. */
function arriveByPlan(a: StepAdvance, parts: readonly TurnPart[]) {
  for (const { group, placeId } of parts) {
    // Not waited for: the turn has moved, and an ask left open is only answered late.
    void closeWaitingAsks(taggedDb(a.db, { type: 'request.answer', level: 'simple' }), a.campaignId, group).catch(() => undefined);
    groupArrived({ registry: a.registry, db: a.db, user: a.user, campaignId: a.campaignId, group }, ok({ placeId: placeId ?? null }), a.handedIn.count);
  }
}

const CLOCK_COMMANDS = { advanceBy: advanceTimeBy, partOfDay: nextPartOfDay } as const;

/**
 * Sends the step, one command: the clock's, or Move on (5b-0, pt-f2), which applies no camps and no travel days (a
 * day-scale thing; dec-4: Move on is a turn-scale mode's). Gives back the command's answer; null: it did not move.
 */
async function send(a: StepAdvance, clock: Clock, plan: AdvancePlan, days: Promise<TravelDayStart[]> | undefined, plans: Promise<CommandResult<TurnPart[]>> | null): Promise<Clock | MovedOn | null> {
  const both = { campaignId: a.campaignId, clock, seconds: plan.seconds, rest: plan.rest ? restArg(plan.rest) : null, resetTown: plan.town !== null };
  const day = { ...(plan.camps.length ? { camps: plan.camps, gave: campsGive(a, plan.campNights) } : {}), ...(days ? { days } : {}) };
  if (a.step === 'advance') return a.run(advanceTime, { ...both, ...day, ...(plans ? { plans } : {}) });
  if (typeof a.step === 'string') return a.run(CLOCK_COMMANDS[a.step], { ...both, ...day });
  const { group, placeId, makes, place, turns, way, hexTables, method, opens, ask } = a.step.moveOn;
  const ground = hexTables && a.expedition ? { expeditionId: a.expedition.id, terrainId: hexTables.terrainId } : null;
  return a.run(moveOn, { ...both, group, placeId, makes, place, turns, way, method: method?.id ?? null, opens: opens ? { route: opens.route, label: opens.label } : null, ask, ground });
}

/** What the camps' night gives, as the command sends it. */
const campsGive = async ({ handedIn }: StepAdvance, camps: readonly CampClosing[]) => {
  const results = await handedIn.campMorning(camps).catch(() => null);
  return results ? ok(nightResultsSent(results)) : fromError<Json>({ message: handedIn.campUnread });
};

/** What the morning brought each group: the day's points, what went unused, an arrival or what's owed. */
async function wordsOfDays(a: StepAdvance, expedition: Expedition, morning: TravelMorning, days: readonly TravelDayStart[]): Promise<string[]> {
  const started = await loadTravelGroups(a.db, a.campaignId, expedition.id);
  return days.flatMap((d) => {
    const before = morning.rows.get(d.group);
    const after = started?.get(d.group);
    return before && after && after.day === d.day ? [morning.words(a.scene.groups.length > 1 ? groupName(d.group) : 'the party', d.day, before, after)] : [];
  });
}

/** The lines of a move's encounter check (dec-4 piece d), the moving group's alone, at the time the move lands. */
function moveChecks(a: StepAdvance, { group, standing, throughCheck, intoNone, hexTables }: MoveOnStep, at: number, expedition: Expedition): CardLine[] {
  // Into a place whose "none" is in force the move asks for no check (dg-4); a crossing's own check still rolls.
  if (intoNone && !throughCheck) return [];
  const first = a.checkEngine(at);
  if (!first) return [];
  const read = standing ? { ...first, situation: { ...first.situation, ...standing } } : first;
  const here = enteringHex(read, hexTables);
  // The move's own check by name, with the passing place's chance and table (frame 13: "Encounter check, with the
  // breakwater’s chance").
  const passing = (check: Check): Running => {
    const own = checkNow(here).prompts.find((p) => p.kind === 'check');
    return { ...here, situation: { ...here.situation, locationCheck: { ...check, name: own?.name ?? check.name }, locationCheckOnMove: false } };
  };
  const engine = throughCheck ? passing(throughCheck) : here;
  const { mode, units } = a.scene;
  return perGroup(checkNowLines(checkNow(engine), { info: a.scheduleInfo, mode, units, startedAt: expedition.startedAt }), a.groupNumbers, new Set(a.groupNumbers.filter((n) => n !== group)));
}
