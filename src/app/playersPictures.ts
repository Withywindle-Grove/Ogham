// The pictures the GM shows a player's group (scene-build SB4, "Pictures"; #1673; 97-P21), as the players' page has them:
// the picture and its alternative text alone, never what it is of (hard rule 5).
import { createContext } from 'react';
import type { Db } from '../core/supabase.ts';
import type { ShownPicture } from '../modules/expedition/pictureShows.ts';

export interface PlayersPicturesView {
  /** Where a picture's link is asked for. */
  db: Db;
  /** The pictures shown to a group, the oldest first, without the ones this player put away. */
  of: (group: number) => readonly ShownPicture[];
  putAway: (picture: ShownPicture) => void;
}

/** The player's pictures round the Scene; null where the page is not a player's. */
export const PlayersPicturesContext = createContext<PlayersPicturesView | null>(null);
