// "Add this place's map" (December dec-7 piece 5m-2; docs/plans/dec-7-5-place-page-and-map.md; mockup december/11,
// frames 2c and 4d, approved by Francis 2026-11-13, pg-1). The pack names a map for this place and the campaign has no
// copy yet: the row names the picture wanted (its title, its file) and "+ Map" takes the file from the GM's device. It
// is made smaller on the device (MAP_SIZE on its longest side; mc-32: nothing else is changed), uploaded as the
// campaign's map asset (place.addMap: the GM's alone) and tied to the place (place.setMap). The toast says so, with Undo
// (which unties it, as a place's picture's Undo does, and hides the copy again if it was shown since). A refused file says why in a toast that goes by itself; the row
// stays as it was.
//
// A part: the GM's place page (5b) mounts it where the map will stand, and reads the place's map again on `onAdded`.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { isGm, runCommand, type CurrentUser } from '../core/commands.ts';
import { assetPath, fileLinks, forgetFileLinks } from '../core/files.ts';
import type { Db } from '../core/supabase.ts';
import { COULD_NOT_UNDO, findLatestChange, undoChange, type ChangeTarget } from '../core/undo.ts';
import { loadBigMapLevels } from '../modules/expedition/bigMap.ts';
import { addLevelGrid } from '../modules/expedition/dungeonMaps.ts';
import { fileLeftOut, levelFileGrid, levelFileLines, type LevelFileGrid } from '../modules/expedition/levelFile.ts';
import { levelFileShows, loadLevelFile, type LevelFile } from '../modules/expedition/levelFileRead.ts';
import { NOT_A_MAP_FILE, readVtt, tooLargeWords, UNREADABLE_MAP_PICTURE } from '../modules/expedition/vttReader.ts';
import type { MapKeyRow } from '../modules/expedition/mapKey.ts';
import { setGridFeet } from '../modules/expedition/setGridFeet.ts';
import { noFeetWords, stepFeet, typedFeet } from '../modules/expedition/squareFeet.ts';
import type { MapPin, PackMap } from '../modules/library/packMaps.ts';
import { addPlaceMap, loadMapShown, loadPackPicture, loadPlaceMap, loadPlayersMaps, setPlaceMap, shareEventOf, shareMap, type PackMapRef, type PlaceMapRead, type PlayersMap, type UpTrail } from '../modules/expedition/placeMap.ts';
import type { Place } from '../modules/expedition/placePlay.ts';
import { LevelFileFound, LevelFileTile, MapPopup, MapTile, MapWanted, SquareFeet, type MapSource } from '../ui/MapParts.tsx';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { tappedButton } from '../ui/onScreen.ts';
import { DrawnTile } from '../ui/DrawnTile.tsx';
import { EyeToggle } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useLogVersion } from './campaignLog.tsx';
import { usePlayersScene } from './useCampaignStore.ts';
import { MAP_SIZE, MAX_INPUT_BYTES, PhotoError, shrinkMap } from './image.ts';
import { PACK_PICTURE_UNREAD_WORDS, tiePackMap } from './packMapTie.ts';
import type { DrawnTileHere } from './useDrawnTile.ts';
import { useMapRings } from './PlayersMapRings.tsx';
import { registry } from './services.ts';
import { useTapGlow } from './tapGlow.ts';
import { usePackPicture } from './useGridPicture.ts';
import { sendLevelDoors } from './useLevelDoors.ts';

/** How long the place page waits for the pack's map to be tied before it offers "+ Map" (a hung fetch). */
export const TIE_WAIT_MS = 20_000;

/** Undo stops here when it can't read whether the map is shown: nothing is changed. */
export const UNDO_UNREAD_WORDS = "Couldn't check the map. Nothing was undone. Try again.";
/** Undo hid a shown map but found no tie left to take back. */
export const MAP_HIDDEN_ONLY_WORDS = 'Map hidden from the players. Nothing else to undo.';

/** What undoing an added map came to: nothing to say (done), or a toast's words; `retry` when trying again may work. */
export type MapUndoOutcome = { text: string; error: boolean; retry?: boolean } | null;

/**
 * Undoing an added map (the toast's Undo and the log's, one path; #958's re-review): a copy the eye has shown since is
 * hidden from the players again first (Francis, "Yes hide", 2026-11-18): place.shareMap's own logged change, so the
 * players' read rules stop sending it, row and file. Then the place.setMap line (`eventId`) is undone. When whether it
 * is shown can't be read, nothing is changed: untying first could leave a shown copy shown (hidden means hidden).
 */
export async function undoAddedMap(db: Db, user: CurrentUser, campaignId: string, assetId: string, eventId: string | null, authorUserId: string | null): Promise<MapUndoOutcome> {
  const shown = await loadMapShown(db, assetId);
  if (shown === null) return { text: UNDO_UNREAD_WORDS, error: true, retry: true };
  if (shown) {
    const hidden = await runCommand(registry, db, user, shareMap, { campaignId, assetId, shown: false });
    if (!hidden.ok) return { text: hidden.message, error: true };
  }
  if (!eventId) return shown ? { text: MAP_HIDDEN_ONLY_WORDS, error: false } : { text: 'Nothing to undo.', error: true };
  const undone = await runCommand(registry, db, user, undoChange, { campaignId, eventId, authorUserId });
  if (undone.ok) return null;
  // Hidden, but still tied: say both (the hide stands; it is its own line in the log).
  return { text: shown ? `Map hidden from the players. ${undone.message}` : undone.message, error: true };
}

export function AddPlaceMap({
  db,
  user,
  campaignId,
  place,
  map,
  packMap,
  packed,
  fetchFailed = false,
  onChanged,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  place: Pick<Place, 'id' | 'name' | 'version'>;
  /** The map the pack names for this place, not added yet. */
  map: Pick<PackMap, 'title' | 'file'>;
  /** Which map of the pack it is, for the copy to keep, whether the picture is the pack's or one the GM picks for it. */
  packMap?: PackMapRef;
  /** The picture came with the pack (B14, p2p-27; its path there): "+ Map" adds it at once, with no file to pick. */
  packed?: string;
  /** The place's own tie of the pack's picture failed (its fetch): "or choose a file…" shows under the retry. */
  fetchFailed?: boolean;
  /** The map was added or its adding undone: read the place's map again. */
  onChanged: () => void;
}) {
  const show = useToast();
  const picker = useRef<HTMLInputElement>(null);
  const [sending, setSending] = useState(false);
  // A tap on "+ Map from the pack" whose fetch failed: as the tie's failure, "or choose a file…" shows (2026-11-25).
  const [failedHere, setFailedHere] = useState(false);

  // `file`: the one picked by hand, or (B14) the pack's own picture, fetched from where the pack keeps it.
  async function pick(source: Blob | undefined | (() => Promise<Blob | null>)) {
    if (!source || sending) return;
    setSending(true);
    let file: Blob | null;
    try {
      file = typeof source === 'function' ? await source() : source;
    } catch {
      file = null;
    }
    if (!file) {
      setSending(false);
      setFailedHere(true);
      return show({ text: PACK_PICTURE_UNREAD_WORDS, error: true });
    }
    let image: Blob;
    try {
      image = await shrinkMap(file);
    } catch (problem) {
      setSending(false);
      return show({ text: problem instanceof PhotoError ? problem.message : "Couldn't read that picture. Try a JPEG or PNG.", error: true });
    }
    const added = await runCommand(registry, db, user, addPlaceMap, { campaignId, place, title: map.title, image, packMap });
    if (!added.ok) {
      setSending(false);
      return show({ text: added.message, error: true });
    }
    const tied = await runCommand(registry, db, user, setPlaceMap, { campaignId, place, assetId: added.value });
    setSending(false);
    onChanged();
    // No toast (page 92 part 2, nfg-7g, 92-7): the map stands in its place; its Undo is the log's (`undoAddedMap`, the
    // same path). A refusal after the file was read keeps the error toast (late, 92-10).
    if (!tied.ok) show({ text: tied.message, error: true });
  }

  return (
    <>
      <MapWanted
        title={map.title}
        file={map.file}
        sending={sending}
        addLabel={packed ? '+ Map from the pack' : undefined}
        packed={!!packed}
        onAdd={() => (packed ? void pick(() => loadPackPicture(db, packed)) : picker.current?.click())}
        onChoose={packed && (fetchFailed || failedHere) ? () => picker.current?.click() : undefined}
      />
      <input
        ref={picker}
        type="file"
        accept="image/*"
        hidden
        aria-label={`Choose the map's file: ${map.file}`}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          void pick(file);
        }}
      />
    </>
  );
}

/** What a town's big map (#2250) is given to draw itself in the place of the map's pop-up. */
export interface TownMapGiven {
  source: MapSource;
  /** Whose map: the place's name, for a screen reader. */
  place: string;
  /** The eye of the map itself: the GM's. */
  eye?: ReactNode;
  /** The copy whose eye is open: the GM's. Null while it is closed or not read. */
  sharedId?: string | null;
  /** Where the numbers stand: the GM's. */
  pins?: readonly MapPin[] | undefined;
  onClose: () => void;
  onRetry: () => void;
}

/** The eye's name, read aloud as a switch with its state (ds-2). */
export const MAP_EYE_LABEL = 'The map shown to the players';

/**
 * The place's map on the GM's place page (the whole Scene's S13; mc-58 with the lead's ruling (c); page 11's frames
 * 1a, 1b, 2c, 4a, 4b, 4d; the eye, 5m-3). It reads the place's map, and reads it again whenever it changes (+ Map, its
 * Undo, the eye):
 *   no map: nothing (a place made by hand with none, or a pack place no map names);
 *   wanted: the row with "+ Map" (AddPlaceMap);
 *   added: the map tile, the picture alone (#1669; 97-G1; no locate: the party has no position on a map, so it opens
 *     whole, ruling (c)); a tap opens the pop-up with the eye beside the ✕;
 *   on a dungeon level whose pack has a picture of its own for the GM (#2044): the tile and the pop-up show that one;
 *   on a level that the app draws (`drawn`, #1864): the tile shows that, and a tap opens the GM's big map.
 * The eye shows players the place's own map, never one with labels: such a map has an eye only while players see it.
 * `upTrail` lets a spot show the map of the place it is in; `nameOf` names that place over the pop-up's title.
 * `keyOf` gives the key of the map of a pack place, by its entry id (FX3-6, fx3-6): the pop-up lists it beside the map.
 * `held`: the party has left, and the part only keeps its room (#2345, placeMapRoom.ts): its pop-up closes, and the page
 * that mounts it must hide it, eye and all, as `GmScenePage`'s `mapHeld` does. `onRead`
 * says, before the browser draws, that the place's map is read, or that its read failed.
 */
export function PlaceMapPart({
  db,
  user,
  campaignId,
  place,
  upTrail,
  nameOf,
  keyOf,
  onKey,
  town,
  onOpen,
  drawn: drawnNow = null,
  held = false,
  onRead,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  place: Pick<Place, 'id' | 'name' | 'version' | 'pack'>;
  held?: boolean;
  onRead?: (stands: boolean) => void;
  /** Opens the GM's big map in place of the pop-up (dungeon-maps DM4, #957): a level with a grid. The tile only opens it. */
  onOpen?: () => void;
  /** The tile of a level that the app draws (#1864), which stands where the level's own picture would; 'wait': not known yet. */
  drawn?: DrawnTileHere | 'wait' | null;
  upTrail?: UpTrail;
  /** The name of a pack place by its entry id (the place whose map a spot shows). */
  nameOf?: (entryId: string) => string | null;
  /** The key of the map that belongs to a pack place, by its entry id (the GM's map key, FX3-6). */
  keyOf?: (entryId: string) => readonly MapKeyRow[];
  /** A row of that key, or a number on the map (#2389), was tapped: its place's id in the pack. The map closes first. */
  onKey?: (entryId: string) => void;
  /** The town's own big map, in the place of the pop-up (#2250). */
  town?: (given: TownMapGiven) => ReactNode;
}) {
  const show = useToast();
  // Read again on each change: `round` moves on, and the reads below are keyed by it.
  const [round, setRound] = useState(0);
  const again = () => setRound((n) => n + 1);
  // The place's own key, and the read's: a read again keeps showing the last one until it comes (no blink).
  const placeKey = `${campaignId}:${place.id}:${place.pack?.packId ?? ''}:${place.pack?.entryId ?? ''}`;
  const key = `${placeKey}:${round}`;
  const [read, setRead] = useState<{ key: string; placeKey: string; state: PlaceMapRead | null } | null>(null);
  useEffect(() => {
    let live = true;
    void loadPlaceMap(db, campaignId, place, upTrail).then((state) => live && setRead({ key, placeKey, state }));
    return () => {
      live = false;
    };
    // The key names the place, its pack entry and the round; the page mounts this once the pack's places are read, so
    // the trail is the same for the place's key.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
  }, [db, key]);
  const state = read?.placeKey === placeKey ? read.state : null;
  const assetId = state?.kind === 'added' ? state.assetId : null;

  // B14 (p2p-27; Francis, 2026-11-24): the pack brought the map's picture, so the place has its map with no tap: tied
  // once a mount (packMapTie.ts), hidden, with no toast. While it runs, the spot says "Fetching the pack's map…"; if it
  // fails, throws or takes
  // longer than TIE_WAIT_MS, the toast says so and the row's "+ Map" tries again (after that row's Undo, this mount
  // doesn't tie it back). After an Undo of the tie (the toast's or the log's), the read says `undone` and nothing is tied
  // on its own again: the row's "+ Map" offers the pack's picture, one tap (review, 2026-11-24).
  // `tied`: the place this mount has tied (or tried to): until then a wanted map with the pack's picture is tied, and
  // nothing is drawn. A second run at once (the effect run twice) shares the first (tiePackMap).
  const [tied, setTied] = useState<{ placeKey: string; failed: string | null } | null>(null);
  const tying = state?.kind === 'wanted' && !!state.packed && !state.undone && isGm(user, campaignId) && tied?.placeKey !== placeKey;
  useEffect(() => {
    if (!tying || state?.kind !== 'wanted' || !state.packed) return;
    const { map, packed } = state;
    let settled = false;
    const settle = (failed: string | null) => {
      if (settled) return;
      settled = true;
      setTied({ placeKey, failed });
    };
    // A hung fetch gives way to "+ Map" (the tie, if it ends later, still shows the map: its read lands then).
    const timer = setTimeout(() => settle(PACK_PICTURE_UNREAD_WORDS), TIE_WAIT_MS);
    void (async () => {
      let failed: string | null = PACK_PICTURE_UNREAD_WORDS;
      try {
        const done = await tiePackMap(registry, db, user, campaignId, place, map.title, packed);
        failed = done.ok ? null : done.message;
        // Read again before the row could show: the map and the end of the run land together (no "+ Map" flash).
        const next = done.ok ? await loadPlaceMap(db, campaignId, place, upTrail) : null;
        if (next) setRead({ key: `${placeKey}:tied`, placeKey, state: next });
      } catch {
        // failed stays: "+ Map" tries again.
      } finally {
        clearTimeout(timer);
        settle(failed);
      }
    })();
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once a mount for the place, when its read asks for it
  }, [tying, placeKey]);
  // A failed tie's toast, once the row is drawn to try again. (A new place's failure follows a render with none, so
  // the same words for another place toast again: the message alone is the dependency.)
  const tieFailed = tied?.placeKey === placeKey ? tied.failed : null;
  useEffect(() => {
    if (tieFailed) show({ text: tieFailed, error: true });
  }, [tieFailed, show]);

  // The copy's eye and its file's link, once there is a copy.
  const [eye, setEye] = useState<{ key: string; assetId: string; shown: boolean | null } | null>(null);
  const [link, setLink] = useState<{ key: string; src: string | null } | null>(null);
  const [linkRound, setLinkRound] = useState(0);
  const assetKey = assetId ? `${assetId}:${round}` : '';
  const linkKey = assetId ? `${assetId}:${linkRound}` : '';
  useEffect(() => {
    if (!assetId) return;
    let live = true;
    void loadMapShown(db, assetId).then((shown) => live && setEye({ key: assetKey, assetId, shown }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key names the copy and the round
  }, [db, assetKey]);
  useEffect(() => {
    if (!assetId) return;
    let live = true;
    const path = assetPath(campaignId, assetId);
    void fileLinks(db, [path]).then((links) => live && setLink({ key: linkKey, src: links.get(path) ?? null }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key names the copy and the try
  }, [db, campaignId, linkKey]);
  const [open, setOpen] = useState(false);
  if (held && open) setOpen(false);
  const onKeyRow =
    onKey &&
    ((entryId: string) => {
      setOpen(false);
      onKey(entryId);
    });
  const { glow, glowClass } = useTapGlow();

  // A level's map file (DM-D #956; frame 82-7): the pack names the level's VTT file, and the level keeps no grid of
  // it yet, or the level keeps one whose size the pack doesn't give (#2429, #1864: the GM changes it there).
  // Read again with the place's map (`key`) and once the app keeps its own grid of the level (#1864); a read that fails counts as no file (the map shows as before).
  const gm = isGm(user, campaignId);
  const drawnGrid = drawnNow && drawnNow !== 'wait' ? drawnNow.gridId : '';
  const [levelRead, setLevelRead] = useState<{ key: string; placeKey: string; file: LevelFile | 'none' | null } | null>(null);
  useEffect(() => {
    if (!gm) return;
    let live = true;
    void loadLevelFile(db, place).then((file) => live && setLevelRead({ key, placeKey, file }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key names the place, its pack entry and the round
  }, [db, gm, key, drawnGrid]);
  const levelHere = levelRead?.placeKey === placeKey ? levelRead.file : undefined;
  const levelFile = levelHere && levelHere !== 'none' && levelFileShows(levelHere) ? levelHere : null;

  // The pack's own picture of the level (#2044); the map above stands in where the pack's files don't hold it.
  const levelPicture = usePackPicture(db, state?.level?.source ?? null, null);
  const level = state?.level && levelPicture.read?.state !== 'missing' ? { ...state.level, read: levelPicture.read } : null;

  // The app's own drawing of the level, unless the place shows the map of a place inside the level. The last one stays
  // while the next is read, and while the party has left.
  const [drawnKept, setDrawnKept] = useState(drawnNow === 'wait' ? null : drawnNow);
  if (drawnNow !== 'wait' && !held && drawnNow !== drawnKept) setDrawnKept(drawnNow);
  const trail = place.pack && upTrail ? upTrail(place.pack.entryId) : [];
  const mapFrom = state && state.kind !== 'none' ? (state.from ?? place.pack?.entryId) : undefined;
  const mapInside = mapFrom !== undefined && !!drawnKept && trail.includes(mapFrom) && trail.indexOf(mapFrom) < trail.indexOf(drawnKept.entryId);
  const drawn = onOpen && !mapInside ? drawnKept : null;
  const drawnToRead = drawnNow === 'wait' && !held && !drawn && state !== null && state.kind !== 'added' && !level;

  // A level's file brings its own picture, so the tile stands where "+ Map" would (nothing until the level is read).
  const levelToRead = state?.kind === 'wanted' && !level && !drawn && !tying && gm && levelHere === undefined;
  const allRead = read?.placeKey === placeKey && !levelToRead && !drawnToRead;
  useLayoutEffect(() => {
    if (allRead) onRead?.(state !== null && (state.kind !== 'none' || level !== null || drawn !== null || levelFile !== null));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each place read
  }, [allRead, placeKey]);

  if (!state || drawnToRead) return null;
  const levelSource: MapSource | null = level && { src: level.read?.state === 'ready' ? level.read.src : null, alt: level.alt, failed: level.read?.state === 'failed' };
  // The numbers that are taps: those of places the page knows by name, as the key lists no others.
  const tappable = (pins: readonly MapPin[] | undefined) => pins?.filter((pin) => !nameOf || nameOf(pin.locationId) !== null);
  const levelMap = (eyeButton?: ReactNode) =>
    drawn && onOpen ? (
      <DrawnTile level={drawn} onOpen={onOpen} />
    ) : level && levelSource ? (
      <>
        <MapTile source={levelSource} onOpen={onOpen ?? (() => setOpen(true))} onRetry={levelPicture.again} opensFailed={!!town} />
        {open && (town ? town({ source: levelSource, place: level.name, eye: eyeButton, pins: tappable(level.pins), onClose: () => setOpen(false), onRetry: levelPicture.again }) : <MapPopup source={levelSource} place={level.name} headTools={eyeButton} mapKey={keyOf?.(level.entryId)} onKey={onKeyRow} pins={tappable(level.pins)} onClose={() => setOpen(false)} onRetry={levelPicture.again} />)}
      </>
    ) : null;
  const addLevelFile = (title: string, shownAssetId: string | null) =>
    levelFile ? <AddLevelFile db={db} user={user} campaignId={campaignId} place={place} level={levelFile} title={title} shownAssetId={shownAssetId} onChanged={again} /> : null;
  if (state.kind === 'none')
    return (
      <>
        {levelMap()}
        {addLevelFile('', null)}
      </>
    );
  if (state.kind === 'wanted' && (level || drawn))
    return (
      <>
        {levelMap()}
        {addLevelFile(state.map.title, null)}
      </>
    );
  // While the pack's map is tied, its spot says so in one quiet line (B14 audit 2, Francis's words 2026-11-24).
  if (state.kind === 'wanted' && tying)
    return <MapWanted title={state.map.title} file={state.map.file} packed sending sendingWords="Fetching the pack's map…" onAdd={() => undefined} />;
  if (levelToRead) return null;
  if (state.kind === 'wanted' && levelFile) return addLevelFile(state.map.title, null);
  if (state.kind === 'wanted') return <AddPlaceMap db={db} user={user} campaignId={campaignId} place={place} map={state.map} packMap={place.pack ? { packId: place.pack.packId, mapId: state.map.id } : undefined} packed={state.packed} fetchFailed={!!tieFailed} onChanged={again} />;

  const linked = link && assetId && link.key.startsWith(`${assetId}:`) ? link : null;
  const source: MapSource = { src: linked?.src ?? null, alt: state.alt, failed: !!linked && !linked.src };
  const retry = () => {
    if (assetId) forgetFileLinks(assetPath(campaignId, assetId));
    setLinkRound((n) => n + 1);
  };
  // Kept until the eye's read again comes, so the switch doesn't flick back while it does. Null: not read yet, or the
  // read failed; no eye is drawn then (never a closed one the copy may not have), a retry where it failed.
  const known = eye?.assetId === assetId ? eye : null;
  const shown = known?.shown ?? null;

  // The eye (page 92 part 2, 92-6): no toast; it glows once and a second tap undoes it; the log keeps its Undo. A
  // refusal keeps the error toast (the switch gives no button to point at).
  const share = async (next: boolean) => {
    const done = await runCommand(registry, db, user, shareMap, { campaignId, assetId: state.assetId, shown: next });
    again();
    if (!done.ok) return show({ text: done.message, error: true });
    glow(state.assetId);
  };
  const eyeButton =
    state.gmOnly && shown === false ? null : shown !== null ? (
      <span className={glowClass('place-map__eye', state.assetId)}>
        <EyeToggle label={MAP_EYE_LABEL} shown={shown} onChange={(next) => void share(next)} />
      </span>
    ) : known ? (
      <button type="button" className="button-secondary" aria-label="Whether the players see the map couldn't be read. Try again" onClick={again}>
        Try again
      </button>
    ) : null;
  const whose = (state.from && nameOf?.(state.from)) || place.name;
  // The map's own place: the one a spot's map came from, or this place; a place made by hand has no key.
  const mapOwner = state.from ?? place.pack?.entryId;
  const mapKey = mapOwner ? keyOf?.(mapOwner) : undefined;

  return (
    <>
      {levelMap(eyeButton) ?? (
        <>
          <MapTile source={source} onOpen={onOpen ?? (() => setOpen(true))} onRetry={retry} opensFailed={!!town} />
          {open && (town ? town({ source, place: whose, eye: eyeButton, sharedId: shown ? state.assetId : null, pins: tappable(state.pins), onClose: () => setOpen(false), onRetry: retry }) : <MapPopup source={source} place={whose} headTools={eyeButton} mapKey={mapKey} onKey={onKeyRow} pins={tappable(state.pins)} onClose={() => setOpen(false)} onRetry={retry} />)}
        </>
      )}
      {addLevelFile(state.title, state.from ? null : state.assetId)}
    </>
  );
}

/** A player's map read that failed with nothing read before (PL9's failed read, in the map's place). */
export const MAP_UNREAD_WORDS = "Couldn't load the map. Check your connection and try again.";

/** The maps a player's groups see, as last read: `maps` null until a read has come; `failed` when the latest failed. */
export interface PlayersMapsRead {
  maps: ReadonlyMap<number, PlayersMap> | null;
  failed: boolean;
  retry: () => void;
}

/** The maps of a screen emptied by a refusal: none. */
const NO_MAPS: ReadonlyMap<number, PlayersMap> = new Map();

/**
 * The maps a player's groups see (P5; public.map_for_players). "Not read yet" (null) is kept apart from "read, none
 * shared" (an empty map); a failed read keeps the last good one, so the frame never blinks away on a network blip, and
 * with none says so (the caller's Try again calls `retry`). With `storeUser` (a player's own Scene, perf P2) they come
 * from the campaign store (the copy and title; the file and its link stay outside, pa-9); a refused read empties them.
 * Without it they are read here, again with the log and the group's signal.
 */
export function usePlayersMaps(db: Db, campaignId: string, player: boolean, storeUser: string | null = null): PlayersMapsRead {
  const scene = usePlayersScene(db, player ? storeUser : null, campaignId);
  const own = useMapsRead(db, campaignId, player && storeUser === null);
  if (storeUser === null) return own;
  return { maps: scene.status === 'refused' ? NO_MAPS : (scene.value?.maps ?? null), failed: scene.failed, retry: scene.retry };
}

/** The maps read on their own, again with the log and the group's signal. */
function useMapsRead(db: Db, campaignId: string, player: boolean): PlayersMapsRead {
  const logVersion = useLogVersion();
  const [round, setRound] = useState(0);
  const [read, setRead] = useState<{ maps: ReadonlyMap<number, PlayersMap> | null; failed: boolean }>({ maps: null, failed: false });
  useEffect(() => {
    if (!player) return;
    let live = true;
    void loadPlayersMaps(db, campaignId).then((maps) => live && setRead((was) => (maps ? { maps, failed: false } : { maps: was.maps, failed: true })));
    return () => {
      live = false;
    };
  }, [db, campaignId, player, logVersion, round]);
  return { ...read, retry: () => setRound((n) => n + 1) };
}

/**
 * The players' map (plan dec-9-the-players-scene P5; mc-37, mc-44, mc-44a, dp-1, dp-3; set 1's `01-08`, `01-08c`,
 * `01-08d`, approved 2026-11-12; page 18 PL1, PL5b) as the map tile (97-P1, 97-Q2; #1952): the
 * picture alone, cropped to fill it, and a tap opens the pop-up, which holds the title and the magnifiers, and the
 * caller's rings (#2390). It tells no player where the party is, so there is no locate tool and nothing to open it on.
 */
/** `onOpenScene`: the Player tab's tile (#1833), whose tap opens the Scene; without it, a tap opens the map. */
export function PlayersMapCard({ db, campaignId, map, label, onOpenScene, town }: { db: Db; campaignId: string; map: PlayersMap; label?: string; onOpenScene?: () => void; /** The town's own big map, in the place of the pop-up (#2250). */ town?: (given: TownMapGiven) => ReactNode }) {
  const [link, setLink] = useState<{ key: string; src: string | null } | null>(null);
  const [round, setRound] = useState(0);
  const [open, setOpen] = useState(false);
  const key = `${map.assetId}:${round}`;
  useEffect(() => {
    let live = true;
    const path = assetPath(campaignId, map.assetId);
    void fileLinks(db, [path]).then((links) => live && setLink({ key, src: links.get(path) ?? null }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key names the copy and the try
  }, [db, campaignId, key]);
  const linked = link?.key === key ? link : null;
  const source: MapSource = { src: linked?.src ?? null, alt: `${map.title || 'The map'}, the map`, failed: !!linked && !linked.src };
  const retry = () => {
    forgetFileLinks(assetPath(campaignId, map.assetId));
    setRound((n) => n + 1);
  };
  return (
    <>
      <MapTile source={source} label={label} onOpen={onOpenScene ?? (() => setOpen(true))} {...(onOpenScene ? { opens: 'open the Scene', failedNote: null } : {})} onRetry={retry} opensFailed={!!town} />
      {open && (town ? town({ source, place: map.title, onClose: () => setOpen(false), onRetry: retry }) : <PlayersMapPopup source={source} place={map.title} onClose={() => setOpen(false)} onRetry={retry} />)}
    </>
  );
}

/** The players' map, open: the caller's rings are asked for as it opens (#2390). */
function PlayersMapPopup(props: { source: MapSource; place: string; onClose: () => void; onRetry: () => void }) {
  return <MapPopup {...props} {...useMapRings()} />;
}

// A level's map file (dungeon-maps DM1, DM3; dxa-1, P-10; frame 82-7, approved 2026-12-10; DM-D #956) --------------

/** What a picked file came to: a map with its grid to keep, a picture alone, a map that is left out because the app draws
 *  the level better (#1866; `why` in words), or the words why it can't be used. */
export type PickedLevelFile =
  | { kind: 'leftOut'; lines: string[]; why: string }
  | { kind: 'map'; lines: string[]; picture: Blob; grid: LevelFileGrid }
  | { kind: 'picture'; picture: Blob }
  | { kind: 'error'; words: string };

/** A picture's base64 as a file to send. */
const blobOf = (picture: { type: string; base64: string }) => new Blob([Uint8Array.from(atob(picture.base64), (c) => c.charCodeAt(0))], { type: picture.type });

/**
 * Reads a file the GM picked for a level (82-7): a picture (any image) is a picture alone; else the file is read as a
 * VTT file, its size checked against the app's picture limit before it is read. Nothing is saved here.
 */
export async function readLevelFile(file: Blob, level: Pick<LevelFile, 'squareFeet' | 'secrets' | 'drawnSize'>): Promise<PickedLevelFile> {
  if (file.type.startsWith('image/')) return { kind: 'picture', picture: file };
  if (file.size > MAX_INPUT_BYTES) return { kind: 'error', words: tooLargeWords(MAX_INPUT_BYTES) };
  let text: string;
  try {
    text = await file.text();
  } catch {
    return { kind: 'error', words: NOT_A_MAP_FILE };
  }
  const read = readVtt(text, { maxBytes: MAX_INPUT_BYTES, ...(level.squareFeet ? { squareFeet: level.squareFeet } : {}) });
  if (read.kind === 'error') return read;
  if (read.kind === 'picture') return { kind: 'picture', picture: blobOf(read.picture) };
  const why = fileLeftOut(read, level.drawnSize);
  if (why) return { kind: 'leftOut', lines: levelFileLines(read, level.secrets), why };
  const grid = levelFileGrid(read, level.secrets, MAP_SIZE);
  if ('words' in grid) return { kind: 'error', words: grid.words };
  return { kind: 'map', lines: levelFileLines(read, level.secrets), picture: blobOf(read.picture), grid };
}

/** What keeping a level's file did, for its one Undo: the shown map hidden (that run's request), the tie, the grid. */
export interface KeptLevelFile {
  hid?: string;
  tie?: ChangeTarget | null;
  grid?: ChangeTarget | null;
}

/**
 * Keeps a picked file for a level, in one tap (82-7's "Use this map" or "Use it as a picture"): the level's own map,
 * if players see it, is hidden from them first (the database keeps no grid beside a map players see; the driver's
 * ruling on DM-C's ⚑, after the fog rule: they see a level through its fog); then the picture, made smaller as a
 * pack's map is, becomes the campaign's copy (place.addMap, hidden) tied to the level (place.setMap); then, for a map,
 * its grid is kept beside it (place.addGrid), a square's feet the pack's or `feet`, what the GM typed. Stops at the first refusal; `done` says what ran, for the Undo.
 */
export async function keepLevelFile(
  db: Db,
  user: CurrentUser,
  campaignId: string,
  place: Pick<Place, 'id' | 'name' | 'version' | 'pack'>,
  title: string,
  shownAssetId: string | null,
  picked: Extract<PickedLevelFile, { kind: 'map' | 'picture' }>,
  feet: number | null,
): Promise<{ ok: true; done: KeptLevelFile } | { ok: false; message: string; done: KeptLevelFile }> {
  const done: KeptLevelFile = {};
  const size = picked.kind === 'map' ? (picked.grid.feet ?? feet) : null;
  if (picked.kind === 'map' && size === null) return { ok: false, message: noFeetWords('').title, done };
  let image: Blob;
  try {
    image = await shrinkMap(picked.picture);
  } catch (problem) {
    return { ok: false, message: problem instanceof PhotoError ? problem.message : UNREADABLE_MAP_PICTURE, done };
  }
  if (shownAssetId) {
    const shown = await loadMapShown(db, shownAssetId);
    if (shown === null) return { ok: false, message: "Couldn't check whether players see this level's map. Nothing was added. Try again.", done };
    if (shown) {
      const requestId = crypto.randomUUID();
      const hidden = await runCommand(registry, db, user, shareMap, { campaignId, assetId: shownAssetId, shown: false }, { requestId });
      if (!hidden.ok) return { ok: false, message: hidden.message, done };
      done.hid = requestId;
    }
  }
  // With no `packMap`, whatever map the pack names here: this is the map file's own picture, which may show its secrets.
  const added = await runCommand(registry, db, user, addPlaceMap, { campaignId, place, title, image });
  if (!added.ok) return { ok: false, message: added.message, done };
  const tied = await runCommand(registry, db, user, setPlaceMap, { campaignId, place, assetId: added.value });
  if (!tied.ok) return { ok: false, message: tied.message, done };
  done.tie = tied.target ?? null;
  if (picked.kind === 'map' && size !== null) {
    const kept = await runCommand(registry, db, user, addLevelGrid, { campaignId, placeId: place.id, assetId: added.value, ...picked.grid, feet: size });
    if (!kept.ok) return { ok: false, message: kept.message, done };
    done.grid = kept.target ?? null;
    // Its doors go with it (#1791); one that doesn't go is sent again when the GM stands on the level or opens its map.
    const dungeon = await loadBigMapLevels(db, campaignId, place);
    if (dungeon && dungeon !== 'none') await sendLevelDoors(db, user, campaignId, dungeon);
  }
  return { ok: true, done };
}

/** Whether keeping a level's file ran any step that its Undo takes back. */
export const keptAnything = (done: KeptLevelFile) => !!(done.hid || done.tie !== undefined || done.grid !== undefined);

/**
 * The one Undo of a level's file: the grid, then the tie, then the hide, each its own line's undo, newest first (the
 * old map tied again, and shown again if it was). Stops at the first that fails, with its words; null when all went.
 */
export async function undoLevelFile(db: Db, user: CurrentUser, campaignId: string, done: KeptLevelFile): Promise<string | null> {
  const undoLine = async (eventId: string | null): Promise<string | null> => {
    if (!eventId) return COULD_NOT_UNDO;
    const undone = await runCommand(registry, db, user, undoChange, { campaignId, eventId, authorUserId: user.id });
    return undone.ok ? null : undone.message;
  };
  const latest = async (type: string, on: ChangeTarget | null) => {
    const found = on ? await findLatestChange(db, campaignId, type, user.id, on) : null;
    return found?.kind === 'found' ? found.eventId : null;
  };
  if (done.grid !== undefined) {
    const failed = await undoLine(await latest(addLevelGrid.name, done.grid));
    if (failed) return failed;
  }
  if (done.tie !== undefined) {
    const failed = await undoLine(await latest(setPlaceMap.name, done.tie));
    if (failed) return failed;
  }
  if (done.hid) return undoLine(await shareEventOf(db, campaignId, done.hid));
  return null;
}


/** The level file's toast once kept (82-7; 06): the one place a map add still says so, as its Undo also shows the map
 * players saw again (a ⚑ for sitting C after page 92's fewer toasts took "+ Map"'s away). */
const mapAddedWords = (placeName: string) => `Map added (hidden): ${placeName.trim() || 'this place'}`;

/** How long the box waits after the last tap or key before it saves, so ten taps are one change and one line. */
export const FEET_PAUSE_MS = 1000;

/**
 * "Feet in one square" of a level that keeps its map (tsr-34, #2429): the size it has now; a change saves itself after a
 * pause, or when the GM leaves the row. What is no size says why and goes back. The log's line has the Undo.
 */
export function LevelSquareFeet({ db, user, campaignId, grid, onChanged }: { db: Db; user: CurrentUser; campaignId: string; grid: { id: string; feet: number }; onChanged: () => void }) {
  const show = useToast();
  const blocked = useBlockedSheet();
  const row = useRef<HTMLDivElement>(null);
  // What is typed and not read back yet; null shows the size the level has.
  const [typed, setTyped] = useState<string | null>(null);
  const pending = useRef<{ feet: number; timer: ReturnType<typeof setTimeout> } | null>(null);
  // One save at a time, so an earlier one never lands last.
  const saves = useRef<Promise<void>>(Promise.resolve());
  const saveNow = () => {
    if (!pending.current) return;
    const { feet, timer } = pending.current;
    clearTimeout(timer);
    pending.current = null;
    saves.current = saves.current.then(async () => {
      const done = await runCommand(registry, db, user, setGridFeet, { campaignId, gridId: grid.id, feet });
      if (!done.ok) {
        setTyped(null);
        show({ text: done.message, error: true });
      }
      onChanged();
    });
  };
  const change = (text: string) => {
    if (pending.current) clearTimeout(pending.current.timer);
    pending.current = null;
    setTyped(text);
    const feet = typedFeet(text);
    if (feet !== null) pending.current = { feet, timer: setTimeout(saveNow, FEET_PAUSE_MS) };
  };
  // The page left before the pause ends: saved all the same.
  const leave = useRef(saveNow);
  useEffect(() => {
    leave.current = saveNow;
  });
  useEffect(() => () => leave.current(), []);
  // Once the size read again is the one typed, what is typed has done its work.
  const [seen, setSeen] = useState(grid.feet);
  if (seen !== grid.feet) {
    setSeen(grid.feet);
    if (typed !== null && typedFeet(typed) === grid.feet) setTyped(null);
  }
  const value = typed ?? String(grid.feet);
  return (
    <div ref={row}>
      <SquareFeet
        value={value}
        onChange={change}
        onStep={(by) => {
          const next = stepFeet(value, by);
          if ('limit' in next) blocked.explain(next.limit, '', tappedButton());
          else change(String(next.feet));
        }}
        onLeave={() => {
          if (typedFeet(value) !== null) return saveNow();
          const { title } = noFeetWords('0');
          setTyped(null);
          blocked.explain(title, `It stays ${grid.feet} ft.`, row.current?.querySelector('input'));
        }}
      />
      {blocked.sheet}
    </div>
  );
}

/**
 * "Add the map file" on a level (82-7): the tile, the file picker, the pop-up of what the file holds, and the keep
 * with its toast and one Undo. A file that can't be used says why in a toast that goes by itself; nothing is saved.
 */
export function AddLevelFile({
  db,
  user,
  campaignId,
  place,
  level,
  title,
  shownAssetId,
  onChanged,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  place: Pick<Place, 'id' | 'name' | 'version'>;
  level: LevelFile;
  /** The copy's name: the pack map's title where it names one ('' gives the place's name). */
  title: string;
  /** The level's own map copy, which is hidden first if players see it. */
  shownAssetId: string | null;
  onChanged: () => void;
}) {
  const show = useToast();
  const picker = useRef<HTMLInputElement>(null);
  const [sending, setSending] = useState<string | null>(null);
  const [found, setFound] = useState<{ fileName: string; picked: Exclude<PickedLevelFile, { kind: 'error' }> } | null>(null);

  const undo = async (done: KeptLevelFile) => {
    const failed = await undoLevelFile(db, user, campaignId, done);
    onChanged();
    if (failed) show({ text: failed, error: true });
  };

  async function read(file: File | undefined) {
    if (!file || sending) return;
    setSending('Reading the file…');
    const picked = await readLevelFile(file, level);
    setSending(null);
    if (picked.kind === 'error') return show({ text: picked.words, error: true });
    setFound({ fileName: file.name, picked });
  }

  async function use(feet: number | null) {
    if (!found || found.picked.kind === 'leftOut') return;
    const { picked } = found;
    setFound(null);
    setSending('Adding the map…');
    const kept = await keepLevelFile(db, user, campaignId, place, title, shownAssetId, picked, feet);
    setSending(null);
    onChanged();
    const onUndo = keptAnything(kept.done) ? () => void undo(kept.done) : undefined;
    if (!kept.ok) return show({ text: kept.message, error: true, ...(onUndo ? { onUndo } : {}) });
    show({ text: mapAddedWords(place.name), ...(onUndo ? { onUndo } : {}) });
  }

  return (
    <>
      <LevelFileTile
        file={level.file}
        sending={sending !== null}
        sendingWords={sending ?? undefined}
        feet={level.grid && !level.squareFeet && <LevelSquareFeet key={level.grid.id} db={db} user={user} campaignId={campaignId} grid={level.grid} onChanged={onChanged} />}
        onAdd={() => picker.current?.click()}
      />
      <input
        ref={picker}
        type="file"
        hidden
        aria-label={`Choose the level's map file: ${level.file ?? ''}`}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          void read(file);
        }}
      />
      {found && (
        <LevelFileFound
          fileName={found.fileName}
          found={found.picked.kind === 'map' ? { kind: 'map', lines: found.picked.lines, rooms: level.rooms, asksFeet: found.picked.grid.feet === null } : found.picked}
          onPickAnother={() => {
            setFound(null);
            picker.current?.click();
          }}
          onUse={(feet) => void use(feet)}
          onClose={() => setFound(null)}
        />
      )}
    </>
  );
}
