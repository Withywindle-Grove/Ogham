// The GM's side of a town's big map (#2250): the lines of its key and of Places with their eyes, and "Move all here". The
// page of the town (GmTownPage.tsx) mounts what it draws. An eye opens a name, never a page: the row itself does that.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { runCommand, type CommandResult, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { mapKeyOf } from '../modules/expedition/mapKey.ts';
import { placeFromPack } from '../modules/expedition/placeFromPack.ts';
import { readableEntryAtHand, type Place } from '../modules/expedition/placePlay.ts';
import { ancestorsOf, nameWithoutKey, placeOf, placesInTown, type PackPlace } from '../modules/expedition/placeTree.ts';
import { packTownPlaces, type TownPlaceRef } from '../modules/expedition/town.ts';
import type { CommonOne } from '../modules/expedition/townLists.ts';
import { withFigures, type TownLine } from '../modules/expedition/townMap.ts';
import { showTownKey, townEyeOpen } from '../modules/expedition/townNames.ts';
import { loadShopPlaces, loadTownNow, showTownPlace } from '../modules/expedition/townPlaces.ts';
import type { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { tappedButton } from '../ui/onScreen.ts';
import { EyeToggle } from '../ui/parts.tsx';
import { useLogVersion } from './campaignLog.tsx';
import type { TownMapGiven } from './PlaceMap.tsx';
import { registry } from './services.ts';
import { alreadyThere, MoveHere, OFFLINE, TownMapPopup, TownPlacesSheet, useTownMover, type TownCircles, type TownPerson } from './TownMap.tsx';
import { useOnline } from '../ui/creation.tsx';
import { goersOf, useTownPicks } from './townPicks.ts';

export interface GmTownMapProps {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  /** The town's place in the campaign; null: not made yet. */
  townId: string | null;
  packPlaces: readonly PackPlace[] | null;
  /** The town in its pack, and the place whose page is open. */
  town: PackPlace | null;
  shown: PackPlace | null;
  /** The characters in the town; on an expedition `at` is where the party is. */
  people: readonly TownPerson[];
  /** On an expedition the party moves as one: no circle is a tap, and this takes it to the place shown. */
  moveParty: ((to: PackPlace) => Promise<boolean>) | null;
  /** The setting's common shops and services here, for their eyes in the lists (#2256). */
  common: readonly CommonOne[];
  regionalTables?: Record<string, unknown> | undefined;
  explain: ReturnType<typeof useBlockedSheet>['explain'];
  /** Opens a place's page. */
  onRead: (at: PackPlace) => void;
  onChanged: () => void;
}

export const KEY_EYE_LABEL = 'The names in the key shown to the players';
const TOWN_ROW_UNREAD = { title: 'Couldn’t read this town.', why: 'Check your connection and try again.' };

export function useGmTownMap({ db, user, campaignId, townId, packPlaces, town, shown, people, moveParty, common, regionalTables, explain, onRead, onChanged }: GmTownMapProps) {
  const picks = useTownPicks(user.id, campaignId, townId ?? '');
  const circles: TownCircles = { db, campaignId, people, picks, mayPick: () => moveParty === null, isOwn: () => false };
  const mover = useTownMover({ db, user, campaignId, picks, explain, onMoved: onChanged });
  const [partyMoving, setPartyMoving] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const logVersion = useLogVersion();

  // The town's own row holds its eyes. Read while one can be on the screen, again with each line of the log.
  const [mapOpen, setMapOpen] = useState(false);
  const [tradeOpen, setTradeOpen] = useState(false);
  const eyes = listOpen || mapOpen || tradeOpen;
  const [row, setRow] = useState<Place | null>(null);
  useEffect(() => {
    if (!eyes || townId === null) return;
    let live = true;
    void loadTownNow(db, townId).then((read) => live && read && setRow(read));
    return () => {
      live = false;
    };
  }, [db, townId, eyes, logVersion]);
  const held = row?.id === townId ? row : null;

  /** The town's row, made of its pack entry when the campaign has none yet; null: it could not be, and that was said. */
  const makeTown = async (button: Element | null): Promise<Place | null> => {
    const entry = town && (await readableEntryAtHand(db, { userId: user.id, campaignId }, town.packId, town.entryId));
    const made = entry && (await runCommand(registry, db, user, placeFromPack, { campaignId, entry, regionalTables }));
    if (made?.ok) return made.value;
    if (made) explain(made.message, '', button);
    else explain(TOWN_ROW_UNREAD.title, TOWN_ROW_UNREAD.why, button);
    return null;
  };

  const online = useOnline();
  const busy = useRef(false);
  /** One eye at a time. A town that is in the pack alone is made first. */
  const turn = async (change: (place: Place) => Promise<CommandResult<Place>>) => {
    if (busy.current || !town) return;
    busy.current = true;
    const button = tappedButton();
    try {
      const place = held ?? (townId === null ? await makeTown(button) : null);
      if (!place) return;
      const done = await change(place);
      // The answer has the town's list, and not which pack entry the row came from.
      if (done.ok) setRow({ ...done.value, pack: place.pack });
      else explain(done.message, '', button);
      onChanged();
    } finally {
      busy.current = false;
    }
  };

  const places = town && packPlaces ? packTownPlaces(placesInTown(packPlaces, town.packId, town.entryId), new Set(), new Map()) : [];
  const lineOfPlace = (at: PackPlace): TownLine => ({ key: `place:${at.entryId}`, number: at.key?.trim() || null, name: at.key ? nameWithoutKey(at.key.trim(), at.name) : at.name });
  const placeOfKey = (key: string) => (town && packPlaces && key.startsWith('place:') ? (placeOf(packPlaces, town.packId, key.slice('place:'.length)) ?? null) : null);
  // Where each character stands, as a line: a place that the list has not, a room of the inn say, gets its own.
  const where = people.map((person) => {
    const at = person.at === null ? null : placeOfKey(person.at);
    return at && lineOfPlace(at);
  });
  const keyLines = withFigures(town && packPlaces ? mapKeyOf(packPlaces, town.packId, town.entryId).flatMap((line) => (line.entryId ? [{ key: `place:${line.entryId}`, number: line.number, name: line.name }] : [])) : [], where);
  const placeLines = withFigures(places.map((place) => ({ key: place.key, number: place.mapNumber ?? null, name: place.mapNumber ? nameWithoutKey(place.mapNumber, place.name) : place.name })), where);
  const inTown = !!shown && !!town && shown !== town && !!packPlaces && ancestorsOf(packPlaces, shown).includes(town);
  const picked = inTown ? `place:${shown.entryId}` : null;

  const open = (key: string) => {
    const at = placeOfKey(key);
    if (at) onRead(at);
    return at !== null;
  };

  const commonPlaces = common.map((one): TownPlaceRef => ({ key: one.key, name: one.name, group: one.counter === 'shop' ? 'shop' : 'other' }));
  const rowEye = (line: TownLine): ReactNode => {
    const place = [...places, ...commonPlaces].find((p) => p.key === line.key);
    if (!place || !(held || townId === null)) return null;
    return (
      <EyeToggle
        label={`Show players: ${line.name}`}
        shown={townEyeOpen(held ?? {}, place)}
        onChange={(next) =>
          void turn(async (at) => {
            const shops = line.key.startsWith('place:') && town ? await loadShopPlaces(db, town.packId) : null;
            const entry = { ...place, group: shops?.has(line.key.slice('place:'.length)) ? ('shop' as const) : place.group };
            return runCommand(registry, db, user, showTownPlace, { campaignId, place: at, entry, shown: next });
          })
        }
      />
    );
  };
  const keyEye = (held || townId === null) && keyLines.length > 0 && <EyeToggle label={KEY_EYE_LABEL} shown={held?.keyShown === true} onChange={(next) => void turn((at) => runCommand(registry, db, user, showTownKey, { campaignId, place: at, shown: next }))} />;

  const elsewhere = inTown ? people.filter((person) => person.at !== picked) : [];
  /** To a place of the town: those given, or the party as one. Whether they went. */
  const send = async (who: readonly TownPerson[], to: PackPlace, button: Element): Promise<boolean> => {
    if (!moveParty) return mover.move(who, `place:${to.entryId}`, button);
    if (partyMoving) return false;
    if (!online) {
      explain(OFFLINE, '', button);
      return false;
    }
    setPartyMoving(true);
    const went = await moveParty(to);
    setPartyMoving(false);
    return went;
  };
  /** Move on in a list (#2256): those picked, else all; then the place's page opens. */
  const goTo = async (key: string, button: Element): Promise<boolean> => {
    const to = placeOfKey(key);
    const goers = moveParty ? people : goersOf(people, picks.picked);
    if (!to) return false;
    if (goers.length === 0) explain('No character is in this town.', '', button);
    else if (goers.every((person) => person.at === key)) explain(alreadyThere(goers), '', button);
    else if (await send(goers, to, button)) {
      onRead(to);
      return true;
    }
    return false;
  };

  return {
    /** The big map, in the place of the map's own pop-up (`PlaceMapPart`). */
    map: (given: TownMapGiven) => (
      <GmBigMap
        onOpen={setMapOpen}
        given={given}
        circles={circles}
        lines={keyLines}
        picked={picked}
        keyEye={keyEye}
        onPlace={(key) => {
          if (open(key)) given.onClose();
        }}
      />
    ),
    /** Opens Places. */
    openPlaces: () => setListOpen(true),
    sheet: listOpen && (
      <TownPlacesSheet
        lines={placeLines}
        picked={picked}
        circles={circles}
        eyeOf={rowEye}
        onPlace={(line) => {
          if (open(line.key)) setListOpen(false);
        }}
        onClose={() => setListOpen(false)}
      />
    ),
    moveHere: <MoveHere elsewhere={elsewhere} circles={circles} moving={mover.moving || partyMoving} onMove={(who, button) => shown && picked && void send(who, shown, button)} />,
    /** For the lists of shops and services (TownTrade.tsx). */
    trade: {
      circles,
      eyeOf: rowEye,
      moving: mover.moving || partyMoving,
      goTo,
      onEyes: setTradeOpen,
      madeTown: async (button: Element) => {
        if (townId !== null) return townId;
        const made = await makeTown(button);
        if (made) onChanged();
        return made?.id ?? null;
      },
    },
  };
}

function GmBigMap({ given, circles, lines, picked, keyEye, onPlace, onOpen }: { given: TownMapGiven; circles: TownCircles; lines: readonly TownLine[]; picked: string | null; keyEye: ReactNode; onPlace: (key: string) => void; onOpen: (open: boolean) => void }) {
  useEffect(() => {
    onOpen(true);
    return () => onOpen(false);
  }, [onOpen]);
  const pins = (given.pins ?? []).map(({ locationId, x, y }) => ({ key: `place:${locationId}`, x, y }));
  return <TownMapPopup source={given.source} place={given.place} lines={lines} pins={pins} picked={picked} circles={circles} keyEye={keyEye} mapEye={given.eye} onPlace={onPlace} onClose={given.onClose} onRetry={given.onRetry} />;
}
