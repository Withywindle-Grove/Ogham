// The table's timer in figures and words (scene-build SB15, SB19, scn-6; #1686): its clock, and what a screen reader
// hears of it. RuneTimer.tsx draws it.

/**
 * A timer as this device holds it. The database says how many seconds were left when it was read; the device counts
 * down from there, so its own clock may be wrong.
 */
export interface TimerClock {
  /** When it ends, by this device's clock; null while it is paused. */
  overAt: number | null;
  /** What was left when it was read, in seconds: what a paused timer shows. */
  secondsLeft: number;
  /** When it was read, by this device's clock. */
  readAt: number;
}

/** "2:41", "0:05". */
export function clockFigure(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

const counted = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;

/** "2 minutes 41 seconds left", "1 minute left". */
export function leftWords(seconds: number): string {
  const [minutes, rest] = [Math.floor(seconds / 60), seconds % 60];
  return `${[minutes > 0 && counted(minutes, 'minute'), (rest > 0 || minutes === 0) && counted(rest, 'second')].filter(Boolean).join(' ')} left`;
}

/** The moments the clock speaks at after its start: a minute, half a minute, the end. */
const MOMENTS = [60, 30, 0];
const passed = (seconds: number) => MOMENTS.filter((m) => seconds <= m).length;

/**
 * What the clock says at `seconds` for one that began to be shown at `first`: the same words until the next moment, so
 * a screen reader hears each once.
 */
export function spokenClock(seconds: number, first: number): string {
  if (seconds === 0) return 'Time is up';
  const at = passed(seconds);
  return leftWords(at === passed(first) ? first : MOMENTS[at - 1]!);
}
