// The GM's big map, wired (dungeon-maps DM4, DM5, DM9; #957 and #958, the screen halves; frames 82-2, 82-2 W, 82-2 D,
// 82-2 K, 82-12 of december/82, redrawn and approved 17 Dec 2026). Opened by the dungeon place page's map tile and, in
// a dungeon mode on a level with a grid, by Move on (DM4). It reads the dungeon's levels and their grids, the moves
// and reveals, the turn's distance and the group's lights (bigMap.ts), and draws `BigMap` (src/ui/DungeonMapParts.tsx).
//   * A marker dragged, or a square tapped when zoomed in, walks the shortest open path (gridPath.ts): `party.step`
//     with the squares it clears (`fogCleared`, gridFog.ts: as far as the group's brightest light reaches, a room whole
//     on entering, with no light only the path). Past the turn's distance the foot warns; nothing is blocked.
//   * A stop in a numbered room makes that room the group's place (`place.set`, P-3); in a corridor the level stays.
//   * The toast says the move with Undo, which takes back the place first, then the move (its cleared squares with it:
//     the database's union of live moves). The log's Undo of each line does the same, one line at a time.
// Seams: `tools` after Key, `footSlot` in the foot. #959 fills them from DungeonMapReveal.tsx: Reveal (82-4) and the
// Players' view switch (82-2 P), and sends the players' copy of each level whose explored or revealed squares changed
// (sb-1). #960: Take the stairs? (82-5) and putting a group anywhere (82-9) are DungeonMapWays.tsx's; Move on in the
// head (`onWays`) opens the ways list (Somewhere else, the ways on, Leave).
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { assetPath, fileLinks, forgetFileLinks } from '../core/files.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest, type ChangeTarget } from '../core/undo.ts';
import {
  BIG_MAP_WORDS,
  dimRuns,
  exploredOn,
  footLine,
  loadBigMapLevels,
  loadRevealed,
  markersOf,
  roomAt,
  roomMiddle,
  type BigMapLevels,
} from '../modules/expedition/bigMap.ts';
import { groupArrived } from '../modules/expedition/arrival.ts';
import { stepParty, type Square } from '../modules/expedition/dungeonMaps.ts';
import { turnFeet } from '../modules/expedition/gridFeet.ts';
import { fogCleared, sightGrid, sightRadius } from '../modules/expedition/gridFog.ts';
import { shortestPath, walkGrid } from '../modules/expedition/gridPath.ts';
import type { MapKeyRow } from '../modules/expedition/mapKey.ts';
import type { PerStepMovement } from '../modules/expedition/modes.ts';
import { loadReadablePlaceEntry, setPlace } from '../modules/expedition/placePlay.ts';
import type { Traveller } from '../modules/expedition/travel.ts';
import { turnDistance } from '../modules/expedition/turnDistance.ts';
import { BigMap, BigMapKey, KeyButton } from '../ui/DungeonMapParts.tsx';
import { StepIcon } from '../ui/icons.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useLogChanged, useLogVersion } from './campaignLog.tsx';
import { registry } from './services.ts';
import { whyNotUndone } from './undoWords.ts';
import { usePlayersPicture } from './usePlayersPicture.tsx';
import { COPY_FAILED_WORDS, PlayersViewSwitch, usePlayersCopies, usePlayersView, useLiveReveals, type CopyMaker } from './DungeonMapReveal.tsx';
import { RevealTool } from './RevealTool.tsx';
import { REVEAL_WORDS } from '../modules/expedition/playersMap.ts';
import { useLevelWays } from './DungeonMapWays.tsx';
import { loadMapRead, type MapRead } from './dungeonMapRead.ts';
import { DOORS_FAILED_WORDS, useSentDoors } from './useLevelDoors.ts';
import { countTreasureOnArrival } from './partyXpFeed.ts';

const sameSquare = (a: Square, b: Square) => a[0] === b[0] && a[1] === b[1];

export function DungeonMap({
  db,
  user,
  campaignId,
  place,
  group,
  perStep,
  members,
  turnAt,
  keyOf,
  tools,
  footSlot,
  onClose,
  onChanged,
  onWays,
  makeCopy,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  /** The group's place (a level, or a room on one). */
  place: { pack?: { packId: string; entryId: string } | null };
  group: number;
  /** The mode's per-turn movement and the group's members: the turn's distance (DT1). */
  perStep: PerStepMovement | null;
  members: readonly Traveller[];
  /** The clock's seconds: the turn whose feet count. */
  turnAt: number;
  /** A level's key, by its pack entry id (mapKeyOf). */
  keyOf: (entryId: string) => readonly MapKeyRow[];
  /** After Key in the head: #959's Reveal. */
  tools?: ReactNode;
  /** In the foot: #959's Players' view switch. */
  footSlot?: ReactNode;
  onClose: () => void;
  /** A move was made or undone: the page reads its place again. */
  onChanged?: () => void;
  /** Move on's ways list (Somewhere else, the ways on, Leave): the big map's Move on button opens it. */
  onWays?: () => void;
  /** How the players' copy is made (#959, sb-1): the device's canvas, unless a test gives its own. */
  makeCopy?: CopyMaker;
}) {
  const show = useToast();
  const logVersion = useLogVersion();
  const logChanged = useLogChanged();
  const [round, setRound] = useState(0);
  const again = useCallback(() => setRound((n) => n + 1), []);
  const [read, setRead] = useState<MapRead | 'none' | null | undefined>(undefined);
  const packKey = `${place.pack?.packId ?? ''}:${place.pack?.entryId ?? ''}`;
  useEffect(() => {
    let live = true;
    void loadMapRead(db, user.id, campaignId, place, group).then((found) => live && setRead(found));
    return () => {
      live = false;
    };
    // The key names the place; the round and the log read it again.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
  }, [db, user.id, campaignId, packKey, group, round, logVersion]);

  // The level shown: the place's, until a level button picks another.
  const [picked, setPicked] = useState<number | null>(null);
  const loaded = read && read !== 'none' ? read : null;
  const index = picked ?? loaded?.levels.at ?? 0;
  const level = loaded?.levels.levels[index] ?? null;
  const grid = level?.grid ?? null;

  // The level's reveals and its picture's link.
  const [revealed, setRevealed] = useState<{ gridId: string; value: Square[] | null } | null>(null);
  useEffect(() => {
    if (!grid) return;
    let live = true;
    void loadRevealed(db, grid.id).then((value) => live && setRevealed({ gridId: grid.id, value }));
    return () => {
      live = false;
    };
  }, [db, grid, round, logVersion]);
  const [link, setLink] = useState<{ assetId: string; src: string | null } | null>(null);
  const [linkRound, setLinkRound] = useState(0);
  const assetId = grid?.assetId ?? null;
  useEffect(() => {
    if (!assetId) return;
    let live = true;
    const path = assetPath(campaignId, assetId);
    void fileLinks(db, [path]).then((links) => live && setLink({ assetId, src: links.get(path) ?? null }));
    return () => {
      live = false;
    };
  }, [db, campaignId, assetId, linkRound]);

  // #959: the live reveals (Reveal's rows, the players' copy), the Players' view (never stored) and the copy sent.
  const reads = `${round}:${logVersion}`;
  const reveals = useLiveReveals(db, campaignId, reads);
  const [playersView, setPlayersView] = useState(false);
  const seen = usePlayersView(db, grid?.id ?? null, group, playersView, reads);
  const picture = usePlayersPicture({ db, campaignId, level: seen?.found ? level : null, moves: loaded?.moves ?? null, reveals, group, make: makeCopy });
  const copies = usePlayersCopies({ db, user, campaignId, levels: loaded?.levels.levels ?? null, moves: loaded?.moves ?? null, reveals, views: loaded?.views ?? null, groups: loaded?.groups ?? null, make: makeCopy, onTied: again });

  // #1791: which door is which way, sent before anything players see of the levels.
  const doors = useSentDoors(db, user, campaignId, loaded?.levels ?? null);

  // The grid read once a level: the path's walls (an unfound secret door is one too) and the sight's (closed doors too).
  const shapes = useMemo(() => (grid && level ? { open: walkGrid(grid, level.unfound), sight: sightGrid(grid) } : null), [grid, level]);
  const busy = useRef(false);
  const [keyOpen, setKeyOpen] = useState(false);
  // The squares of this device's last walk, start first: drawn as the path walked (82-2), until another move.
  const [walked, setWalked] = useState<Square[] | null>(null);

  // The read failed, or the place is on no level: say so and close (the tile and Move on fall back to what is built).
  useEffect(() => {
    if (read === null) {
      show({ text: "Couldn't load the dungeon's map. Check your connection and try again.", error: true });
      onClose();
    } else if (read === 'none') onClose();
  }, [read, show, onClose]);
  // #960: Take the stairs? and putting a group anywhere (DungeonMapWays.tsx).
  const ways = useLevelWays({
    db,
    user,
    campaignId,
    group,
    levels: loaded?.levels ?? null,
    moves: loaded?.moves ?? [],
    radii: loaded?.radii ?? [],
    index,
    keyOf,
    busyRef: busy,
    arrived: (at) => {
      setWalked(null);
      setPicked(at);
      again();
      logChanged();
      onChanged?.();
    },
    undo: (steps) => void undoMove(steps),
  });
  if (!loaded || !level) return null;

  const moves = loaded.moves;
  const markers = grid ? markersOf(moves).filter((m) => m.gridId === grid.id) : [];
  const distance = turnDistance(perStep, members, loaded.familiar);
  const figure = distance?.kind === 'figure' ? distance : null;
  const unit = figure?.unit ?? 'ft';
  const feet = turnFeet(moves, group, turnAt, figure ? figure.distance : null);
  const radius = grid ? sightRadius(loaded.radii, grid.feet) : null;
  const reveal = revealed?.gridId === grid?.id ? revealed?.value : null;
  const explored = grid ? exploredOn(moves, grid.id) : [];
  const { unfound } = level;
  const own = markers.find((m) => m.group === group) ?? null;
  // The last live step of a marker on this level, drawn as its path.
  const notes = [...(grid && !own ? [BIG_MAP_WORDS.noMarker] : []), ...(grid && radius === null ? [BIG_MAP_WORDS.noLight] : []), ...(copies.failed ? [COPY_FAILED_WORDS] : []), ...(doors.failed ? [DOORS_FAILED_WORDS] : [])];

  const pathTo = (g: number, to: Square): Square[] | null => {
    const from = markers.find((m) => m.group === g)?.at;
    if (!from || !shapes) return null;
    const found = shortestPath(shapes.open, from, to);
    return found.kind === 'path' ? [from, ...found.squares] : null;
  };

  /** The marker of group `g` walks to `to`: the path, its fog, party.step, and a room's place. */
  async function walk(g: number, to: Square) {
    if (!grid || !shapes || busy.current || !loaded || !level) return;
    const from = markers.find((m) => m.group === g)?.at;
    if (!from || sameSquare(from, to)) return;
    const found = shortestPath(shapes.open, from, to);
    if (found.kind === 'none') return show({ text: found.why === 'long' ? BIG_MAP_WORDS.tooLong : BIG_MAP_WORDS.noPath, error: true });
    const squares = found.squares;
    const explored = fogCleared({ sight: shapes.sight, rooms: level.rooms, path: [from, ...squares], radius, explored: exploredOn(moves, grid.id, g) });
    busy.current = true;
    const stepped = await runCommand(registry, db, user, stepParty, { campaignId, group: g, gridId: grid.id, path: squares, explored });
    if (!stepped.ok) {
      busy.current = false;
      return show({ text: stepped.message, error: true });
    }
    // A stop in a numbered room makes it the group's place (P-3); a corridor keeps the level, and a stop in a corridor
    // after a room makes the level the place again (review of PR 972, finding 6), under the same Undo.
    const room = roomAt(level.rooms, to);
    const placeEntryId = room?.entryId ?? (roomAt(level.rooms, from) ? level.entryId : null);
    const entry = placeEntryId && loaded.levels.packId ? await loadReadablePlaceEntry(db, loaded.levels.packId, placeEntryId) : null;
    const moved = entry ? await runCommand(registry, db, user, setPlace, { campaignId, group: g, name: '', packEntry: entry }) : null;
    busy.current = false;
    groupArrived({ registry, db, user, campaignId, group: g }, moved, countTreasureOnArrival);
    setWalked(g === group ? [from, ...squares] : null);
    again();
    logChanged();
    onChanged?.();
    const steps: { name: string; target: ChangeTarget | null }[] = [
      ...(moved?.ok ? [{ name: setPlace.name, target: moved.target ?? null }] : []),
      { name: stepParty.name, target: stepped.target ?? null },
    ];
    if (moved && !moved.ok) show({ text: moved.message, error: true });
    show({
      text: BIG_MAP_WORDS.stepped(squares.length * grid.feet, unit, moved?.ok && entry && room ? entry.name : null),
      onUndo: () => void undoMove(steps),
    });
    ways.offer(g, index, to);
  }

  /** The toast's Undo: the place first, then the move (its cleared squares go with it). */
  async function undoMove(steps: readonly { name: string; target: ChangeTarget | null }[]) {
    setWalked(null);
    for (const step of steps) {
      const undone = await undoLatest(registry, db, user, campaignId, step.name, step.target);
      const why = whyNotUndone(undone);
      if (why) {
        show({ text: why, error: true });
        break;
      }
    }
    again();
    logChanged();
    onChanged?.();
  }

  const linked = link && link.assetId === assetId ? link : null;
  const keyRows = keyOf(level.entryId);
  return (
    <>
      <BigMap
        dungeon={loaded.levels.dungeon}
        level={level.name}
        levels={loaded.levels.levels.map((l, i) => ({ name: l.name, current: i === index }))}
        onLevel={(i) => {
          setPicked(i);
          setWalked(null);
        }}
        tools={
          keyRows.length > 0 || tools || (grid && reveals) || onWays ? (
            <>
              {onWays && (
                <button type="button" className="button-secondary big-map__tool" onClick={onWays}>
                  <StepIcon name="travel" size={20} />
                  {BIG_MAP_WORDS.waysOn}
                </button>
              )}
              {keyRows.length > 0 && <KeyButton onOpen={() => setKeyOpen(true)} />}
              {tools}
              {grid && reveals && (
                <RevealTool db={db} user={user} campaignId={campaignId} dungeon={loaded.levels} index={index} reveals={reveals} moves={loaded.moves} keyOf={keyOf} onChanged={() => (again(), logChanged())} />
              )}
            </>
          ) : undefined
        }
        source={picture?.src ? { src: picture.src, alt: `${level.name}, the map` } : { src: linked?.src ?? null, alt: `${level.name}, the map`, failed: !!linked && !linked.src }}
        emptyWords={grid ? undefined : BIG_MAP_WORDS.noGrid}
        grid={
          grid && seen
            ? {
                width: grid.width,
                height: grid.height,
                pixels: grid.pixels,
                doors: seen.doors,
                unfound: new Set<number>(),
                painted: picture?.src ? undefined : { doors: grid.doors.filter((_, i) => unfound.has(i)), grid },
                rooms: [],
                dim: picture?.src ? [] : dimRuns(grid.width, grid.height, picture?.cleared ?? seen.squares),
                fog: 'dark',
              }
            : grid
            ? {
                width: grid.width,
                height: grid.height,
                pixels: grid.pixels,
                doors: grid.doors,
                unfound,
                rooms: level.rooms.map((r) => ({ key: r.key, at: roomMiddle(r) })),
                dim: dimRuns(grid.width, grid.height, [...explored, ...(reveal ?? [])]),
              }
            : null
        }
        markers={seen ? seen.markers : markers}
        group={group}
        path={!seen && walked && own && sameSquare(walked[walked.length - 1] ?? [-1, -1], own.at) ? walked : null}
        pathTo={seen ? undefined : pathTo}
        onDrop={seen ? undefined : (g, to) => void walk(g, to)}
        onPlace={seen ? undefined : (g, to) => void (sameSquare(markers.find((m) => m.group === g)?.at ?? [-1, -1], to) || ways.putDown(g, to))}
        onTap={seen ? undefined : (to) => void (own ? walk(group, to) : ways.putDown(group, to))}
        tapAnyZoom={!own}
        foot={seen ? { words: REVEAL_WORDS.playersViewLine, past: false } : grid ? footLine(feet, figure ? figure.distance : null, unit) : null}
        notes={seen ? [] : notes}
        footSlot={
          grid || footSlot ? (
            <>
              {grid && <PlayersViewSwitch on={playersView} onChange={setPlayersView} />}
              {footSlot}
            </>
          ) : undefined
        }
        legendSecret={!seen && unfound.size > 0}
        legend={!seen}
        onClose={onClose}
        onRetry={() => {
          if (assetId) forgetFileLinks(assetPath(campaignId, assetId));
          setLinkRound((n) => n + 1);
        }}
      />
      {keyOpen && <BigMapKey level={level.name} rows={keyRows} onClose={() => setKeyOpen(false)} />}
      {ways.sheets}
    </>
  );
}

/** What the GM's place page knows of the map where the party stands (`useBigMapHere`). */
export interface BigMapHere {
  /** The big map opens here (DM4): the place is on a dungeon level that keeps a grid. */
  opens: boolean;
  /** The dungeon, once its doors are with the database: only then are its held pictures made (`HeldPictures`). `readAt`:
   *  when its read began (`performance.now()`). */
  doorsSent: { dungeon: BigMapLevels; readAt: number } | null;
}

/**
 * Whether the big map opens here (DM4): the place is on a dungeon level that keeps a grid. Read only while `on` (a
 * dungeon mode, the party's own place), again with the log. Not until read, and not when it can't be read: the map tile
 * and Move on then stay as built. The dungeon's doors are sent from here too (`useSentDoors`): the GM stands in it.
 */
export function useBigMapHere(db: Db, user: CurrentUser, campaignId: string, place: { pack?: { packId: string; entryId: string } | null } | null, on: boolean): BigMapHere {
  const logVersion = useLogVersion();
  const packKey = place?.pack ? `${place.pack.packId}:${place.pack.entryId}` : '';
  const [here, setHere] = useState<{ key: string; dungeon: BigMapLevels | null; readAt: number } | null>(null);
  useEffect(() => {
    if (!on || !place?.pack) return;
    let live = true;
    const readAt = performance.now();
    void loadBigMapLevels(db, campaignId, place).then((found) => live && setHere({ key: packKey, dungeon: found && found !== 'none' ? found : null, readAt }));
    return () => {
      live = false;
    };
    // The key names the place.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
  }, [db, campaignId, packKey, on, logVersion]);
  const dungeon = on && here?.key === packKey ? here.dungeon : null;
  const { sent } = useSentDoors(db, user, campaignId, dungeon);
  return { opens: !!dungeon?.levels[dungeon.at]?.grid, doorsSent: sent && dungeon && here ? { dungeon, readAt: here.readAt } : null };
}
