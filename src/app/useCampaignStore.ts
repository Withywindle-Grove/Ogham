// The one hook a screen reads the campaign store through (perf P2, #725; docs/specs/performance-store.md, The store):
// React's useSyncExternalStore over src/core/campaignStore.ts. No new dependency (hard rule 9).
import { useCallback, useSyncExternalStore } from 'react';
import { campaignStore, type ScreenState, type StoreReader } from '../core/campaignStore.ts';
import type { SheetCharacter } from '../core/characterSheet.ts';
import type { Db } from '../core/supabase.ts';
import { useHeldWhileHidden, useTabShown } from '../ui/tabShown.ts';
import { readPlayerTabForPlayers, type PlayerTab } from './playerTabForPlayers.ts';
import { readSceneForPlayers, type PlayersScene } from '../modules/expedition/sceneForPlayers.ts';
import { readPackForPlayers, type PackForPlayers } from '../modules/inventory/packForPlayers.ts';
import { readGmClock, type GmClock } from '../modules/expedition/play.ts';
import { readSceneForGm, type GmScene } from '../modules/expedition/sceneForGm.ts';
import type { MoveOnFrom } from '../modules/expedition/wayStates.ts';
import type { Coins } from '../modules/inventory/purse.ts';
import { registerStoreCopy } from '../core/storeCopy.ts';
import { deviceCopy } from './packCache.ts';
import { registerStorePredictions } from './storePredictions.ts';
import { GM_CLOCK_SLICE, GM_SCENE_SLICE, PACK_SLICE, PLAYER_TAB_SLICE, SCENE_SLICE } from './storeSlices.ts';

// Taps shown at once (perf P7b, #730): the three commands' changes show on the store's slices from the moment a screen
// that reads the store is in the app. Registered here, beside the store's hook, once (P7a ⚑ 1's read is built first).
registerStorePredictions();
// The device copy (DC2, #886; dc-1): every store made from here on starts each slice from what this device saw last
// time, under the pack cache's owner rule. Registered before any screen can make a store, so none misses it.
registerStoreCopy(deviceCopy);

/** Other slices read beside a screen's own, ahead of their screens (SB-4): each slice's name and its one read function. */
type ReadAhead = readonly (readonly [string, StoreReader<unknown>])[];
const NONE_AHEAD: ReadAhead = [];

/**
 * A player's open (SB-4, #882): the Player tab's and the Pack tab's slices are read beside the Scene's, which every
 * player's screen shows first, so none waits for another's answer and a tab's first visit has its content. After the
 * open, ticks read the shown slices only; one not shown reads when it is (campaignStore.ts, readAhead).
 */
const BESIDE_THE_SCENE: ReadAhead = [
  [PLAYER_TAB_SLICE, readPlayerTabForPlayers as StoreReader<unknown>],
  [PACK_SLICE, readPackForPlayers as StoreReader<unknown>],
];

/** A screen's slice, and its Try again. */
export type StoreRead<T> = ScreenState<T> & { retry: () => void };

const NOT_READ: ScreenState<never> = Object.freeze({ status: 'unread', value: null, failed: false });
const nothing = () => () => undefined;
const notRead = () => NOT_READ;
const noRetry = () => undefined;

/**
 * The slice `screen` of the store of this person (`userId`) and campaign, filled by `reader`. With `userId` null the
 * screen is not on the store: nothing is read and the slice stays unread. `reader` must be one function for the
 * screen (a module-level one), as the store keeps the first it is given.
 */
export function useCampaignStore<T>(db: Db, userId: string | null, campaignId: string, screen: string, reader: StoreReader<T>, ahead: ReadAhead = NONE_AHEAD): StoreRead<T> {
  const store = userId === null ? null : campaignStore(db, userId, campaignId);
  // In a tab kept drawn while another shows (SB-5), the part does not show its slice: it keeps its last content, the
  // slice is marked stale on a tick, and it reads when the tab shows again.
  const shown = useTabShown();
  const subscribe = useCallback(
    (told: () => void) => {
      if (!store || !shown) return () => undefined;
      const stop = store.subscribe(screen, reader, told);
      for (const [other, read] of ahead) store.readAhead(other, read);
      return stop;
    },
    [store, shown, screen, reader, ahead],
  );
  const snapshot = useCallback(() => (store ? store.snapshot<T>(screen) : NOT_READ), [store, screen]);
  // Hidden, the last content it showed, though the part draws again (a context it reads changed).
  const state = useHeldWhileHidden(useSyncExternalStore(store ? subscribe : nothing, store ? snapshot : notRead, store ? snapshot : notRead));
  const retry = useCallback(() => store?.refresh(screen), [store, screen]);
  return { ...state, retry: store ? retry : noRetry };
}

const notCatchingUp = () => false;

/**
 * Whether the slice `screen` of this person's store has had a read out for a second while it shows its last content:
 * the "Catching up…" pill's signal (pst-3, P8). Watching it reads nothing; with `userId` null, never.
 */
export function useCatchingUp(db: Db, userId: string | null, campaignId: string, screen: string): boolean {
  const store = userId === null ? null : campaignStore(db, userId, campaignId);
  const subscribe = useCallback((told: () => void) => (store ? store.watchReads(screen, told) : () => undefined), [store, screen]);
  const snapshot = useCallback(() => (store ? store.catchingUp(screen) : false), [store, screen]);
  return useSyncExternalStore(store ? subscribe : nothing, store ? snapshot : notCatchingUp, store ? snapshot : notCatchingUp);
}

const neverUnanswered = () => 0;

/**
 * When the slice `screen`'s newest read got no answer (ms since the epoch; 0: none), each one a new time: so a screen
 * can tell a read that failed while the device was offline from one after it came back (pst-4, P8). Watching it reads
 * nothing; with `userId` null, 0.
 */
export function useNoAnswerAt(db: Db, userId: string | null, campaignId: string, screen: string): number {
  const store = userId === null ? null : campaignStore(db, userId, campaignId);
  const subscribe = useCallback((told: () => void) => (store ? store.watchReads(screen, told) : () => undefined), [store, screen]);
  const snapshot = useCallback(() => (store ? store.noAnswerAt(screen) : 0), [store, screen]);
  return useSyncExternalStore(store ? subscribe : nothing, store ? snapshot : neverUnanswered, store ? snapshot : neverUnanswered);
}

/**
 * The players' Scene (public.scene_for_players) from the store of `userId`: the signed-in player, reading their own
 * Scene (perf P2). Null: not on the store (the GM, the GM's view as a player, ⚑ 17), and nothing is read. The Player
 * tab's and the Pack tab's slices are read ahead beside it, once (SB-4, `BESIDE_THE_SCENE`).
 */
export function usePlayersScene(db: Db, userId: string | null, campaignId: string): StoreRead<PlayersScene> {
  return useCampaignStore(db, userId, campaignId, SCENE_SLICE, readSceneForPlayers, BESIDE_THE_SCENE);
}

/**
 * Whether the players' Scene of `userId`'s store holds content from before: kept while nothing showed it, and not yet
 * read again while shown (a page that must not open on it waits for the next answer). Read once, as a page opens.
 */
export function playersSceneFromBefore(db: Db, userId: string, campaignId: string): boolean {
  return campaignStore(db, userId, campaignId).fromBefore(SCENE_SLICE);
}

/**
 * The Player tab's own parts (public.player_tab_for_players) from the store of `userId`: the signed-in player, on their
 * own Player tab (perf P4, #728). What the Scene's read already holds is taken from `usePlayersScene`. Null: not on the
 * store (the GM, the GM's view as a player, ⚑ 17; another tab), and nothing is read.
 */
export function usePlayerTab(db: Db, userId: string | null, campaignId: string): StoreRead<PlayerTab> {
  return useCampaignStore(db, userId, campaignId, PLAYER_TAB_SLICE, readPlayerTabForPlayers);
}

/**
 * What was just saved of a character's sheet, shown on the Player tab at once (#2778). It stands until a read sent from now
 * on answers: one sent before the save had ended may still hold the old row.
 */
export function showSavedSheet(db: Db, userId: string, campaignId: string, characterId: string, saved: Partial<SheetCharacter>): void {
  const apply = (value: unknown) => {
    const tab = value as PlayerTab;
    const sheet = tab.sheets.get(characterId);
    return sheet ? { ...tab, sheets: new Map(tab.sheets).set(characterId, { ...sheet, ...saved }) } : tab;
  };
  campaignStore(db, userId, campaignId).predict(PLAYER_TAB_SLICE, apply).keep();
}

/**
 * The Pack tab's own parts (public.pack_for_players) from the store of `userId`: the signed-in player, on their own Pack
 * tab (perf P5, #729): the Carrying treasure switches and each purse's coin. What the Scene's read already holds (the
 * lines, the carriers, the play row, what is new, the people, the clock) is taken from `usePlayersScene`. Null: not on
 * the store (the GM, the GM's view as a player, ⚑ 17; another tab), and nothing is read.
 */
export function usePack(db: Db, userId: string | null, campaignId: string): StoreRead<PackForPlayers> {
  return useCampaignStore(db, userId, campaignId, PACK_SLICE, readPackForPlayers);
}

/**
 * A character's coin as the Pack tab's slice holds it now (FB-11, #1399), looked at without showing the slice (nothing
 * is read): the Player tab's Movement weighs it without a read of its own on each tap (perf gate). Null while the slice
 * holds no answer, or holds no purse the reader can see. The slice is read beside the Scene at the open, and again when
 * the Pack tab shows.
 */
export function packSlicePurse(db: Db, userId: string, campaignId: string, actorId: string): Coins | null {
  const state = campaignStore(db, userId, campaignId).snapshot<PackForPlayers>(PACK_SLICE);
  return state.status === 'read' ? (state.value?.purses.get(actorId) ?? null) : null;
}

const noPurse = () => null;

/**
 * `packSlicePurse`, watched (review of PR 1381, finding 2): the screen draws again when the Pack tab's slice answers,
 * though nothing shows the slice (`watchShown`, as `useCatchingUp` watches: no read is sent, the perf gate holds). With `userId`
 * null, null.
 */
export function usePackSlicePurse(db: Db, userId: string | null, campaignId: string, actorId: string): Coins | null {
  const store = userId === null ? null : campaignStore(db, userId, campaignId);
  const subscribe = useCallback((told: () => void) => (store ? store.watchShown(PACK_SLICE, told) : () => undefined), [store]);
  const snapshot = useCallback(() => (userId === null ? null : packSlicePurse(db, userId, campaignId, actorId)), [db, userId, campaignId, actorId]);
  return useSyncExternalStore(store ? subscribe : nothing, store ? snapshot : noPurse, store ? snapshot : noPurse);
}

const readNowhere = () => Infinity;

/**
 * When the older of the two reads that fill a player's Pack tab was sent (the Scene's and the Pack's slices; ms since the
 * epoch): what the tab shows is as old as that (#2687). Watching it reads nothing; with `userId` null, Infinity.
 */
export function usePackReadAt(db: Db, userId: string | null, campaignId: string): number {
  const store = userId === null ? null : campaignStore(db, userId, campaignId);
  const subscribe = useCallback(
    (told: () => void) => {
      const stops = store ? [SCENE_SLICE, PACK_SLICE].map((screen) => store.watchShown(screen, told)) : [];
      return () => stops.forEach((stop) => stop());
    },
    [store],
  );
  const snapshot = useCallback(() => (store ? Math.min(store.readAt(SCENE_SLICE), store.readAt(PACK_SLICE)) : Infinity), [store]);
  return useSyncExternalStore(subscribe, store ? snapshot : readNowhere, store ? snapshot : readNowhere);
}

/**
 * The GM's clock (DC4, #887; dc-3) from the store of `userId`: the GM, on his own Scene, whose heading reads it, so the
 * main advance's new time shows at the tap. Null: not on the store (a player, the GM's view as a player, the compact
 * strip), and nothing is read. The rest of the GM's Scene keeps its own reads.
 */
export function useGmClock(db: Db, userId: string | null, campaignId: string): StoreRead<GmClock> {
  return useCampaignStore(db, userId, campaignId, GM_CLOCK_SLICE, readGmClock);
}

/**
 * The GM's Scene (ST3a, #1200; public.scene_for_gm) from the store of `userId`: the GM, on his own Scene. A change
 * brings one read after the settle. Null: not on the store (a player, the GM's view as a player, the compact strip),
 * and nothing is read. Beside his clock slice, which the heading reads (taps shown at once).
 */
export function useGmScene(db: Db, userId: string | null, campaignId: string): StoreRead<GmScene> {
  return useCampaignStore(db, userId, campaignId, GM_SCENE_SLICE, readSceneForGm);
}

/**
 * Move on's campaign rows as the GM's Scene's slice holds them now (ST3c, #1203), looked at without showing the slice
 * (nothing is read): null while it holds no answer. Move on starts its reads from them, and checks them (FB-3, #1369).
 */
export function gmSceneMoveOnRows(db: Db, userId: string, campaignId: string): MoveOnFrom | null {
  const state = campaignStore(db, userId, campaignId).snapshot<GmScene>(GM_SCENE_SLICE);
  return state.status === 'read' ? (state.value?.place.moveOnFrom ?? null) : null;
}

/**
 * The marks of the GM's Scene's reads (st-11's band hold, on the store): how many reads the store has sent so far, and
 * the number of the newest read of his Scene that answered. Read as the screen draws; each answer draws it again.
 */
export function gmSceneReads(db: Db, userId: string, campaignId: string): { sent: number; answered: number } {
  const store = campaignStore(db, userId, campaignId);
  return { sent: store.readsSent(), answered: store.answeredSeq(GM_SCENE_SLICE) };
}
