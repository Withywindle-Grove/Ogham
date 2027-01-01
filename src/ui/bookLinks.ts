// What a link in a place's book text opens (#2355): given round the GM's card by BookRows, read by its words and its
// tables' cells (LinkedWords.tsx). Where nobody gives it (a player's card, a trap's pop-up) no name is a tap.
import { createContext } from 'react';
import type { BookFoe } from '../modules/expedition/bookRows.ts';
import type { Giving } from '../modules/expedition/treasureHere.ts';
import type { LinkMark } from '../modules/library/linkMarks.ts';

export interface BookLinks {
  /** Whether the campaign's packs have what it names, and the app can open it; its words alone are drawn where not. */
  canOpen: (link: LinkMark) => boolean;
  /** `at` the link tapped; `box` whom the danger box it stands in meets (none: not in one). */
  onOpen: (link: LinkMark, at: Element, box: readonly BookFoe<unknown>[]) => void;
  /** What the thing it names can give here (#2385); left out in a row or a box that has the sign itself. */
  giving?: (link: LinkMark) => Giving | null;
  /** Whether the call to adventure it names can be told here, or was (#2417): 'none' where nothing is told, null for any other link. */
  telling?: (link: LinkMark) => Giving | null;
}

/** A call to adventure's link, as its note finds it (`RequestNotes.tsx`). */
export const requestKey = ({ packId, id }: LinkMark): string => `${packId}:${id}`;

export const BookLinksContext = createContext<BookLinks | null>(null);
