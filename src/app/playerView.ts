// The GM's view as the player (tfg-1; page 32, M3c to M3k, approved 2026-11-21): whose view the hosted Player screen
// is showing. Present only inside the view, so the Player screen and the parts it hosts can tell the GM's look at a
// character from its player's own screen (the band, the tab memory, what the tabs show by role, pg32-3; the player-only
// pop-ups, pg32-6).
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { isGm, type CurrentUser } from '../core/commands.ts';

/** Where the go-there button ("Go to Waiting for you", "Go to Waiting for approval") opens (pg32-5, pg32-6): at a request, at a sheet change, or at its top. */
export type WaitingTarget = { request: string } | { change: string } | null;

export interface PlayerView {
  /** The character's player's name ("Sam"); null for the GM's own character ("Your view of Ash", pg32-7c). */
  player: string | null;
  /** The character's name ("Wren"). */
  character: string;
  /** The section its way back leads to: "‹ Players", or "‹ Scene" from a circle of the marching order (gms-2). Left out: Players. */
  back?: 'Players' | 'Scene';
  /** The go-there button (pg32-6): leaves the view for Players, Waiting for you open at the request or Waiting for approval at the change. */
  goToWaiting?: (at: WaitingTarget) => void;
  /**
   * The GM's flag (#329; page 56, frame 56-4): "Uses Ash-kin, off in this campaign" at the top of the Player tab, only
   * in the GM's view (a player's own screen has no view, so never shows it: pt-13 stands).
   */
  flag?: ReactNode;
}

export const PlayerViewContext = createContext<PlayerView | null>(null);

/** Whose view the screen shows, or null on a player's own screen. */
export function usePlayerView(): PlayerView | null {
  return useContext(PlayerViewContext);
}

/**
 * Whether this screen shows what the GM sees (hidden figures, secret timers, GM-only lines): the GM, but not inside
 * the view, which shows the player's numbers exactly (pg32-3, X). Only what is shown: the GM's acts in the view still
 * run as his, through `can()`. `inView`: true for a part that shows the GM the truth inside the view too (the Player
 * tab's status rings alone, gms-2).
 */
export function useSeesAsGm(user: CurrentUser, campaignId: string, inView = false): boolean {
  const view = usePlayerView();
  return isGm(user, campaignId) && (inView || view === null);
}

/**
 * Who is looking at a screen part, answered in one place (ap5-10): what it shows, whose acts run, whose characters
 * count as "mine", and whom the campaign store reads for. A screen part touched for any reason reads this instead of
 * its own GM check (docs/12, cs-41).
 */
export interface Viewer {
  /** The screen shows what the GM sees: the GM, but not inside his view as a player (pg32-3); `useSeesAsGm`. */
  seesAsGm: boolean;
  /** Whose acts run: the signed-in user, always. The GM's acts in his view still run as his, through `can()`. */
  actsAs: CurrentUser;
  /**
   * Whose characters count as "mine": the player whose view it is, else the signed-in user. Not the `asPlayer` of a
   * read. In the GM's view a part passes the host's `player` in until the view's context carries the id: the context
   * alone, with no `player`, still answers the GM's own id here.
   */
  readsAs: string;
  /** The user the campaign store reads for: a player on their own screen; null for the GM and inside his view. */
  storeUser: string | null;
}

/**
 * The viewer value. `player` is the user id of the player whose view the GM is looking through, passed by the host as
 * a prop until the view's context carries it (ap5-10: the context's provider is not changed in #1089).
 */
export function useViewer(user: CurrentUser, campaignId: string, player?: string): Viewer {
  const seesAsGm = useSeesAsGm(user, campaignId);
  const inView = usePlayerView() !== null || player !== undefined;
  const storeUser = isGm(user, campaignId) || inView ? null : user.id;
  const readsAs = player ?? user.id;
  return useMemo(() => ({ seesAsGm, actsAs: user, readsAs, storeUser }), [seesAsGm, user, readsAs, storeUser]);
}
