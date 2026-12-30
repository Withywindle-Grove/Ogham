// The GM's timer for the table on a device (scene-build SB19; #1687): what is held of it, with its end by this device's
// clock. useTableTimer.tsx reads it. The players' tile is PlayersTimerTile.tsx; the GM's tile and the Timers sheet,
// gmTimers.tsx and TimersSheet.tsx.
import type { CampaignTimer, RunningTimer } from '../modules/expedition/timers.ts';
import { heldClock, type TimerClock } from '../ui/timerClock.ts';

/** `endsAt` names the timer once it runs, and so what was closed; empty for the moment after this device's own tap. */
export type HeldTimer = RunningTimer & { clock: TimerClock };
export type TableTimer = Omit<CampaignTimer, 'timer'> & { timer: HeldTimer | null };

export const TIMER_WORDS = { name: 'Timer', up: 'Time is up!' } as const;

/** What was read at `at`; `last` is what this device held before it. */
export const holdTimer = ({ timer, ...lengths }: CampaignTimer, at: number, last: TableTimer | null): TableTimer => ({
  ...lengths,
  timer: timer && { ...timer, clock: heldClock(timer, at, last?.timer ?? undefined) },
});
