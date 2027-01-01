// A town's shop answered the reader's character (#2261 to #2263; picture M45): what the notices' tile draws. The page reads
// and opens them (PlayersShopAnswers.tsx). Null outside the player's Scene.
import { createContext } from 'react';

export interface ShopAnswerTile {
  /** The ask and its version: another answer is another tile. */
  key: string;
  /** "The Netmaker answers: reed spear." */
  words: string;
  open: () => void;
  /** ✕: from this device's notices, until the page is opened again. The answer stays in the shop. */
  putAway: () => void;
}

export const PlayersAnswersContext = createContext<readonly ShopAnswerTile[] | null>(null);
