// A player's side of a town's big map (#2250): pick a place on the map, in its key or in Places, then Move on. The page of
// the town (PlayersTownPage.tsx) mounts it. All it draws is what this player was sent.
import { useState } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { linesFor } from '../modules/expedition/townMap.ts';
import type { TownName } from '../modules/expedition/townNames.ts';
import type { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { SkeletonRows } from '../ui/parts.tsx';
import { NotRead } from './NotRead.tsx';
import type { TownMapGiven } from './PlaceMap.tsx';
import { alreadyThere, NOT_KNOWN, PICK_FIRST, TOGETHER, TownMapPopup, TownMoveOn, TownPlacesSheet, useTownMover, useTownSpots, type TownCircles, type TownPerson } from './TownMap.tsx';
import { goersOf, useTownPicks } from './townPicks.ts';

export interface PlayersTownMapProps {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  group: number;
  /** The town's place in the campaign; null on an expedition, where the party moves as one. */
  townId: string | null;
  /** Null: not read yet since a change. */
  names: readonly TownName[] | null;
  /** The characters in the town, as this player reads them. */
  people: readonly TownPerson[];
  /** Whose page this is: the player's id, also in the GM's view as the player. */
  reader: string;
  asPlayer?: string | undefined;
  /** The town whose map this is for one who stays there while the party is away (#2751); null: the group's map. */
  stays: string | null;
  explain: ReturnType<typeof useBlockedSheet>['explain'];
  /** The map as its card gives it; null: the list Places. */
  given: TownMapGiven | null;
  /** Opens Suggest a place, once the map has closed (#2255); null: none may be sent now. */
  onSuggest?: (() => void) | null;
  onClose: () => void;
}

export function PlayersTownMap({ db, user, campaignId, group, townId, names, people, reader, asPlayer, stays, explain, given, onSuggest = null, onClose }: PlayersTownMapProps) {
  const picks = useTownPicks(reader, campaignId, townId ?? '');
  const isOwn = (person: TownPerson) => person.ownerUserId === reader;
  const own = people.filter(isOwn);
  const circles: TownCircles = { db, campaignId, people, picks, mayPick: (person) => own.length > 1 && isOwn(person), isOwn };
  const [picked, setPicked] = useState<string | null>(null);
  const lines = linesFor(names ?? []);
  const mover = useTownMover({ db, user, campaignId, picks, explain, onMoved: onClose });
  const { spots, unread } = useTownSpots(db, campaignId, group, given !== null, asPlayer, stays);
  // A place shut since it was picked is picked no more.
  const target = lines.places.find((line) => line.key === picked) ?? null;

  const moveOn = (button: Element) => {
    if (townId === null) return explain(TOGETHER.title, TOGETHER.why, button);
    if (!target) return explain(PICK_FIRST, '', button);
    const goers = goersOf(own, picks.picked);
    if (goers.every((person) => person.at === target.key)) return explain(alreadyThere(goers), '', button);
    void mover.move(goers, target.key, button);
  };
  const suggest = onSuggest && (() => {
    onClose();
    onSuggest();
  });
  const foot = <TownMoveOn moving={mover.moving} onTap={moveOn} onSuggest={suggest} />;

  // While the names are read again the list says so: it never stands empty, nor with a name that may be shut since (#2843).
  const note = names === null ? <SkeletonRows rows={5} label="Reading the places here" /> : null;
  if (!given) return <TownPlacesSheet lines={lines.places} note={note} picked={target?.key ?? null} circles={circles} foot={foot} onPlace={(line) => setPicked(line.key)} onClose={onClose} />;
  return (
    <TownMapPopup
      source={given.source}
      place={given.place}
      lines={lines.key}
      pins={spots ?? []}
      picked={target?.key ?? null}
      circles={circles}
      foot={
        <>
          {unread && <NotRead what="the places on the map" onRetry={unread} />}
          {foot}
        </>
      }
      onPlace={setPicked}
      // With no spot at all the map has no taps, and says nothing.
      {...(spots && spots.length > 0 ? { onElsewhere: () => explain(NOT_KNOWN, '') } : {})}
      onClose={onClose}
      onRetry={given.onRetry}
    />
  );
}
