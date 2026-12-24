// The Undo of a step (docs/specs/scene-advance.md, SA3; ap6-4): this GM's newest move of the clock goes back, or the one
// the caller names (a roll back, rollBack.ts, #1682), then the travel days that started after it. The rules moved here unchanged from the Scene screen (`src/app/SceneTime.tsx`),
// which runs each Undo its own way (its queue, its redraws) and shows the toast. Each call takes back one move, so a
// caller may call it once a move, one after the other. No React state, nothing drawn. What the caller chains after it
// (the season set for the step) runs only on `undone`: then alone did the clock go back.
import type { CommandResult } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { dayStartsAfter, latestClockMove, type DayStart } from './play.ts';

/** One `event.undo` for the caller to run: the clock's move, or a travel day (whoever started it). */
export interface StepUndo {
  part: 'clock' | 'day';
  input: { campaignId: string; eventId: string; authorUserId: string | null };
}

export interface ClockUndo {
  db: Db;
  campaignId: string;
  userId: string;
  /** The expedition under way, whose groups' travel days go back; null: none. */
  expeditionId: string | null;
  /** Whether several groups are in play: a travel day that stays then names its group. */
  split: boolean;
  /** The move to take back, whoever made it (a roll back); left out: this GM's newest. */
  move?: { eventId: string; authorUserId: string | null };
  run: (undo: StepUndo) => Promise<CommandResult<unknown>>;
}

/** What came of it. `words`: what the GM reads; null when there is nothing to say (the clock going back says itself, 92-T). */
export type ClockUndone =
  | { result: 'nothing'; words: string }
  | { result: 'refused'; words: string }
  | {
      result: 'undone';
      /** The clock move taken back (its log line). */
      move: string;
      /** The travel days taken back, in the order they went. */
      days: DayStart[];
      /** The travel day that could not go back, or 'unread' when the days could not be read; null: none stays. */
      stays: DayStart | 'unread' | null;
      words: string | null;
    };

/**
 * Takes back this GM's newest move of the clock (or `move`), then the travel days started after it, newest first; the first day
 * that can't go back ends it. A day the move itself started (the same request, fix F86/F87) goes back with the move;
 * these are the ones the travel card started, each in its own request, so the day before comes back as it was (its
 * forced march too; gate walk, finding 1a). Only the days the groups were moved on to: a first day (a new expedition, a
 * group split off since) stays.
 */
export async function undoClockMove({ db, campaignId, userId, expeditionId, split, move: named, run }: ClockUndo): Promise<ClockUndone> {
  const move = named?.eventId ?? (await latestClockMove(db, campaignId, userId));
  if (!move) return { result: 'nothing', words: "Nothing to undo: the clock hasn't moved since it was last put back." };
  const starts = expeditionId ? await dayStartsAfter(db, campaignId, expeditionId, move) : [];
  // The clock goes back first, so the travel card never sees its day behind the clock and starts it again.
  const clock = await run({ part: 'clock', input: { campaignId, eventId: move, authorUserId: named ? named.authorUserId : userId } });
  if (!clock.ok) return { result: 'refused', words: clock.message };
  if (!starts) return { result: 'undone', move, days: [], stays: 'unread', words: "Put the clock back, but the day's travel stays: the travel days couldn't be read" };
  const days: DayStart[] = [];
  for (const start of starts) {
    const day = await run({ part: 'day', input: { campaignId, eventId: start.eventId, authorUserId: null } });
    if (!day.ok) return { result: 'undone', move, days, stays: start, words: `Put the clock back, but ${split ? `Group ${start.group}'s` : "the party's"} travel stays: ${day.message}` };
    days.push(start);
  }
  return { result: 'undone', move, days, stays: null, words: null };
}
