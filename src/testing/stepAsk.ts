// One step of time asked of the expedition module on the stand-in database (#1640, SA2 of docs/specs/scene-advance.md):
// the Scene's state read from the database as the GM's screen reads it, and handed to `advanceStep` with no screen.
// Worlds: stepWorlds.ts. It keeps the card and the night asked from one step to the next, as the Scene does.
import { createAppRegistry } from '../app/commandRegistry.ts';
import { campInfo } from '../app/campView.ts';
import { loadCampaignSetting } from '../app/campaignSetting.ts';
import { countTreasureOnArrival } from '../app/partyXpFeed.ts';
import { loadTravelMorning } from '../app/travelView.ts';
import { runCommand, type CommandResult } from '../core/commands.ts';
import { groupsOf } from '../core/partyGroups.ts';
import { undoChange } from '../core/undo.ts';
import { addCheckNow, mergeCard, type CardLine } from '../modules/expedition/card.ts';
import { loadOpenCamps } from '../modules/expedition/campPlay.ts';
import type { ClockUndone } from '../modules/expedition/clockUndo.ts';
import { loadPartyLights } from '../modules/expedition/lightPlay.ts';
import { loadMarchers } from '../modules/expedition/marchingPlay.ts';
import { modeById, readExploration } from '../modules/expedition/modes.ts';
import type { NightAsked } from '../modules/expedition/nightCheck.ts';
import { advanceLabel, campaignUnits, expeditionLine, loadScene, stepOfLine } from '../modules/expedition/play.ts';
import { advanceBy, nextStep, stepSeconds, type Expedition as Running } from '../modules/expedition/procedure.ts';
import { loadReminders } from '../modules/expedition/reminderPlay.ts';
import { reminderSchedules } from '../modules/expedition/reminders.ts';
import { forcedRestGroups, restFlows } from '../modules/expedition/restFlow.ts';
import { loadRests, restNow } from '../modules/expedition/statusPlay.ts';
import { advanceStep, type StepAdvance, type StepAdvanced, type StepAsked, type StepUndoChain } from '../modules/expedition/stepAdvance.ts';
import { loadTownSwitches } from '../modules/expedition/townPlay.ts';
import { loadTravelGroups } from '../modules/expedition/travelPlay.ts';
import type { Json } from '../core/database.types.ts';
import type { FakeWorld } from './fakeDb.ts';
import type { StepTable } from './stepWorlds.ts';

/** How many of a unit the step takes; none: the mode's own step. */
export interface Asked {
  step?: StepAsked;
  by?: { value: number; unit: string };
  title?: string;
  /** The season's id just picked for the step, and the words of the start saved for it. */
  season?: { id: string; words: string };
  over?: Partial<StepAdvance>;
}

/** What one step gave back, and what it did in order: "say …" (the words at the tap), "send …", "saved …", "refused …". */
export interface Stepped {
  got: StepAdvanced;
  did: string[];
  /** The Undo given with the words at the tap; null: nothing was sent. */
  early: StepUndoChain | null;
}

export interface StepAsker {
  ask: (asked?: Asked) => Promise<Stepped>;
  /** The state a step asks with, unrun (a test runs it itself). */
  asking: (asked?: Asked) => Promise<{ advance: StepAdvance; did: string[]; early: () => StepUndoChain | null }>;
  /** Runs a step's Undo of the clock as the app's own command. */
  undo: (chain: StepUndoChain) => Promise<ClockUndone>;
  /** The card's lines, by name. */
  card: () => string[];
}

export function stepAsker(world: FakeWorld, table: StepTable): StepAsker {
  const registry = createAppRegistry();
  const { db } = world;
  const { campaign: campaignId, user } = table;
  let card: CardLine[] = [];
  let nightAsked: NightAsked | null = null;

  async function asking({ step = 'advance', by, title, season, over }: Asked = {}) {
    world.signInAs(user.id);
    const settings = (world.tables.campaigns.find((c) => c.id === campaignId)!.settings ?? {}) as Record<string, Json | undefined>;
    const setting = (await loadCampaignSetting(db, user.id, campaignId))!;
    const scene = (await loadScene(db, campaignId))!;
    const { clock, expedition } = scene;
    const exploration = readExploration(setting.rulesSets);
    const units = campaignUnits(settings, setting.rulesSets);
    const mode = modeById(exploration.modes, expedition!.mode) ?? null;
    const marchers = (await loadMarchers(db, campaignId))!;
    const members = new Map(world.tables.party_group_members.map((m) => [String(m.actor_id), Number(m.group_number)]));
    const groups = groupsOf(members, marchers.map((m) => m.id));
    const camp = mode ? campInfo({ setting, mode, modes: exploration.modes, units, choices: {}, gm: true }) : null;
    const lights = (await loadPartyLights(db, campaignId)) ?? [];
    const schedules = reminderSchedules((await loadReminders(db, campaignId)) ?? [], units);
    const openCamps = (await loadOpenCamps(db, campaignId, expedition!.id)) ?? [];
    const travelRows = [...((await loadTravelGroups(db, campaignId, expedition!.id))?.values() ?? [])];
    const perStep = mode && stepSeconds(mode, units);
    const rest = restNow(mode, units, expedition!.startedAt, clock!.seconds, perStep);
    const rests = (await loadRests(db, campaignId)) ?? [];
    const flows = rest
      ? restFlows({
          groups: groups.map((g) => ({ number: g.number, members: g.ids })),
          rests,
          startedAt: expedition!.startedAt,
          now: clock!.seconds,
          every: rest.every,
          step: perStep ?? rest.every,
          forcedGroups: forcedRestGroups(travelRows, openCamps.map((c) => c.camp)),
        })
      : [];
    const running: Running | null = mode && {
      rules: exploration,
      mode,
      units,
      startedAt: expedition!.startedAt,
      now: clock!.seconds,
      lights,
      reminders: schedules,
      situation: { choices: {}, season: season?.id ?? null },
    };
    const did: string[] = [];
    let early: StepUndoChain | null = null;
    const advance: StepAdvance = {
      registry,
      db,
      user,
      campaignId,
      run: async (command, input) => {
        did.push(`send ${command.name}`);
        const done = await runCommand(registry, db, user, command, input);
        did.push(done.ok ? `saved ${command.name}` : `refused ${command.name}: ${done.message}`);
        return done.ok ? done.value : null;
      },
      clock,
      expedition,
      scene: {
        units,
        mode,
        morningMode: mode,
        rest,
        // The pack's own condition by its id; a test that needs its stacking or its words hands one in with `over`.
        restCondition: rest?.condition ? { id: rest.condition, name: rest.condition, icon: null, stacks: false, levels: null, defaultRounds: null, note: null } : null,
        flows,
        rests,
        names: (id) => marchers.find((m) => m.id === id)?.name ?? 'someone',
        groups,
        openCamps,
        travelRows,
        camp: { eating: !!camp?.steps.some((s) => s.part === 'eat'), sleeping: !!camp?.steps.some((s) => s.part === 'sleep') },
        nightChecks: new Set((camp?.steps ?? []).flatMap((s) => (s.part === 'night' && s.step?.checkId ? [s.step.checkId] : []))),
        nightAsked,
        switches: await loadTownSwitches(db, campaignId),
      },
      step,
      title: title ?? (mode ? advanceLabel(mode, units) : 'Next step'),
      summary: running && (by ? advanceBy(running, by) : nextStep(running)),
      scheduleInfo: new Map(schedules.map((s) => [s.id, s.info])),
      skippedHooks: [],
      groupNumbers: groups.map((g) => g.number),
      modes: exploration.modes,
      checkEngine: (at) => running && { ...running, now: at },
      card,
      lights,
      compact: false,
      popUps: true,
      heading: (at) => `${mode!.name}, ${stepOfLine(expeditionLine(mode!, expedition!, at, units), mode!.name)}`,
      season: season?.words ?? null,
      handedIn: {
        travelMorning: (at) => loadTravelMorning(db, campaignId, { ...scene, clock: { ...clock!, seconds: at } }, setting, settings, members, marchers, { userId: user.id, gm: true }),
          count: countTreasureOnArrival,
        stepUnread: 'The step is not read yet.',
      },
      sending: (words, undo) => {
        early = undo;
        did.push(words === null ? 'say nothing' : `say ${words}`);
      },
      ...over,
    };
    return { advance, did, early: () => early };
  }

  return {
    asking,
    ask: async (asked) => {
      const { advance, did, early } = await asking(asked);
      const got = await advanceStep(advance);
      if (got.result === 'stopped') {
        nightAsked = got.asked;
        card = addCheckNow(card, got.lines).card;
      }
      if (got.result === 'moved') card = mergeCard(card, got.lines);
      return { got, did, early: early() };
    },
    undo: (chain) => {
      world.signInAs(user.id);
      return chain.clock(({ input }): Promise<CommandResult<unknown>> => runCommand(registry, db, user, undoChange, input));
    },
    card: () => card.map((l) => l.name),
  };
}
