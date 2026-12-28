// A − or + burst begun on the device copy (⚑ 1 of #886, Francis: "Send it back if it changed"; review of 12 Dec,
// finding 1). A burst sends nothing for two seconds (HP_BURST_MS) and the box keeps its own figure meanwhile, so the
// first answer can land before the burst reaches the queue, whose check then sees a fresh slice and sends it. The box
// marks, at the burst's first tap, whether the copy shows; a fresh figure that is not where the burst started then
// drops the burst unsent, and its toast turns into the stale words, as the queue's check says it.
import { campaignStore } from '../core/campaignStore.ts';
import type { Db } from '../core/supabase.ts';
import { PLAYER_TAB_SLICE, SCENE_SLICE } from './storeSlices.ts';

/** Whether the hit points shown may come from the device copy now (the Player tab's or the Scene's slice shows it). */
export function hpFromCopy(db: Db, userId: string, campaignId: string): boolean {
  const store = campaignStore(db, userId, campaignId);
  return [PLAYER_TAB_SLICE, SCENE_SLICE].some((screen) => store.showsCopy(screen));
}

interface CopyBurst {
  onCopy?: boolean;
  sent?: Promise<boolean>;
  start: number;
  startBonus: number;
  bonusMoved: boolean;
  unread: boolean;
  timer: ReturnType<typeof setTimeout>;
  toastId?: number;
}

/**
 * Whether a burst begun on the copy must go back: a fresh figure came before its send and is not where it started, or
 * the burst moved the bonus hit points and the fresh bonus is not where it started (its send writes what is held: pp-32).
 */
export function changedSince(burst: CopyBurst | null, fresh: number | null, freshBonus: number): burst is CopyBurst {
  if (burst === null || burst.onCopy !== true || burst.sent !== undefined) return false;
  return fresh !== burst.start || (burst.bonusMoved && !burst.unread && freshBonus !== burst.startBonus);
}

/** A tap's toast in its place, or a fresh one (ToastHost's swap). */
interface Swap {
  show: (toast: { text: string; error: boolean }) => unknown;
  turn: (id: number, toast: { text: string; error: boolean }) => void;
}

/** Drops the burst unsent: its timer stops, its toast turns into `text`, the stale words (pst-1). Gives back none. */
export function dropBurst(burst: CopyBurst, swap: Swap, text: string): null {
  clearTimeout(burst.timer);
  const words = { text, error: true };
  if (burst.toastId === undefined) swap.show(words);
  else swap.turn(burst.toastId, words);
  return null;
}
