// The GM's side of a town's big map (#2250): the lines of its key and of Places with their eyes, and "Move all here". The
// page of the town (GmTownPage.tsx) mounts what it draws. An eye opens a name, never a page: the row itself does that.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { failed, runCommand, type CommandResult, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest, type ChangeTarget } from '../core/undo.ts';
import { mapKeyOf } from '../modules/expedition/mapKey.ts';
import { placeFromPack } from '../modules/expedition/placeFromPack.ts';
import { loadPlayersMaps } from '../modules/expedition/placeMap.ts';
import { readableEntryAtHand, type Place } from '../modules/expedition/placePlay.ts';
import { ancestorsOf, nameWithoutKey, placeOf, placesInTown, type PackPlace } from '../modules/expedition/placeTree.ts';
import { changedPlace, packTownPlaces, type TownPlaceRef } from '../modules/expedition/town.ts';
import type { CommonOne } from '../modules/expedition/townLists.ts';
import { withFigures, type TownLine } from '../modules/expedition/townMap.ts';
import { showTownKey, townEyeOpen } from '../modules/expedition/townNames.ts';
import { loadShopPlaces, loadTownNow, showTownPlace } from '../modules/expedition/townPlaces.ts';
import type { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { EyeToggle } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useLogVersion } from './campaignLog.tsx';
import { useEyeTaps } from './eyeTaps.tsx';
import { NotRead } from './NotRead.tsx';
import type { TownMapGiven } from './PlaceMap.tsx';
import { registry } from './services.ts';
import { alreadyThere, MoveHere, OFFLINE, TownMapPopup, TownPlacesSheet, useTownMover, type TownCircles, type TownPerson } from './TownMap.tsx';
import { useOnline } from '../ui/creation.tsx';
import { StartFoot } from './TownWayOut.tsx';
import { goersOf, useTownPicks } from './townPicks.ts';
import { whyNotUndone } from './undoWords.ts';

export interface GmTownMapProps {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  group: number;
  /** The town's place in the campaign; null: not made yet. */
  townId: string | null;
  packPlaces: readonly PackPlace[] | null;
  /** The party's visit to the town itself, on an expedition: the first name opened there opens the town to it (#2098). */
  visitId: string | null;
  /** The town in its pack, and the place whose page is open. */
  town: PackPlace | null;
  shown: PackPlace | null;
  /** The characters in the town; on an expedition `at` is where the party is. */
  people: readonly TownPerson[];
  /** On an expedition the party moves as one: no circle is a tap, and this takes it to the place shown. */
  moveParty: ((to: PackPlace) => Promise<boolean>) | null;
  /** "Move all here" is not the filled button: the page shown has another (Start expedition on a road, M63; #2457). */
  quietMove: boolean;
  /** The setting's common shops and services here, for their eyes in the lists (#2256). */
  common: readonly CommonOne[];
  regionalTables?: Record<string, unknown> | undefined;
  /** Start expedition, at the foot of the map and of Places (M64); null while it can't open. */
  onStart: (() => void) | null;
  explain: ReturnType<typeof useBlockedSheet>['explain'];
  /** Opens a place's page. */
  onRead: (at: PackPlace) => void;
  onChanged: () => void;
}

export const MAP_NOT_HELD = 'Players get this map once you show them a paragraph of the town.';
export const KEY_EYE_LABEL = 'The names in the key shown to the players';
const TOWN_ROW_UNREAD = { title: 'Couldn’t read this town.', why: 'Check your connection and try again.' };

export function useGmTownMap({ db, user, campaignId, group, townId, visitId, packPlaces, town, shown, people, moveParty, quietMove, common, regionalTables, onStart, explain, onRead, onChanged }: GmTownMapProps) {
  const picks = useTownPicks(user.id, campaignId, townId ?? '');
  const circles: TownCircles = { db, campaignId, people, picks, mayPick: () => moveParty === null, isOwn: () => false };
  const mover = useTownMover({ db, user, campaignId, picks, explain, onMoved: onChanged });
  const [partyMoving, setPartyMoving] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const logVersion = useLogVersion();
  const show = useToast();

  // The town's own row holds its eyes. Read while one can be on the screen, again with each line of the log.
  const [mapOpen, setMapOpen] = useState(false);
  const [tradeOpen, setTradeOpen] = useState(false);
  const eyes = listOpen || mapOpen || tradeOpen;
  const [row, setRow] = useState<Place | null>(null);
  const [unread, setUnread] = useState(false);
  const [tries, setTries] = useState(0);
  /** The row as last answered, for a tap that waited for another; and which read counts: one asked before a tap's answer does not. */
  const newest = useRef<Place | null>(null);
  const reads = useRef(0);
  const hold = (read: Place) => {
    newest.current = read;
    setRow(read);
  };
  useEffect(() => {
    if (!eyes || townId === null) return;
    const mine = ++reads.current;
    const answer = (read: Place | null) => {
      if (mine !== reads.current) return;
      setUnread(read === null);
      if (read) hold(read);
    };
    void loadTownNow(db, townId).then(answer, () => answer(null));
    const counter = reads;
    return () => {
      counter.current++;
    };
  }, [db, townId, eyes, logVersion, tries]);
  const held = row?.id === townId ? row : null;
  // With the last good row at hand its eyes stay; with none there is no eye to draw, and that is said.
  const eyesNote = unread && !held && townId !== null && (
    <NotRead
      what="what the players see"
      onRetry={() => {
        setUnread(false);
        setTries((n) => n + 1);
      }}
    />
  );

  /** The campaign's row of a place that only the pack has; null: its entry can't be read. */
  const makePlace = async (packId: string, entryId: string) => {
    const entry = await readableEntryAtHand(db, { userId: user.id, campaignId }, packId, entryId);
    return entry && (await runCommand(registry, db, user, placeFromPack, { campaignId, entry, regionalTables }));
  };
  const townFromPack = async () => (town ? await makePlace(town.packId, town.entryId) : null);
  /** The town's row, made of its pack entry when the campaign has none yet; null: it could not be, and that was said. */
  const makeTown = async (button: Element | null): Promise<Place | null> => {
    const made = await townFromPack();
    if (made?.ok) return made.value;
    if (made) explain(made.message, '', button);
    else explain(TOWN_ROW_UNREAD.title, TOWN_ROW_UNREAD.why, button);
    return null;
  };
  const undoOpening = async (on: ChangeTarget | null, of: TownPlaceRef) => {
    const notUndone = whyNotUndone(on ? await undoLatest(registry, db, user, campaignId, showTownPlace.name, on, changedPlace(of)) : { kind: 'nothing' });
    onChanged();
    if (notUndone) show({ text: notUndone, error: true });
  };

  const online = useOnline();
  const taps = useEyeTaps(explain);
  const line = useRef<Promise<unknown>>(Promise.resolve());
  /** An eye's change. All eyes are in the town's one row, so each change waits for the one before and starts from its answer. A town that is in the pack alone is made first. */
  const turn = (change: (place: Place) => Promise<CommandResult<Place>>): Promise<CommandResult<Place>> => {
    const one = async (): Promise<CommandResult<Place>> => {
      let place = newest.current;
      // The page may have shown another town before: with no row yet, the last answer counts only if it is this town's.
      const ofThisTown = townId !== null ? place?.id === townId : !!town && place?.pack?.packId === town.packId && place.pack.entryId === town.entryId;
      if (!place || !ofThisTown) {
        const made = townId === null ? await townFromPack() : null;
        if (!made?.ok) return made ?? failed(`${TOWN_ROW_UNREAD.title} ${TOWN_ROW_UNREAD.why}`);
        place = made.value;
      }
      const done = await change(place);
      // The answer has the town's list, and not which pack entry the row came from. A read under way was asked before it.
      if (done.ok) {
        reads.current++;
        hold({ ...done.value, pack: place.pack });
      }
      return done;
    };
    const mine = line.current.then(one);
    line.current = mine.catch(() => null);
    return mine;
  };
  const eyeAt = (key: string, label: string, shown: boolean, change: (next: boolean) => (place: Place) => Promise<CommandResult<Place>>) => {
    const now = taps.asked.get(key) ?? shown;
    return (
      <span className={taps.glowClass('town-eye', key)}>
        <EyeToggle label={label} shown={now} onChange={() => void taps.tap(key, now, (next) => turn(change(next)), onChanged)} />
      </span>
    );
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
    return eyeAt(line.key, `Show players: ${line.name}`, townEyeOpen(held ?? {}, place), (next) => async (at) => {
      // A common shop or service of the setting has no place of its own (#2256).
      const entryId = line.key.startsWith('place:') ? line.key.slice('place:'.length) : null;
      const shops = entryId === null ? null : await loadShopPlaces(db, town!.packId);
      const entry = { ...place, group: entryId !== null && shops?.has(entryId) ? ('shop' as const) : place.group };
      // An ask at a shop needs the shop's own row (private.shop_offered_to).
      if (next && entryId !== null && entry.group === 'shop') {
        const made = await makePlace(town!.packId, entryId);
        if (!made?.ok) return made ?? failed(`Couldn’t read ${line.name} from its pack. Check your connection and try again.`);
      }
      const done = await runCommand(registry, db, user, showTownPlace, { campaignId, place: at, entry, shown: next, visitId });
      // The eye shows its own change; the town opened with it stands elsewhere, so that is said, with its Undo.
      if (done.ok && done.value.townOpened) show({ text: `Shown: ${at.name} and ${line.name}`, onUndo: () => void undoOpening(done.target ?? null, entry) });
      return done;
    });
  };
  const keyEye = town && (held || townId === null) && keyLines.length > 0 && eyeAt('key', KEY_EYE_LABEL, held?.keyShown === true, (next) => (at) => runCommand(registry, db, user, showTownKey, { campaignId, place: at, shown: next }));

  /** The players whose characters are here, as one key: some may read nothing of this group (one who stayed, one of another group). */
  const readers = [...new Set(people.flatMap((person) => person.ownerUserId ?? []))].sort().join(' ');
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

  /** The foot: what stands open closes first, then the sheet opens. */
  const startFoot = (close: () => void) =>
    onStart && (
      <StartFoot
        onTap={() => {
          close();
          onStart();
        }}
      />
    );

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
        foot={
          <>
            {given.sharedId && readers && <MapNotHeld db={db} campaignId={campaignId} group={group} readers={readers} assetId={given.sharedId} />}
            {eyesNote}
            {startFoot(given.onClose)}
          </>
        }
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
        note={eyesNote}
        foot={startFoot(() => setListOpen(false))}
        onPlace={(line) => {
          if (open(line.key)) setListOpen(false);
        }}
        onClose={() => setListOpen(false)}
      />
    ),
    moveHere: <MoveHere elsewhere={elsewhere} circles={circles} moving={mover.moving || partyMoving} quiet={quietMove} onMove={(who, button) => shown && picked && void send(who, shown, button)} />,
    /** For the lists of shops and services (TownTrade.tsx). */
    trade: {
      circles,
      eyeOf: rowEye,
      note: eyesNote,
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

/**
 * The map's eye is open, and no player here has such a map: nothing of the town is open to them yet, which they must have
 * first (public.map_for_players). Asked as each of them, so that the rule stands in one place; a read that fails says nothing.
 */
function MapNotHeld({ db, campaignId, group, readers, assetId }: { db: Db; campaignId: string; group: number; readers: string; assetId: string }) {
  const logVersion = useLogVersion();
  const [without, setWithout] = useState(false);
  useEffect(() => {
    let live = true;
    void Promise.all(readers.split(' ').map((reader) => loadPlayersMaps(db, campaignId, reader))).then((read) => live && setWithout(read.every((maps) => maps !== null && maps.get(group)?.assetId !== assetId)));
    return () => {
      live = false;
    };
  }, [db, campaignId, group, readers, assetId, logVersion]);
  return without && <p className="auth__meta">{MAP_NOT_HELD}</p>;
}

function GmBigMap({ given, circles, lines, picked, keyEye, foot, onPlace, onOpen }: { given: TownMapGiven; circles: TownCircles; lines: readonly TownLine[]; picked: string | null; keyEye: ReactNode; foot: ReactNode; onPlace: (key: string) => void; onOpen: (open: boolean) => void }) {
  useEffect(() => {
    onOpen(true);
    return () => onOpen(false);
  }, [onOpen]);
  const pins = (given.pins ?? []).map(({ locationId, x, y }) => ({ key: `place:${locationId}`, x, y }));
  return <TownMapPopup source={given.source} place={given.place} lines={lines} pins={pins} picked={picked} circles={circles} keyEye={keyEye} mapEye={given.eye} foot={foot} onPlace={onPlace} onClose={given.onClose} onRetry={given.onRetry} />;
}
