// The count the players' Scene says beside a kept read ("turn 14"). Pure.
import { isPartOfDay, type TimeUnits } from './clock.ts';
import type { Mode } from './modes.ts';
import { expeditionLine, stepOfLine, type Expedition } from './play.ts';

/**
 * The mode's own count now ("turn 14"), as the Scene's heading says it (bandHeading, S1); null where the mode counts no
 * steps (a part of the day) or can't be read.
 */
export function stepNowOf(mode: Mode | null, expedition: Pick<Expedition, 'startedAt' | 'stepsFrom'> | null, now: number, units: TimeUnits | null): string | null {
  if (!mode || !expedition || !units || isPartOfDay(mode.step.unit)) return null;
  const line = expeditionLine(mode, expedition, now, units);
  return line.startsWith(`${mode.name}, `) ? stepOfLine(line, mode.name) : null;
}
