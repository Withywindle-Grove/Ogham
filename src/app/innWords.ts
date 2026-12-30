// The words of a room at an inn (#2269; InnPopUp.tsx): how it is paid, and what is lost with it. Pure.
import type { PayWay } from '../modules/expedition/betweenAdventures.ts';
import type { TakenRoom } from '../modules/requests/townInn.ts';

export const WAYS: Record<PayWay, string> = { byDay: 'By the day', inAdvance: 'In advance', afterwards: 'Afterwards' };
export const nightsWords = (n: number) => `${n} ${n === 1 ? 'night' : 'nights'}`;
/** The most nights, or of a thing, that one request pays for. */
export const MOST = 99;

/** How a room of the character is paid, under its name. */
export function paidWords(room: TakenRoom & { free: boolean }): string {
  if (room.free) return '';
  if (room.pay !== 'inAdvance') return `Paid ${WAYS[room.pay].toLowerCase()}`;
  return `${nightsWords(room.nightsAhead)} in advance${room.nightsSlept > 0 ? `, ${room.nightsSlept} slept` : ''}`;
}
/** What the character loses by taking another room than the one they have. */
export function lostWords(who: string, room: TakenRoom & { here: boolean }): string {
  const left = room.pay === 'inAdvance' ? room.nightsAhead - room.nightsSlept : 0;
  const ends = `${who} gives up ${room.name}${room.here ? '' : ' in another inn'}.`;
  return left > 0 ? `${ends} The coins for ${nightsWords(left)} not slept there don’t come back.` : ends;
}
