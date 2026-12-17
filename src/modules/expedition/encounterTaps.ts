// The GM's encounter and check taps shown at once (ST4, #1204; docs/specs/speed-table.md, ST4; spd-3): the keys each
// change names its values by, and the changes' shapes. The commands (reminderPlay.ts, encounterPlay.ts) declare them;
// src/app/predictions/encounters.ts makes them on the GM's Scene's slice.

/** A waiting card's own values, as a tap shown at once names them: by its waiting encounter's row. */
export const encounterKey = (encounterId: string): string => `encounter:${encounterId}`;
/** A hit's own values (its row read, its reveal to the players), as a tap shown at once names them: by its result row. */
export const hitKey = (resultId: string): string => `hit:${resultId}`;
/** The words shown to the players for a hit (sf-7a), as "Show players" names them: by the hit's result row. */
export const shownWordsKey = (resultId: string): string => `words:${resultId}`;
/** A reveal that stands, as its take-back names it: by its own row (the take-back's input does not carry its hit). */
export const revealKey = (revealId: string): string => `reveal:${revealId}`;

/** encounter.start's, encounter.dismiss' and encounter.watch's change: the card, and for Which watch? the watch picked. */
export interface EncounterChange {
  encounterId: string;
  watch?: string;
}

/** check.setRoll's change: the row the GM tapped, on the hit's result. */
export interface HitRollChange {
  resultId: string;
  tableId: string;
  roll: string;
  rowText: string;
}

/** check.reveal's change: the hit shown to the players. */
export interface HitRevealChange {
  resultId: string;
}

/** check.showWords' change: the words shown for the hit. */
export interface ShowWordsChange {
  resultId: string;
  words: string;
}

/** check.takeBackWords' change: the reveal taken back. */
export interface TakeBackChange {
  revealId: string;
}
