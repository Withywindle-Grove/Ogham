// The key of a trap's answer in the check results. The old Scene's trap card asked the GM Sprung or Not sprung on
// entering (DT5, #951) and kept the answer as a check result, keyed by the visit and the hazard. The card is gone
// (scene-build SB18, #1693): a trap has a state now, and its pop-up (trapState.ts; src/app/TrapPopUp.tsx). The rows it
// wrote stay, so the log still says them and the players' reads still leave them out.

/** The front of a check result's key for a trap's answer: `trap:<visit>:<hazard>`. */
export const TRAP_KEY = 'trap:';

/** A trap's answer's key on a visit (a check result's `check_key`). */
export const trapKey = (visitId: string, hazardKey: string): string => `${TRAP_KEY}${visitId}:${hazardKey}`;
