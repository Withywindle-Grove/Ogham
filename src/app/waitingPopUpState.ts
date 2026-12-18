// The pop-ups' side of what waits (notices-for-the-gm, "The provider" and "Off Scene"; nfg-b4): what Notices and the
// urgent "!" count and draw, from what the sources registered with the provider (sceneWaiting.tsx). The players' sources
// are read on every tab; the Scene's register only while Scene is open, and off Scene they stand as stubs: they count,
// and draw no card.
import { useLayoutEffect, useMemo, type RefObject } from 'react';
import { urgencyOf, waitingItems, type WaitingAction, type WaitingItem, type WaitingKind, type WaitingMark, type WaitingSources } from '../modules/expedition/waitingModel.ts';

/** One registered item: the model's input and its kind (a source's item without its card). */
export interface Registered {
  id: string;
  kind: WaitingKind;
  title: string;
  words?: string;
  mark?: WaitingMark;
  actions: readonly WaitingAction[];
  player?: string;
}

/** An item of the two pop-ups: `stub` while its source is off the screen (off Scene): it counts, and draws no card. */
export type PopUpItem = WaitingItem & { stub?: boolean };

/** Which pop-up of the Menu bar is open: Notices (the slow items) or Urgent (the "!"). */
export type WaitingPopUp = 'notices' | 'urgent';

/**
 * The keys of the players' sources: what players send, read on every tab. Every other key is the Scene's, mounted only
 * while Scene is open. `approval` (the Players tab's Waiting for approval) goes to the pop-ups only: the place page's
 * panel never drew it.
 */
export const PLAYERS_KEY = 'players';
export const APPROVAL_KEY = 'approval';
/** "A new version is ready" (AppUpdate.tsx): read on every tab, as the players' sources are; the pop-ups only. */
export const APP_KEY = 'app';
/** The sources read on every tab (not the Scene's). */
const EVERY_TAB = new Set([PLAYERS_KEY, APPROVAL_KEY, APP_KEY]);

/**
 * What the Scene's items were the last time Scene was open: kept by the GM's campaign screen across a sub-screen (the
 * stash, the GM's view of a player). `unknown`: Scene has not been open since the screen opened; `none`: Scene was open
 * with no place page (a town draws its own boxes).
 */
export interface SceneStub {
  state: 'unknown' | 'live' | 'none';
  items: Registered[];
}

export const NO_STUB: SceneStub = { state: 'unknown', items: [] };

/** What a source registered, as the model takes it. */
export function sourcesOf(registered: ReadonlyMap<string, Registered[]>): WaitingSources {
  const all = [...registered.values()].flat();
  const of = (kind: WaitingKind) => all.filter((i) => i.kind === kind).map(({ id, title, words, actions, mark, player }) => ({ id, title, ...(words !== undefined ? { words } : {}), ...(mark !== undefined ? { mark } : {}), ...(player !== undefined ? { player } : {}), actions }));
  return {
    expeditionEnd: of('expeditionEnd'),
    encounters: of('encounter'),
    rests: of('rest'),
    lights: of('light'),
    weather: of('weather'),
    reminders: of('reminder'),
    effects: of('decision').map((i) => ({ ...i, decide: true })),
    playerItems: of('playerItem'),
    ways: of('way'),
    apps: of('app'),
  };
}

/** The registered lists whose key passes `keep`, as one map. */
export function keysWhere(registered: ReadonlyMap<string, Registered[]>, keep: (key: string) => boolean): Map<string, Registered[]> {
  return new Map([...registered].filter(([key]) => keep(key)));
}

/**
 * Where the Scene's side stands, tried in order: off Scene, the stub; on Scene with no panel and none coming (a town),
 * none; with a panel and no Scene source in yet, reading (the stub counts meanwhile); else live.
 */
export function sceneSide({ sceneOpen, panelOn, sources }: { sceneOpen: boolean; panelOn: boolean; sources: number }): 'stub' | 'none' | 'reading' | 'live' {
  if (!sceneOpen) return 'stub';
  if (!panelOn) return 'none';
  return sources > 0 ? 'live' : 'reading';
}

/**
 * The pop-ups' items, whether the Scene's side is known, and the ids the open pop-up draws. `hostNow` and `expectedNow` are the newest host and expected, set by a page's own layout effect in the same
 * commit as this one runs (the first render on coming back to Scene), so the stub is never cleared by a stale reading.
 */
export function usePopUpSide({ registered, sceneOpen, panelOn, hostNow, expectedNow, stub, setStub, popup }: {
  registered: ReadonlyMap<string, Registered[]>;
  sceneOpen: boolean;
  panelOn: boolean;
  hostNow: RefObject<string | null>;
  expectedNow: RefObject<boolean>;
  stub: SceneStub;
  setStub: (stub: SceneStub) => void;
  popup: WaitingPopUp | null;
}) {
  const scene = keysWhere(registered, (key) => !EVERY_TAB.has(key));
  const side = sceneSide({ sceneOpen, panelOn, sources: scene.size });
  useLayoutEffect(() => {
    if (!sceneOpen) return;
    const next: SceneStub | null = !(hostNow.current !== null || expectedNow.current) ? { state: 'none', items: [] } : scene.size > 0 ? { state: 'live', items: [...scene.values()].flat() } : null;
    if (next && (next.state !== stub.state || JSON.stringify(next.items) !== JSON.stringify(stub.items))) setStub(next);
  });
  const stubbed = side === 'reading' || (side === 'stub' && stub.state === 'live');
  const all = useMemo<PopUpItem[]>(() => {
    const stubItems = stubbed ? stub.items : [];
    const players = keysWhere(registered, (key) => EVERY_TAB.has(key));
    const sceneItems = side === 'live' ? keysWhere(registered, (key) => !EVERY_TAB.has(key)) : new Map([['stub', stubItems]]);
    const stubIds = new Set(stubItems.map((i) => i.id));
    return waitingItems(sourcesOf(new Map([...players, ...sceneItems]))).map((i) => (stubIds.has(i.id) ? { ...i, stub: true } : i));
  }, [registered, side, stubbed, stub.items]);
  const popupIds = useMemo<ReadonlySet<string>>(() => {
    if (!popup) return new Set();
    return new Set(all.filter((i) => !i.stub && urgencyOf(i.kind) === (popup === 'urgent' ? 'urgent' : 'slow')).map((i) => i.id));
  }, [all, popup]);
  return { all, settled: side !== 'reading', popupIds };
}
