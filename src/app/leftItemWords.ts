// The words of an item that was left at a service of a town (#2265; docs/specs/town.md, TWN9; mockups M131, M132, M134).
import { readClock, type TimeUnits } from '../modules/expedition/clock.ts';

export const LEFT_WORDS = {
  waitingForGm: 'Waiting for the GM',
  waitingForYou: 'Waiting for you',
  left: (item: string) => `Left ${item} here`,
  collected: (item: string) => `Collected ${item}`,
  nothing: 'You carry nothing to leave.',
  pick: 'Pick an item first.',
  offline: 'You’re offline. Answer when you’re back.',
} as const;

/** When it is ready: "Ready", "Ready day 16", or null while the GM has set no day. */
export const readyWords = ({ readyAt, ready }: { readyAt: number | null; ready: boolean }, units: TimeUnits): string | null => (ready ? 'Ready' : readyAt === null ? null : `Ready day ${readClock(readyAt, units).day}`);
/** "2 days". */
export const daysWords = (days: number): string => `${days} ${days === 1 ? 'day' : 'days'}`;
