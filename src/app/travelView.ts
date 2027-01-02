// What the travel card needs around the groups (M5b step 1; docs/05 "Movement"): the day-by-day mode under way with
// its travel budget (wildPack.ts), today's weather tags (the rolled weather's, A11), each group's travel row and Lost
// (travelPlay.ts, as the reader may read them), each group's travellers with their speeds (the slowest sets the
// pace: the load tier's movement, as the database keeps it in carrier_loads), and which day of the expedition it
// is. Null when the expedition isn't under way in a day-by-day mode with a budget. Pure but for the loads.
import { TRAVEL_PLACE_WORDS } from '../core/travelWords.ts';
import type { Json } from '../core/database.types.ts';
import type { Db } from '../core/supabase.ts';
import { calendarStartOf, dateOnClock, elapsedSteps, monthsOf, startIndex } from '../modules/expedition/clock.ts';
import { FALLBACK_MODES, modeById, readExploration, type ExplorationRules, type Mode, type PerStepMovement, type Terrain } from '../modules/expedition/modes.ts';
import { turnDistance } from '../modules/expedition/turnDistance.ts';
import type { Marcher } from '../modules/expedition/marchingPlay.ts';
import { campaignUnits, type SceneState, type TravelDayStart } from '../modules/expedition/play.ts';
import type { TimeUnits } from '../modules/expedition/clock.ts';
import type { Choices } from '../modules/library/options.ts';
import { regionalTablesOfRulesSets } from '../modules/expedition/placeFromPack.ts';
import { readBetweenAdventures } from '../modules/expedition/betweenAdventures.ts';
import { dawnAndDusk } from '../modules/expedition/dawnAndDusk.ts';
import { stepSeconds, weatherNow, type WeatherNow } from '../modules/expedition/procedure.ts';
import type { TravelMorning } from '../modules/expedition/stepAdvance.ts';
import { dayBudget, remaining, unitFor, weatherTagsFor, type Traveller, type WeatherTags } from '../modules/expedition/travel.ts';
import { gettingLostOf, loadLoadTiers, loadLost, loadTravelGroups, type GettingLost, type GroupLost, type TravelGroup } from '../modules/expedition/travelPlay.ts';
import { loadWeather, weatherOfStep, type WeatherRoll } from '../modules/expedition/weatherPlay.ts';
import { loadClockNow, loadPartyLights, type PartyLight } from '../modules/expedition/lightPlay.ts';
import { firstWay, loadTravelWay, type GroupWays } from '../modules/expedition/exploration.ts';
import { wayInTheOpen, wayOfExploring, type WayOfExploring } from '../modules/expedition/wayOfExploring.ts';
import type { Travel } from '../modules/expedition/wildPack.ts';
import type { GroupOf } from '../core/partyGroups.ts';
import { type CampaignSetting, settledChoices } from '../modules/library/settingInPlay.ts';
import type { EncumbranceRules } from '../modules/inventory/encumbrance.ts';
import { loadInventory } from '../modules/inventory/inventory.ts';
import { bandedSpeed, carriedSpeed, loadCountsCoin, speedFromTier, wordLeavesSpeedOpen, type LoadReads } from '../modules/inventory/carriedReading.ts';
import { loadLimitScores } from '../modules/inventory/limitScores.ts';
import { loadPurses } from '../modules/inventory/purse.ts';
import { ownSpeed } from '../modules/library/fills.ts';
import { encumbranceModeOf, type EncumbranceMode } from '../core/campaignSettings.ts';
import { loadTownSwitches } from '../modules/expedition/townPlay.ts';
import { SWITCHES_OFF, type TownSwitches } from '../modules/expedition/townSwitches.ts';
import type { PartyMember } from '../modules/expedition/partyModifiers.ts';
import { partyMemberOf } from './partyMembers.ts';

export interface TravelView {
  expeditionId: string;
  mode: Mode;
  rules: ExplorationRules;
  travel: Travel;
  /** The expedition's day the clock is in (0 its first). */
  day: number;
  /** What the day is counted from (the expedition's start and the mode's step), to read it again before a day starts. */
  dayCount?: { startedAt: number; step: number | null };
  /** Today's weather tags (ids), and the mode's tags by id. */
  weatherTags: string[];
  /**
   * The tags that the travel day's budget counts: those of the weather at the day's start. A new weather at a dawn in the
   * middle of a travel day leaves the day's points as they were (#2464). Absent: today's.
   */
  budgetTags?: string[];
  tags: WeatherTags;
  rows: Map<number, TravelGroup>;
  lost: Map<number, GroupLost>;
  /** Each group's travellers (its characters and hirelings in play) with their speeds. */
  travellers: Map<number, Traveller[]>;
  gettingLost: GettingLost;
  /** The campaign's time units, today's season (null until known) and the optional rules in play (activities, M5b step 3). */
  units: TimeUnits;
  season: string | null;
  choices: Choices;
  /** The GM's town switches (sw-1 … sw-4), for a Move…'s alsoWhen checks with onlyWhen. */
  switches: TownSwitches;
  /** Each group's members with their classes and skills, for the modifiers keyed to the party (ex-2, ga-3). */
  party?: Map<number, PartyMember[]>;
}

/** The terrain of a mode by id (null when the pack has none of that id). */
export const terrainOf = (mode: Pick<Mode, 'terrain'>, id: string | null | undefined): Terrain | null => (id ? (mode.terrain.find((t) => t.id === id) ?? null) : null);

// A traveller's speed from the database's load line is the inventory reading's rule (EN-4); kept here by name.
export { speedFromTier };

/** Whose device reads: the GM's reads every pack, a player's only their own characters'. */
type Viewer = { userId: string; gm: boolean };
const readsPackOf = (m: Pick<Marcher, 'ownerUserId'>, viewer?: Viewer): boolean => !viewer || viewer.gm || m.ownerUserId === viewer.userId;

/**
 * With slot bands (ga-1) the database's tier line doesn't know the two bands, so each speed is worked out here from
 * what the device may read, through the inventory's one reading (`bandedSpeed`): the GM's device reads every pack, a
 * player's only their own characters' (others' coin is hidden from it), the rest stay unknown. Null: not banded.
 */
export function bandSpeedsOf(
  reads: LoadReads,
  rules: EncumbranceRules,
  marchers: readonly Pick<Marcher, 'id' | 'ownerUserId'>[],
  viewer?: Viewer,
): Map<string, number | null> | null {
  if (!rules.slot?.bands) return null;
  const speeds = new Map<string, number | null>();
  for (const m of marchers) {
    speeds.set(m.id, readsPackOf(m, viewer) ? bandedSpeed(rules, reads, m.id) : null);
  }
  return speeds;
}

/** What the loads are read from; the purses and the scores only where the setting counts them (#1872), beside the packs. */
async function loadReads(db: Db, campaignId: string, rules: EncumbranceRules, mode: EncumbranceMode): Promise<LoadReads> {
  const [inventory, purses, scores] = await Promise.all([loadInventory(db, campaignId), loadCountsCoin(rules, mode) ? loadPurses(db, campaignId) : null, loadLimitScores(db, campaignId, rules)]);
  return { lines: inventory?.lines ?? null, purses, scores };
}

/**
 * How each marcher's speed is read: with slot bands, from the packs (`bandSpeedsOf`); else from the word the database
 * keeps of their load. Where that word fits levels of different speeds (two levels with no name, #1020), from the load
 * itself. A player's device reads another's load only where neither coin nor a score counts in it: another's coin is
 * hidden from it. When a read fails no speed is known, as when the words can't be read: the budget takes the slowest
 * known speed, so one left out would give too much.
 */
async function speedsOf(
  db: Db,
  campaignId: string,
  rules: EncumbranceRules,
  mode: EncumbranceMode,
  marchers: readonly Marcher[],
  tiersOf: () => ReadonlyMap<string, string> | Promise<ReadonlyMap<string, string>>,
  viewer?: Viewer,
): Promise<(m: Marcher) => number | null> {
  if (mode === 'slot' && rules.slot?.bands) {
    const banded = bandSpeedsOf(await loadReads(db, campaignId, rules, mode), rules, marchers, viewer);
    return (m) => banded?.get(m.id) ?? null;
  }
  const tiers = await tiersOf();
  const byWord = (m: Marcher) => speedFromTier(rules, mode, tiers.get(m.id) ?? null);
  if (mode !== 'coin' && mode !== 'slot') return byWord;
  const linesAlone = !loadCountsCoin(rules, mode) && !rules.scoreLimit;
  const open = new Set(marchers.filter((m) => !m.archived && (linesAlone || readsPackOf(m, viewer)) && wordLeavesSpeedOpen(rules, mode, tiers.get(m.id) ?? null)).map((m) => m.id));
  if (open.size === 0) return byWord;
  const reads = await loadReads(db, campaignId, rules, mode);
  if (!reads.lines || !reads.scores || (loadCountsCoin(rules, mode) && !reads.purses)) return () => null;
  return (m) => (open.has(m.id) ? carriedSpeed(rules, mode, reads, m.id) : byWord(m));
}

/** Each group's travellers (its characters in play, not archived) with their speeds, as `speed` reads them. */
export function groupTravellers(marchers: readonly Marcher[], members: GroupOf, speed: (m: Marcher) => number | null): Map<number, Traveller[]> {
  const travellers = new Map<number, Traveller[]>();
  for (const m of marchers) {
    if (m.archived) continue;
    const group = members.get(m.id) ?? 1;
    travellers.set(group, [...(travellers.get(group) ?? []), { id: m.id, name: m.name, ownerUserId: m.ownerUserId, speed: speed(m) }]);
  }
  return travellers;
}

/**
 * Each group's travellers for the feet on the GM's dungeon map (DT1; #946): the speed the load gives, as the travel card reads it (the
 * load line, or the slot bands); where the campaign tracks no load, the setting's own speed for everyone (`ownSpeed`,
 * no kindred read). Null speeds stay unknown: the map says so.
 */
export async function loadTurnTravellers(
  db: Db,
  campaignId: string,
  setting: CampaignSetting,
  settings: Record<string, Json | undefined>,
  members: GroupOf,
  marchers: readonly Marcher[],
  viewer?: Viewer,
  /** Each character's load tier, where the Scene's one read holds it (#2301): then not read here. */
  loads?: ReadonlyMap<string, string>,
): Promise<Map<number, Traveller[]>> {
  const mode = encumbranceModeOf(settings);
  if (mode === 'none') {
    const own = ownSpeed(setting.rulesSets, null);
    return groupTravellers(marchers, members, () => own);
  }
  const speed = await speedsOf(db, campaignId, setting.encumbrance, mode, marchers, () => loads ?? loadLoadTiers(db, marchers.map((m) => m.id)), viewer);
  return groupTravellers(marchers, members, speed);
}

/**
 * How far a group goes in a turn, on a player's device (scene-build SB23; #1794). Null where this device may not know
 * the speed of everyone in the group: the slowest sets the pace, and a wrong figure is worse than none. Familiar ground
 * is the GM's mark, which players don't read, so it doesn't count here.
 */
export async function loadPlayersTurnDistance(
  db: Db,
  campaignId: string,
  setting: CampaignSetting,
  settings: Record<string, Json | undefined>,
  members: GroupOf,
  marchers: readonly Marcher[],
  of: { perStep: PerStepMovement; group: number; userId: string },
): Promise<number | null> {
  const here = (await loadTurnTravellers(db, campaignId, setting, settings, members, marchers, { userId: of.userId, gm: false })).get(of.group) ?? [];
  if (here.some((t) => t.speed === null)) return null;
  const distance = turnDistance(of.perStep, here, false);
  return distance?.kind === 'figure' ? distance.distance : null;
}

/** The expedition's day (0 its first) the clock is in at `seconds`. */
export function travelDayAt(seconds: number, startedAt: number, step: number | null | undefined): number {
  return step && step > 0 ? Math.max(0, elapsedSteps(seconds, startedAt, step) - 1) : 0;
}

/**
 * The expedition's day the clock is in now, read again from the database just before a day starts (review of #617):
 * the view reads the clock and the travel rows in separate reads, so right after another device's Undo it can hold
 * the old clock with the new rows. Null when it couldn't be read or the view doesn't say how days count.
 */
export async function travelDayNow(db: Db, campaignId: string, view: Pick<TravelView, 'dayCount'>): Promise<number | null> {
  if (!view.dayCount) return null;
  const seconds = await loadClockNow(db, campaignId);
  return seconds === null ? null : travelDayAt(seconds, view.dayCount.startedAt, view.dayCount.step);
}

export async function loadTravelView(
  db: Db,
  campaignId: string,
  scene: SceneState,
  setting: CampaignSetting,
  settings: Record<string, Json | undefined>,
  members: GroupOf,
  marchers: readonly Marcher[],
  /** `way`: the GM's, how the first group explores its place as his Scene's read says it (#1680; `wayInTheOpen`); a player's is read here. */
  viewer?: { userId: string; gm: boolean; way?: WayOfExploring | null },
  /**
   * A player's own Scene on the campaign store (perf P3a): the expedition's travel rows, lost groups, weather, load tiers
   * and town switches as read there, so none of them is read here. The pack bands' inventory is still read here.
   * `exploring` and `skies`: each group's way, and the way as the weather goes by it; absent, the expedition's method says it.
   */
  stored?: { travel: Map<number, TravelGroup>; lost: Map<number, GroupLost>; weather: readonly WeatherRoll[]; loads: ReadonlyMap<string, string>; switches: TownSwitches; exploring?: GroupWays; skies?: GroupWays },
): Promise<TravelView | null> {
  const { expedition, clock } = scene;
  if (!expedition || !clock) return null;
  const rulesSets = setting.rulesSets;
  const exploration = readExploration(rulesSets);
  const mode = modeById(exploration.modes, expedition.mode) ?? modeById(FALLBACK_MODES, expedition.mode) ?? null;
  if (!mode || mode.pace !== 'day' || !mode.wild.travel) return null;
  const units = campaignUnits(settings, rulesSets);
  const step = stepSeconds(mode, units);
  // elapsedSteps counts from 1 ("day 1"); the rows count from 0.
  const day = travelDayAt(clock.seconds, expedition.startedAt, step);
  const months = monthsOf(setting.calendar);
  const start = startIndex(months, calendarStartOf(settings.calendarStart) ?? calendarStartOf(setting.calendar?.defaultStart));
  const date = start ? dateOnClock(months, start, clock.seconds, 0, units) : null;
  // The weather is one for the whole party: the first group's way.
  const known = stored ? wayInTheOpen(firstWay(stored.exploring), firstWay(stored.skies ?? stored.exploring)) : viewer?.gm ? viewer.way : viewer ? await loadTravelWay(db, campaignId) : null;
  const way = wayOfExploring({ chain: [], known: known ?? null, method: mode });
  const choices = settledChoices(setting);
  const hours = dawnAndDusk(settings, readBetweenAdventures(rulesSets, choices).time, units);
  const weatherAt = (at: number) => weatherNow({ rules: exploration, mode, way, units, hours, startedAt: expedition.startedAt, now: at, situation: { choices, season: date?.season ?? null } });
  const now = weatherAt(clock.seconds);
  // The budget's weather, where a dawn has passed since the travel day began; on another beat than a day, as today's.
  const begun = now?.daily && step ? weatherAt(expedition.startedAt + day * step) : now;
  const earlier = now && begun && begun.period !== now.period ? begun : null;
  const ids = marchers.map((m) => m.id);
  const rolledFor = (step: WeatherNow) => weatherOfStep(stored?.weather ?? [], step);
  const [rows, lost, weather, loads, switches, atStart] = stored
    ? [stored.travel, stored.lost, now && rolledFor(now), new Map([...stored.loads].filter(([id]) => ids.includes(id))), stored.switches, earlier === null ? null : rolledFor(earlier)]
    : await Promise.all([
        loadTravelGroups(db, campaignId, expedition.id),
        loadLost(db, campaignId, expedition.id),
        now ? loadWeather(db, campaignId, now) : Promise.resolve(null),
        loadLoadTiers(db, ids),
        loadTownSwitches(db, campaignId),
        earlier === null ? Promise.resolve(null) : loadWeather(db, campaignId, earlier),
      ]);
  if (!rows || !lost || weather === undefined || atStart === undefined) return null;
  const travellers = groupTravellers(marchers, members, await speedsOf(db, campaignId, setting.encumbrance, encumbranceModeOf(settings), marchers, () => loads, viewer));
  const party = new Map<number, PartyMember[]>();
  for (const m of marchers) {
    if (m.archived) continue;
    const group = members.get(m.id) ?? 1;
    party.set(group, [...(party.get(group) ?? []), partyMemberOf(setting, m)]);
  }
  return {
    expeditionId: expedition.id,
    mode,
    rules: exploration,
    travel: mode.wild.travel,
    day,
    dayCount: { startedAt: expedition.startedAt, step },
    weatherTags: weather?.tags ?? [],
    budgetTags: (earlier === null ? weather : atStart)?.tags ?? [],
    tags: weatherTagsFor(mode, exploration, way),
    rows,
    lost,
    travellers,
    gettingLost: gettingLostOf(settings),
    units,
    season: date?.season ?? null,
    choices: settledChoices(setting),
    switches: switches ?? SWITCHES_OFF,
    party,
  };
}

/**
 * A group's budget for the day the view is in, as a day starts with it (no forced march yet): the travellers' speeds,
 * the pace and the GM's number kept from the day before, and the day's weather. One sum for the two places a day
 * starts: with the clock's move (the strip, below) and the travel card's own start (a first day, and the fallback).
 */
export function dayStartFor(view: Pick<TravelView, 'travel' | 'tags' | 'weatherTags' | 'budgetTags' | 'rows' | 'travellers' | 'day'>, group: number): TravelDayStart {
  const row = view.rows.get(group) ?? null;
  const pace = row?.pace ?? 'foot';
  const gmPerDay = row?.gmPerDay ?? null;
  const total = dayBudget(view.travel, view.tags, { travellers: view.travellers.get(group) ?? [], pace, weatherTags: view.budgetTags ?? view.weatherTags, forced: 0, gmPerDay }).total;
  return { group, day: view.day, total, pace, gmPerDay };
}

/**
 * The travel days a move of the clock starts (fix F86/F87): one for each group whose row is on an earlier day than
 * the view's (the view read at the time the move reaches). A group with no row yet (its first day) isn't listed: the
 * travel card makes it, and Undo of a move never takes a first day back (review of #617).
 */
export function travelDayStarts(view: Pick<TravelView, 'travel' | 'tags' | 'weatherTags' | 'budgetTags' | 'rows' | 'travellers' | 'day'>): TravelDayStart[] {
  return [...view.rows.values()].filter((row) => row.day < view.day).map((row) => dayStartFor(view, row.group)).sort((a, b) => a.group - b.group);
}

/**
 * What a started day says in its toast: "Day 3, Leagues 12, 2 unused leagues lost, the party arrived at Black Mere"
 * (or "… 4 more owed for Black Mere"). `before` is the row as the day before left it, `after` as the day starts.
 */
export function dayStartWords(travel: Pick<Travel, 'name' | 'unit'>, who: string, day: number, before: TravelGroup, after: TravelGroup): string {
  const unused = remaining(before);
  const parts = [`Day ${day + 1}, ${travel.name} ${after.total}`];
  if (unused > 0) parts.push(`${unused} unused ${unitFor(unused, travel.unit)} lost`);
  // fm-1: a place not yet shown to the players has no name for them (TRAVEL_PLACE_WORDS says so plainly).
  if (before.pending && !after.pending) parts.push(`${who} ${TRAVEL_PLACE_WORDS.arrived(before.pending.placeName || null)}`);
  else if (after.pending) parts.push(TRAVEL_PLACE_WORDS.owed(after.pending.owed, after.pending.placeName || null));
  return parts.join(', ');
}

/**
 * The GM's view where the party explores its place as a Dungeon (SB1; #1680): the day's weather does not count, as on a
 * player's device, whose read already knows the way. His read takes the expedition's method's way. `way`: `wayInTheOpen`'s.
 */
export function travelAsExplored(view: TravelView, way: WayOfExploring | null): TravelView {
  return way === 'dungeon' ? { ...view, tags: weatherTagsFor(view.mode, view.rules, way), weatherTags: [], budgetTags: [] } : view;
}

/**
 * What a step of time asks of the groups' travel (`advanceStep`): in a day-by-day mode the view at the time reached, its
 * days and words; in a mode whose turn has a distance, each group's speeds and lights (#1792) and the regional tables
 * (#2085), and no days.
 */
export async function loadTravelMorning(...at: Parameters<typeof loadTravelView>): Promise<TravelMorning | null> {
  const view = await loadTravelView(...at);
  if (view) return { rows: view.rows, starts: () => travelDayStarts(view), words: (...said) => dayStartWords(view.travel, ...said) };
  const [db, campaignId, scene, setting, settings, members, marchers, viewer] = at;
  const mode = scene.expedition && modeById(readExploration(setting.rulesSets).modes, scene.expedition.mode);
  if (mode?.pace !== 'turn') return null;
  const [travellers, lights] = await Promise.all([loadTurnTravellers(db, campaignId, setting, settings, members, marchers, viewer), loadPartyLights(db, campaignId)]);
  return lights && { rows: new Map(), starts: () => [], words: () => '', turn: { travellers, radii: lightRadii(setting, lights, members), regionalTables: regionalTablesOfRulesSets(setting) } };
}

/** The radius text of each lit light, by the group that carries it. */
export function lightRadii(setting: Pick<CampaignSetting, 'all'> | null, lights: readonly PartyLight[], members: GroupOf | null): Map<number, (string | null)[]> {
  const types = new Map((setting?.all ?? []).filter((e) => e.kind === 'lightType').map((e) => [e.packEntryId, e.data]));
  const radii = new Map<number, (string | null)[]>();
  for (const light of lights) {
    const group = members?.get(light.id) ?? 1;
    const radius = light.typeId ? types.get(light.typeId)?.radius : undefined;
    radii.set(group, [...(radii.get(group) ?? []), typeof radius === 'string' || typeof radius === 'number' ? String(radius) : null]);
  }
  return radii;
}
