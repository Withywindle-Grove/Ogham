// The way from a Cast to the pop-up that asks who its status goes on (#1005): the Player screen gives it to its tabs
// (`useWhoItGoesOn`, WhoItGoesOn.tsx), so the pop-up stands though the Cast's own pop-up has closed.
import { createContext } from 'react';
import type { TimeUnits } from '../modules/expedition/clock.ts';

/** A cast that waits for its people. */
export interface WhoRequest {
  campaignId: string;
  casterId: string;
  offerCaster: boolean;
  conditionId: string | null;
  /** The spell's name, the reversed one when it is cast that way. */
  name: string;
  /** What it puts on: "Warded, 6 turns". */
  line: string;
  units: TimeUnits;
  /** Casts on the people marked, none for no status; why it was refused, or null once cast. */
  cast: (targets: string[], requestId: string) => Promise<string | null>;
}

/** Null outside the Player screen: the cast then goes with nobody marked. */
export const WhoItGoesOnContext = createContext<((request: WhoRequest) => void) | null>(null);
