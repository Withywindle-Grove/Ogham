// The one hook a screen reads the campaign store through (perf P2, #725; docs/specs/performance-store.md, The store):
// React's useSyncExternalStore over src/core/campaignStore.ts. No new dependency (hard rule 9).
import { useCallback, useSyncExternalStore } from 'react';
import { campaignStore, type ScreenState, type StoreReader } from '../core/campaignStore.ts';
import type { Db } from '../core/supabase.ts';
import { readPlayerTabForPlayers, type PlayerTab } from './playerTabForPlayers.ts';
import { readSceneForPlayers, type PlayersScene } from '../modules/expedition/sceneForPlayers.ts';
import { readPackForPlayers, type PackForPlayers } from '../modules/inventory/packForPlayers.ts';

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
export function useCampaignStore<T>(db: Db, userId: string | null, campaignId: string, screen: string, reader: StoreReader<T>): StoreRead<T> {
  const store = userId === null ? null : campaignStore(db, userId, campaignId);
  const subscribe = useCallback((told: () => void) => (store ? store.subscribe(screen, reader, told) : () => undefined), [store, screen, reader]);
  const snapshot = useCallback(() => (store ? store.snapshot<T>(screen) : NOT_READ), [store, screen]);
  const state = useSyncExternalStore(store ? subscribe : nothing, store ? snapshot : notRead, store ? snapshot : notRead);
  const retry = useCallback(() => store?.refresh(screen), [store, screen]);
  return { ...state, retry: store ? retry : noRetry };
}

/**
 * The players' Scene (public.scene_for_players) from the store of `userId`: the signed-in player, reading their own
 * Scene (perf P2). Null: not on the store (the GM, the GM's view as a player, ⚑ 17), and nothing is read.
 */
export function usePlayersScene(db: Db, userId: string | null, campaignId: string): StoreRead<PlayersScene> {
  return useCampaignStore(db, userId, campaignId, 'scene_for_players', readSceneForPlayers);
}

/**
 * The Player tab's own parts (public.player_tab_for_players) from the store of `userId`: the signed-in player, on their
 * own Player tab (perf P4, #728). What the Scene's read already holds is taken from `usePlayersScene`. Null: not on the
 * store (the GM, the GM's view as a player, ⚑ 17; another tab), and nothing is read.
 */
export function usePlayerTab(db: Db, userId: string | null, campaignId: string): StoreRead<PlayerTab> {
  return useCampaignStore(db, userId, campaignId, 'player_tab_for_players', readPlayerTabForPlayers);
}

/**
 * The Pack tab's own parts (public.pack_for_players) from the store of `userId`: the signed-in player, on their own Pack
 * tab (perf P5, #729): the Carrying treasure switches and each purse's coin. What the Scene's read already holds (the
 * lines, the carriers, the play row, what is new, the people, the clock) is taken from `usePlayersScene`. Null: not on
 * the store (the GM, the GM's view as a player, ⚑ 17; another tab), and nothing is read.
 */
export function usePack(db: Db, userId: string | null, campaignId: string): StoreRead<PackForPlayers> {
  return useCampaignStore(db, userId, campaignId, 'pack_for_players', readPackForPlayers);
}
