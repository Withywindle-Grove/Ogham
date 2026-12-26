// The spells a link in a note may open (specs/magic-tab.md, MGT5, #2143): round a character's screens, which know whose
// class and level a spell is read for. `LinkedNote` reads it; PlayerScreen gives it. Elsewhere (the setting rules, the GM
// reference) there is none, and a spell's link is its words, as before. Which links a player's device holds at all is the
// database's to say (private.links_open_to_players; hard rule 5).
import { createContext, type ReactNode } from 'react';

export interface SpellLinks {
  /** The spell this id names in the setting this person's device holds, by its id now; null when it holds none. */
  spellOf: (id: string) => string | null;
  /** The spell's pop-up, to read: no Cast. */
  sheet: (spell: string, onClose: () => void) => ReactNode;
}

export const SpellLinksContext = createContext<SpellLinks | null>(null);
