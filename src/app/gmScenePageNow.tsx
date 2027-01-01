// What the GM's Scene page takes from the time strip, and the place it gives the strip back (scene-build SB2, #1669).
// The strip (SceneTime) says the weather, the step's words and the checks that are due; the page's tiles draw them and
// act through the strip's mover (sceneMove.tsx). While the page stands, the strip draws no button a tile has, and what
// moves a town's time on goes into the page's slot under the place's card. As sceneMove.tsx: without the provider (a
// test with the strip or the page alone) nothing is shared, and the strip keeps its own row.
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { DayTime, SettlementCheck } from '../modules/expedition/betweenAdventures.ts';
import type { TimeUnits } from '../modules/expedition/clock.ts';
import type { DawnAndDusk } from '../modules/expedition/dawnAndDusk.ts';
import type { RuleSwitch } from '../modules/expedition/placeRules.ts';
import type { Fact } from '../modules/expedition/sceneTop.ts';
import type { TerrainKey } from '../modules/expedition/tables.ts';
import type { TownRoll } from '../modules/expedition/townChecks.ts';
import type { WayOfExploring } from '../modules/expedition/wayOfExploring.ts';
import { urgencyOf } from '../modules/expedition/waitingModel.ts';
import { useWaitingPopUps, useWaitingState } from './sceneWaiting.tsx';

export interface GmSceneNow {
  /** The Weather fact; null in a campaign with no weather rules, else `NO_WEATHER` where there is none to say. */
  weather: Fact | null;
  /** The groups in darkness: their circles in the marching order are said with "no light" (#2357). */
  dark: readonly number[];
  /** After Next turn, the groups whose lit lights wait for the move's read: their marching order says "waiting" (#2357). */
  lightsWait: readonly number[];
  /** The expedition's next step in its mode's words ("Next turn"); null with none for the Move on tile to take. */
  step: string | null;
  /** The keys of the encounter checks due, none while encounters are off where the party is. */
  checks: readonly string[];
  /** While no session runs, what the Move on tile does instead (97-G40): start the first one, or resume. */
  session: 'start' | 'resume' | null;
  /** What the Encounter tile's sheet opens on. */
  encounter: EncounterNow;
  /** The groups whose night is open (SB26, #1805): what moves such a group, or changes who is in it, waits. */
  nights: readonly number[];
  /** Start expedition can open now: the ⋯ menu has its row, and a town's page its ways in (#2254). */
  depart: boolean;
  /** What a town's page works its encounter checks out from (#2277; TownEncounter.tsx); null while no such page stands. */
  town: TownNow | null;
}

/** The setting's checks of a town, the rolls that stand, and the clock with the GM's own hours. */
export interface TownNow {
  /** The campaign's place of the town each group is in. */
  here: readonly (readonly [group: number, townId: string])[];
  checks: readonly SettlementCheck[];
  time: DayTime;
  rolls: readonly TownRoll[];
  switches: readonly RuleSwitch[];
  now: number;
  hours: DawnAndDusk;
  units: TimeUnits;
}

/** The Encounter tile's Table tab, as the strip works it out (#1678; page 97, frame 97-G11). */
export interface EncounterNow {
  /** The ids of the tables to offer, the likely one first. */
  tables: readonly string[];
  /** Those the setting rules don't have, by id. */
  missing: readonly string[];
  /** The place lies in two regions and no table leads (#2434): the GM picks one before any row shows. */
  tie: boolean;
  /** Of `missing`, those a place in two regions names: said under the tables that are here (#2434). */
  missingRegion: readonly string[];
  /** Whether the place names another region's table (#2434): still being read, or couldn't be read; null: known. */
  regions: 'reading' | 'unread' | null;
  /** The column picked to start; null for the first. */
  column: string | null;
  /** Where the party is, for a row that opens a table by terrain. */
  ground: TerrainKey | null;
  /** The check in force: "1 in 6, on every move." and its die; null with none, or with encounters off. */
  check: { words: string; die: string | null } | null;
}

/** What the page says of the group shown, for the ⋯ menu's Exploration row (#1680; page 97, 97-G46). */
export interface ExploringNow {
  /** The campaign's place the group is at; null at none. */
  placeId: string | null;
  /** Null with no expedition under way. */
  way: WayOfExploring | null;
  /** The group's place has the open sky now, by the GM's mark, the pack's or its way (#2432); null where the way is. */
  outdoors: boolean | null;
  /** "Group 2" when the party is split, else null. */
  groupLabel: string | null;
  /** The expedition under way; null with none. */
  expeditionId: string | null;
  /** The group's place is a settlement or stands in one; null while its pack isn't read. */
  settlement: boolean | null;
}

interface Shared {
  now: GmSceneNow | null;
  setNow: (now: GmSceneNow | null) => void;
  /** Null while the page, or the group's way, isn't read. */
  exploring: ExploringNow | null;
  setExploring: (now: ExploringNow | null) => void;
  /** The Exploration row was tapped: its pop-up is open (Exploration.tsx). */
  exploringOpen: boolean;
  setExploringOpen: (open: boolean) => void;
  /** The page stands, its loading too, so nothing shows in the band first and then moves. */
  stands: boolean;
  setStands: (on: boolean) => void;
  /** The group whose page shows; null before the page has drawn one. */
  group: number | null;
  setGroup: (group: number | null) => void;
  /** The page's own Encounter tap, for the night's (#1805); nothing while no page stands. */
  openEncounter: () => void;
  setOpenEncounter: (open: (() => void) | null) => void;
  timeSlot: HTMLElement | null;
  setTimeSlot: (el: HTMLElement | null) => void;
  /** Opens the page's Split party, for the ⋯ menu's row (97-G2); null while there is no one to split, or the party is split. */
  split: (() => void) | null;
  setSplit: (open: (() => void) | null) => void;
  /** The page draws the two town switches (Safety and encounters), so the ⋯ menu leaves them out. */
  switches: boolean;
  setSwitches: (on: boolean) => void;
}

const PageContext = createContext<Shared | null>(null);

export function GmScenePageProvider({ children }: { children: ReactNode }) {
  const [now, setNow] = useState<GmSceneNow | null>(null);
  const [exploring, setExploring] = useState<ExploringNow | null>(null);
  const [exploringOpen, setExploringOpen] = useState(false);
  const [stands, setStands] = useState(false);
  const [group, setGroup] = useState<number | null>(null);
  const [timeSlot, setTimeSlot] = useState<HTMLElement | null>(null);
  const [split, setSplitNow] = useState<(() => void) | null>(null);
  const [switches, setSwitches] = useState(false);
  const setSplit = useCallback((open: (() => void) | null) => setSplitNow(() => open), []);
  const encounterTap = useRef<(() => void) | null>(null);
  const openEncounter = useCallback(() => encounterTap.current?.(), []);
  const setOpenEncounter = useCallback((open: (() => void) | null) => {
    encounterTap.current = open;
  }, []);
  const shared = useMemo(
    () => ({ now, setNow, exploring, setExploring, exploringOpen, setExploringOpen, stands, setStands, group, setGroup, openEncounter, setOpenEncounter, timeSlot, setTimeSlot, split, setSplit, switches, setSwitches }),
    [now, exploring, exploringOpen, stands, group, openEncounter, setOpenEncounter, timeSlot, split, setSplit, switches],
  );
  return <PageContext.Provider value={shared}>{children}</PageContext.Provider>;
}

/** The page's side and the strip's: what is shared now; null without the provider. */
export function useGmScenePage(): Omit<Shared, 'setNow' | 'setExploring' | 'setStands' | 'setGroup' | 'setSplit' | 'setSwitches'> | null {
  return useContext(PageContext);
}

/** The strip's offer. It is built afresh each render, so its words (one JSON key) decide whether it changed. */
export function GmSceneNowOffer({ now }: { now: GmSceneNow | null }): null {
  const setNow = useContext(PageContext)?.setNow;
  const key = JSON.stringify(now);
  useEffect(() => setNow?.(JSON.parse(key) as GmSceneNow | null), [setNow, key]);
  useEffect(() => (setNow ? () => setNow(null) : undefined), [setNow]);
  return null;
}

/** The page's offer to the ⋯ menu's Exploration row (#1680), as the strip's above. */
export function ExploringOffer({ now }: { now: ExploringNow | null }): null {
  const setExploring = useContext(PageContext)?.setExploring;
  const key = JSON.stringify(now);
  useEffect(() => setExploring?.(JSON.parse(key) as ExploringNow | null), [setExploring, key]);
  useEffect(() => (setExploring ? () => setExploring(null) : undefined), [setExploring]);
  return null;
}

/** The page's side: it stands, from its first draw. */
export function useGmScenePageStands(on: boolean): void {
  const setStands = useContext(PageContext)?.setStands;
  useLayoutEffect(() => {
    if (!setStands || !on) return;
    setStands(true);
    return () => setStands(false);
  }, [setStands, on]);
}

/** The page's side: it draws the town switches now. */
export function useGmTownSwitchesShown(on: boolean): void {
  const setSwitches = useContext(PageContext)?.setSwitches;
  useLayoutEffect(() => {
    if (!setSwitches || !on) return;
    setSwitches(true);
    return () => setSwitches(false);
  }, [setSwitches, on]);
}

/** The page's side: Split party for the ⋯ menu's row while there is a party to split (`open`: one function, kept). True where a menu can take it. */
export function useOfferSplit(open: (() => void) | null): boolean {
  const setSplit = useContext(PageContext)?.setSplit;
  useEffect(() => {
    if (!setSplit || !open) return;
    setSplit(open);
    return () => setSplit(null);
  }, [setSplit, open]);
  return setSplit !== undefined;
}

/** The page's side: whose page it is, so what the strip says of one group shows on that group's page alone. */
export function useGmScenePageGroup(group: number): void {
  const setGroup = useContext(PageContext)?.setGroup;
  useLayoutEffect(() => {
    setGroup?.(group);
    return () => setGroup?.(null);
  }, [setGroup, group]);
}

/** The page's side: what its Encounter tile's tap does, for a tap elsewhere that means the same. */
export function useGmScenePageEncounter(open: () => void): void {
  const setOpenEncounter = useContext(PageContext)?.setOpenEncounter;
  useLayoutEffect(() => {
    setOpenEncounter?.(open);
    return () => setOpenEncounter?.(null);
  }, [setOpenEncounter, open]);
}

/** The first check due for a group: a split party's checks name their group at the end of their key (`perGroup`, card.ts). */
export function checkDueFor(checks: readonly string[], group: number): string | null {
  return checks.find((key) => !/@group\d+$/.test(key) || key.endsWith(`@group${group}`)) ?? null;
}

/**
 * Opens a check that is due in the Menu bar's pop-up that holds it, Urgent (a check that rolls its table) or Notices: the
 * Encounter tile's tap where the check has no table for its sheet to show. False when none is due for the group.
 */
export function useOpenDueCheck(): (checks: readonly string[], group: number) => boolean {
  const waiting = useWaitingState();
  const setPopup = useWaitingPopUps()?.setPopup;
  return (checks, group) => {
    const id = `card:${checkDueFor(checks, group) ?? ''}`;
    const item = waiting?.items.find((i) => i.id === id);
    if (!waiting || !item) return false;
    waiting.openRow(id);
    setPopup?.(urgencyOf(item.kind) === 'urgent' ? 'urgent' : 'notices');
    return true;
  };
}
