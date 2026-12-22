// What the GM's Scene page takes from the time strip, and the place it gives the strip back (scene-build SB2, #1669).
// The strip (SceneTime) says the weather, the step's words and the checks that are due; the page's tiles draw them and
// act through the strip's mover (sceneMove.tsx). While the page stands, the band keeps no button a tile has, and what
// moves a town's time on goes into the page's slot under the place's card. As sceneLight.tsx: without the provider (a
// test with the strip or the page alone) nothing is shared, and the band keeps its own.
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import type { Fact } from '../modules/expedition/sceneTop.ts';
import { urgencyOf } from '../modules/expedition/waitingModel.ts';
import { useWaitingPopUps, useWaitingState } from './sceneWaiting.tsx';

export interface GmSceneNow {
  /** The Weather fact; null where the setting has none, or before a session has run. */
  weather: Fact | null;
  /** The expedition's next step in its mode's words ("Next turn"); null with none for the Move on tile to take. */
  step: string | null;
  /** The keys of the checks waiting on the reminder card. */
  checks: readonly string[];
}

interface Shared {
  now: GmSceneNow | null;
  setNow: (now: GmSceneNow | null) => void;
  /** The page stands, its loading too, so nothing shows in the band first and then moves. */
  stands: boolean;
  setStands: (on: boolean) => void;
  timeSlot: HTMLElement | null;
  setTimeSlot: (el: HTMLElement | null) => void;
}

const PageContext = createContext<Shared | null>(null);

export function GmScenePageProvider({ children }: { children: ReactNode }) {
  const [now, setNow] = useState<GmSceneNow | null>(null);
  const [stands, setStands] = useState(false);
  const [timeSlot, setTimeSlot] = useState<HTMLElement | null>(null);
  const shared = useMemo(() => ({ now, setNow, stands, setStands, timeSlot, setTimeSlot }), [now, stands, timeSlot]);
  return <PageContext.Provider value={shared}>{children}</PageContext.Provider>;
}

/** The page's side and the strip's: what is shared now; null without the provider. */
export function useGmScenePage(): Omit<Shared, 'setNow' | 'setStands'> | null {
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

/** The page's side: it stands, from its first draw. */
export function useGmScenePageStands(on: boolean): void {
  const setStands = useContext(PageContext)?.setStands;
  useLayoutEffect(() => {
    if (!setStands || !on) return;
    setStands(true);
    return () => setStands(false);
  }, [setStands, on]);
}

/** The first check due for a group: a split party's checks name their group at the end of their key (`perGroup`, card.ts). */
export function checkDueFor(checks: readonly string[], group: number): string | null {
  return checks.find((key) => !/@group\d+$/.test(key) || key.endsWith(`@group${group}`)) ?? null;
}

/**
 * The Encounter tile's tap with a check due: opens it in the Menu bar's pop-up that holds it, Urgent (a check that rolls
 * its table) or Notices. False when none is due for the group.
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
