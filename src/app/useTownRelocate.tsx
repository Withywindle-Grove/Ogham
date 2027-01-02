// Relocate on the GM's page of a town (GmTownPage.tsx), while a place out of the town is read ahead: the place page's own
// question, "Turns of travel", and its own move (useRelocate.tsx; #2387; mbm-2 to mbm-4). The ways out of the party's
// place are read from the moment such a place is read ahead, not while the GM stays in the town.
import type { ReactNode } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { TimeUnits } from '../modules/expedition/clock.ts';
import type { ChainEntry } from '../modules/expedition/placeRules.ts';
import type { PackPlace } from '../modules/expedition/placeTree.ts';
import { NOT_UNDER_WAY, STILL_SAVING } from './bookStanding.ts';
import { markAtRoom } from './DungeonMapWays.tsx';
import type { usePlaceActions } from './placeActions.ts';
import type { AtHandRead } from './placeLinesAtHand.ts';
import { NIGHT_WORDS } from './restWords.ts';
import { useTravelAhead } from './travelAhead.ts';
import { useRelocate } from './useRelocate.tsx';

const NO_RELOCATE_BETWEEN = 'The party can be relocated during an expedition: open ⋯ and tap Start expedition.';

interface TownRelocate {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  /** The expedition under way; null between them. */
  expeditionId: string | null;
  group: number;
  /** "Group 2" when the party is split, else null. */
  groupLabel: string | null;
  /** The place out of the town that is read ahead; null: none. */
  away: PackPlace | null;
  /** The party's place in the campaign. */
  placeId: string | null;
  night: boolean;
  /** The party's move is not answered yet. */
  coming: boolean;
  units: TimeUnits | null;
  places: readonly PackPlace[] | null;
  chain: readonly ChainEntry[];
  /** The setting's regional tables: a drawn level's place, made as the party is set down, keeps its region (#1864). */
  regionalTables: Record<string, unknown> | undefined;
  entries: AtHandRead | null;
  move: ReturnType<typeof usePlaceActions>['move'];
  explain: (title: string, why: string) => void;
  onChanged: () => void;
}

export function useTownRelocate({ db, user, campaignId, expeditionId, group, groupLabel, away, placeId, night, coming, units, places, chain, regionalTables, entries, move, explain, onChanged }: TownRelocate): { words: string; tap: () => Promise<void>; sheet: ReactNode } {
  const travel = useTravelAhead({ db, userId: user.id, campaignId, expeditionId, group, placeId: away && !coming ? placeId : null, entries });
  const markRoom = (at: PackPlace) => markAtRoom(db, user, campaignId, group, { packId: at.packId, entryId: at.entryId }, regionalTables);
  const words = `Relocate ${groupLabel ?? 'party'}`;
  const relocate = useRelocate({
    db,
    reading: away,
    words,
    split: groupLabel !== null,
    refused: () => {
      if (expeditionId === null) explain(NOT_UNDER_WAY.title, NO_RELOCATE_BETWEEN);
      else if (night) explain(NIGHT_WORDS.open, '');
      else if (coming) explain(STILL_SAVING.title, STILL_SAVING.why);
      return expeditionId === null || night || coming;
    },
    // A town lies under the open sky.
    mode: 'wilderness',
    units,
    places,
    chain,
    readWays: travel.read,
    explain,
    setDown: (at) => move({ kind: 'pack', place: at }, () => markRoom(at)),
    mark: async (at) => {
      const marked = await markRoom(at);
      if (marked) onChanged();
      return marked;
    },
  });
  return { words, ...relocate };
}
