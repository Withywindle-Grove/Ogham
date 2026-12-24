// When a character's play row was asked for, in the page's own order of events, so that a row asked for before a save of
// the choice was answered is told from one asked for after it, however late it comes (#1991; src/app/choiceSaves.ts).

/** Where a play row carries its number; a row without one (the device's copy) is taken for an old one. */
export const READ_SENT: unique symbol = Symbol('read sent');
export interface PlayRead {
  [READ_SENT]?: number;
}

let events = 0;
/** The next number: taken as a row is asked for, and as a save of the choice is answered. */
export const nextPlayEvent = () => (events += 1);
