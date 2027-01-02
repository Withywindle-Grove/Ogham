// The GM's map of a dungeon level, wired (spec scene-build, SB20 and SB22; page 97, 97-G60 to G66, approved 2026-12-22;
// #1792). Opened by the dungeon place page's map tile and, in a dungeon on a level with a grid, by Travel. It draws
// `GmDungeonMap` (src/ui/GmDungeonMap.tsx) from what `loadMapRead` reads.
//   * A drag, or a tap on a square when zoomed in, sets the group's plan (`plan.set`); the marker stays. A plan that ends
//     on a way between levels can take it: the stair's small group. Clear removes the plan (`plan.clear`), and puts a
//     player's line away.
//   * Next turn is the strip's own (`onNextTurn`): it carries out every group's plan with the clock's step
//     (turnPlans.ts). The map closes once the clock has moved; a turn that did not go leaves it open.
//   * Whether this map opens where the party stands is useBigMapHere.tsx's; put down anywhere is DungeonMapWays.tsx's; the
//     eyes are mapEyes.tsx's; the close after a turn is useCloseAfterTurn.ts's; the Players' view is DungeonMapReveal.tsx's;
//     the doors and the players' copies of each level (sb-1), sent from here, are useMapSends.ts's; a tap on a door is
//     useGmDoor.tsx's.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { dimRuns, exploredOn, loadRevealed, markersOf, waysAt } from '../modules/expedition/bigMap.ts';
import { BIG_MAP_WORDS, feetLeft, squaresWithin, type PlanStop, levelWithoutGrid, wayWithoutGrid } from '../modules/expedition/bigMapWords.ts';
import { levelNow } from '../modules/expedition/doorsStanding.ts';
import type { Square } from '../modules/expedition/dungeonMaps.ts';
import { setTurnFamiliar } from '../modules/expedition/dungeonTurn.ts';
import { turnFeet } from '../modules/expedition/gridFeet.ts';
import { sightRadius } from '../modules/expedition/gridFog.ts';
import { shortestPath } from '../modules/expedition/gridPath.ts';
import { clearGroupPlan, setGroupPlan, type GroupPlan } from '../modules/expedition/groupPlans.ts';
import { KEPT_SOURCES } from '../modules/expedition/levelPictures.ts';
import type { MapKeyRow } from '../modules/expedition/mapKey.ts';
import type { PerStepMovement } from '../modules/expedition/modes.ts';
import type { DrawnLine } from '../modules/expedition/planLine.ts';
import { playersDoors } from '../modules/expedition/playersLine.ts';
import { putAwaySceneSuggestion } from '../modules/expedition/sceneSuggestions.ts';
import type { Traveller } from '../modules/expedition/travel.ts';
import { distanceFigure, turnDistance } from '../modules/expedition/turnDistance.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { GmDungeonMap, type DrawnPlan, type StairGroup } from '../ui/GmDungeonMap.tsx';
import { sayFailed, tappedButton } from '../ui/onScreen.ts';
import { useToast } from '../ui/ToastHost.tsx';
import { useLogChanged, useLogVersion } from './campaignLog.tsx';
import { same, type Ahead } from './dungeonMapAhead.ts';
import { loadMapRead, type MapRead } from './dungeonMapRead.ts';
import { PlayersViewSwitch, usePlayersView } from './DungeonMapReveal.tsx';
import { usePutDown } from './DungeonMapWays.tsx';
import { FamiliarGround } from './FamiliarGround.tsx';
import { useLiveReveals, useMapEyes } from './mapEyes.tsx';
import type { PartyMemberShown } from './PartyFigures.tsx';
import { registry } from './services.ts';
import { useCloseAfterTurn } from './useCloseAfterTurn.ts';
import { besideUnseen } from '../modules/expedition/drawnViews.ts';
import { useDrawnLevel } from './useDrawnLevel.ts';
import { useGmDoor } from './useGmDoor.tsx';
import { useGridPicture } from './useGridPicture.ts';
import { DOORS_FAILED_WORDS } from './useLevelDoors.ts';
import { useMapSends } from './useMapSends.ts';
import { COPY_FAILED_WORDS, type CopyMaker } from './usePlayersCopies.ts';
import { usePlayersPicture } from './usePlayersPicture.tsx';

export function DungeonMap({
  db,
  user,
  campaignId,
  place,
  group,
  perStep,
  members,
  membersOf = () => members,
  turnAt,
  party = [],
  keyOf,
  onKey,
  nextLabel,
  nextHeld,
  onNextTurn,
  onClose,
  onChanged,
  regionalTables,
  expeditionId = null,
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
  /** Another group's members, where the party is split. */
  membersOf?: (group: number) => readonly Traveller[];
  /** The clock's seconds: the turn whose feet count. */
  turnAt: number;
  /** Whose figures stand over the rule on doors. */
  party?: readonly PartyMemberShown[];
  /** A level's key, by its pack entry id (mapKeyOf). */
  keyOf: (entryId: string) => readonly MapKeyRow[];
  /** A row of the key was tapped (#2387): its place's id in the pack. The page closes the map. */
  onKey?: (entryId: string) => void;
  /** The mode's own words for a turn. */
  nextLabel?: string;
  /** Why no turn can run now: Next turn looks inactive (#2424), and `onNextTurn` says it. */
  nextHeld?: string | undefined;
  /** The strip's Next turn; false: it was refused before it was sent, and says why itself. */
  onNextTurn: (button: Element) => boolean;
  onClose: () => void;
  /** Something changed: the page reads its place again. */
  onChanged?: () => void;
  regionalTables?: Record<string, unknown>;
  /** The expedition under way, if one is: the ground a group is put down on goes on its travel row (#2808). */
  expeditionId?: string | null;
  /** How the players' copy is made (#959, sb-1): the device's canvas, unless a test gives its own. */
  makeCopy?: CopyMaker;
}) {
  const show = useToast();
  const blocked = useBlockedSheet();
  const logVersion = useLogVersion();
  const logChanged = useLogChanged();
  const [round, setRound] = useState(0);
  const rounds = useRef(0);
  const again = useCallback(() => {
    rounds.current += 1;
    setRound(rounds.current);
    return rounds.current;
  }, []);
  const changed = () => {
    again();
    logChanged();
    onChanged?.();
  };
  const [read, setRead] = useState<{ round: number; turnAt: number; value: MapRead | 'none' | null } | undefined>(undefined);
  const packKey = `${place.pack?.packId ?? ''}:${place.pack?.entryId ?? ''}`;
  useEffect(() => {
    let live = true;
    void loadMapRead(db, user.id, campaignId, place).then((value) => live && setRead({ round, turnAt, value }));
    return () => {
      live = false;
    };
    // The key names the place; the round, the log and the clock read it again.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
  }, [db, user.id, campaignId, packKey, round, logVersion, turnAt]);

  // The level shown: the place's, until a level button picks another.
  const [picked, setPicked] = useState<number | null>(null);
  const loaded = read?.value && read.value !== 'none' ? read.value : null;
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
  const reads = `${round}:${logVersion}`;
  const reveals = loaded?.reveals ?? null;
  const [playersView, setPlayersView] = useState(false);
  const seen = usePlayersView(db, grid?.id ?? null, group, playersView, reads);
  // Each side's own picture (#2044): the Players' view never draws from the GM's.
  const sources = level?.pictures ?? KEPT_SOURCES;
  const linked = useGridPicture(db, campaignId, grid, seen ? sources.players : sources.gm, seen ? 'players' : 'gm');
  const picture = usePlayersPicture({ db, campaignId, level: seen?.found ? level : null, moves: loaded?.moves ?? null, reveals, group, make: makeCopy });
  const shownNow = revealed && revealed.gridId === grid?.id ? revealed.value : null;
  const drawn = useDrawnLevel({ level, read: loaded, revealed: shownNow, side: seen ? 'players' : 'gm', group, missing: linked.none });
  const sends = useMapSends({ db, user, campaignId, read: loaded, make: makeCopy, onReadAgain: again });

  const now = useMemo(() => (loaded && level ? levelNow(level, loaded.levels.packDoors, loaded.doors) : null), [loaded, level]);
  const eyesRead = useLiveReveals(db, campaignId, reads);
  const eyes = useMapEyes({ db, user, campaignId, group, dungeon: loaded?.levels ?? null, index, reveals: eyesRead, moves: loaded?.moves ?? [], keyOf, explain: blocked.explain, onChanged: changed });
  const gmDoor = useGmDoor({ db, user, campaignId, read: loaded, index, keyOf, party, explain: blocked.explain, changed });
  const busy = useRef(false);
  const putDown = usePutDown({ db, user, campaignId, group, levels: loaded?.levels ?? null, index, now, moves: loaded?.moves ?? [], radii: loaded?.radii ?? new Map(), busyRef: busy, changed, regionalTables, expeditionId });

  // The plans: the line under the finger, what this device has drawn and not read back yet, else what is stored.
  const [drawing, setDrawing] = useState<{ group: number; line: DrawnLine } | null>(null);
  const [ahead, setAhead] = useState<readonly Ahead[]>([]);
  /** What ended a group's line, for as long as its plan is that line. */
  const [stops, setStops] = useState<ReadonlyMap<number, { path: readonly Square[]; stop: PlanStop | null }>>(new Map());
  /** The group whose plan the foot tells: the last one drawn, else the page's. */
  const [told, setTold] = useState(group);
  /** Changes of plans go one after another; true once all are kept, or once one that failed has been said. */
  const saving = useRef<Promise<boolean>>(Promise.resolve(true));
  const planOf = (g: number): GroupPlan | null => {
    const mine = ahead.findLast((a) => a.group === g && (a.until === null || (read?.round ?? 0) < a.until));
    return mine ? mine.plan : (loaded?.plans.get(g) ?? null);
  };

  function keep(g: number, plan: GroupPlan | null) {
    const mine: Ahead = { group: g, plan, until: null };
    setAhead((was) => [...was.filter((a) => a.group !== g), mine]);
    setTold(g);
    saving.current = saving.current.then(async () => {
      const done = await (plan ? runCommand(registry, db, user, setGroupPlan, { campaignId, ...plan }) : runCommand(registry, db, user, clearGroupPlan, { campaignId, group: g }));
      const until = again();
      setAhead((was) => (done.ok ? was.map((a) => (a.plan === plan && a.group === g ? { ...a, until } : a)) : was.filter((a) => a.group !== g || a.plan !== plan)));
      if (!done.ok) show({ text: done.message, error: true });
      return done.ok;
    });
    // A turn that waited for this change learns that it failed; a later tap plays the plans as the map shows them.
    const mineSaved = saving.current;
    void mineSaved.then(() => {
      if (saving.current === mineSaved) saving.current = Promise.resolve(true);
    });
  }

  const { turned, tapped, close } = useCloseAfterTurn({ turnAt, readAt: read?.turnAt, onClose });
  async function next(button: Element) {
    if (turned) return;
    // A plan still on its way is part of this turn.
    if (!(await saving.current)) return;
    tapped(onNextTurn(button));
  }

  // The read failed, or the place is on no level: say so and close (the tile and Travel fall back to what is built).
  const failed = read?.value;
  useEffect(() => {
    if (failed === null) {
      show({ text: "Couldn't load the dungeon's map. Check your connection and try again.", error: true });
      close.current();
    } else if (failed === 'none') close.current();
  }, [failed, show, close]);

  const [familiarAhead, setFamiliarAhead] = useState<boolean | null>(null);
  async function setFamiliar(on: boolean) {
    const button = tappedButton();
    if (familiarAhead !== null) return blocked.explain('Still saving…', '', button);
    setFamiliarAhead(on);
    const done = await runCommand(registry, db, user, setTurnFamiliar, { campaignId, group, familiar: on });
    if (!done.ok) sayFailed(blocked.explain, show, done.message, button);
    const fresh = await loadMapRead(db, user.id, campaignId, place);
    if (fresh && fresh !== 'none') setRead({ round: rounds.current, turnAt, value: fresh });
    setFamiliarAhead(null);
    logChanged();
    onChanged?.();
  }

  if (!loaded || !level) return null;

  const { moves, levels } = loaded;
  const markers = grid ? markersOf(moves).filter((m) => m.gridId === grid.id) : [];
  const own = markers.find((m) => m.group === group) ?? null;
  /** A group's turn: its distance, the feet walked, and the feet left (null: the turn gives no distance). */
  const feetOf = (g: number) => {
    const familiar = g === group && familiarAhead !== null ? familiarAhead : loaded.familiar.has(g);
    const distance = turnDistance(perStep, g === group ? members : membersOf(g), familiar);
    const { left, spent } = turnFeet(moves, g, turnAt, distance?.kind === 'figure' ? distance.distance : null);
    return { distance, left, spent };
  };
  const lineOf = (g: number): { path: readonly Square[]; way: string | null; stop: PlanStop | null } | null => {
    if (drawing?.group === g) return { path: drawing.line.squares.slice(1), way: null, stop: drawing.line.stop };
    const plan = planOf(g);
    if (!plan || plan.gridId !== grid?.id) return null;
    const stop = stops.get(g);
    return { path: plan.path, way: plan.way, stop: stop && stop.path.length === plan.path.length && stop.path.every((s, i) => same(s, plan.path[i])) ? stop.stop : null };
  };
  const plans: DrawnPlan[] = markers.flatMap((m) => {
    const line = lineOf(m.group);
    if (!line || line.path.length === 0) return [];
    const squares = [m.at, ...line.path];
    return [{ group: m.group, squares, now: squaresWithin(feetOf(m.group).left, grid?.feet ?? 0), stair: waysAt(levels.ways, index, squares[squares.length - 1]!).length > 0 }];
  });

  const speaks = markers.some((m) => m.group === told) ? told : group;
  const toldLine = lineOf(speaks);
  const foot = grid ? feetLeft({ squares: (toldLine?.path.length ?? 0) + (toldLine?.way ? 1 : 0), squareFeet: grid.feet, ...feetOf(speaks), stop: toldLine?.stop ?? null }) : null;
  const guides = loaded.lines.filter((s) => s.path?.grid === grid?.id);
  const nameOf = (id: string) => loaded.groups.flatMap((g) => (g === group ? members : membersOf(g))).find((m) => m.id === id)?.name ?? '';

  // The stair at the end of the plan the foot tells, or under a marker with no plan.
  const speaker = markers.find((m) => m.group === speaks);
  const endsAt = toldLine?.path[toldLine.path.length - 1] ?? speaker?.at;
  const ways = endsAt && !drawing ? waysAt(levels.ways, index, endsAt) : [];
  const stair: StairGroup | null =
    grid && endsAt && ways.length > 0
      ? {
          at: endsAt,
          ways: ways.map((way) => {
            const far = levels.levels[way.level]!;
            const chosen = toldLine?.way === way.routeId;
            return {
              level: far.name,
              direction: way.direction,
              chosen,
              onPick: (button) => {
                if (!far.grid) return blocked.explain(far.name, wayWithoutGrid(far), button);
                const path = [...(toldLine?.path ?? [])];
                keep(speaks, chosen && path.length === 0 ? null : { group: speaks, gridId: grid.id, path, way: chosen ? null : way.routeId });
              },
            };
          }),
        }
      : null;

  function onLine(g: number, line: DrawnLine | null, done: boolean) {
    setDrawing(line && !done ? { group: g, line } : null);
    if (!line) return;
    setTold(g);
    if (!done || !grid) return;
    const path = line.squares.slice(1);
    setStops((was) => new Map([...was, [g, { path, stop: line.stop }]]));
    // A line that goes nowhere leaves the plan there was.
    if (path.length > 0) keep(g, { group: g, gridId: grid.id, path: [...path], way: null });
  }
  function onTap(to: Square) {
    if (!own) return void putDown(group, to);
    if (!grid || !now || same(own.at, to)) return;
    const found = shortestPath(now.open, own.at, to);
    if (found.kind === 'none') return show({ text: found.why === 'long' ? BIG_MAP_WORDS.tooLong : BIG_MAP_WORDS.noPath, error: true });
    keep(group, { group, gridId: grid.id, path: found.squares, way: null });
  }
  /** Every plan drawn on this level goes, and every player's line. */
  function onClear() {
    for (const m of markers) if (lineOf(m.group)) keep(m.group, null);
    if (guides.length > 0)
      void Promise.all(guides.map((suggestion) => runCommand(registry, db, user, putAwaySceneSuggestion, { suggestion, caller: null }))).then((all) => {
        const no = all.find((one) => !one.ok);
        if (no && !no.ok) show({ text: no.message, error: true });
        again();
      });
  }

  const explored = grid ? exploredOn(moves, grid.id) : [];
  const notes = seen
    ? []
    : [
        ...(grid && !own ? [BIG_MAP_WORDS.noMarker] : []),
        ...(grid && own && sightRadius(loaded.radii.get(group) ?? [], grid.feet) === null ? [BIG_MAP_WORDS.noLight] : []),
        ...(grid && (sources.players.from === 'nothing' || sends.noPicture.has(grid.id)) ? [BIG_MAP_WORDS.noPlayersPicture] : []),
        ...(sends.copiesFailed ? [COPY_FAILED_WORDS] : []),
        ...(sends.doorsFailed ? [DOORS_FAILED_WORDS] : []),
      ];
  const { unfound, walled } = level;
  const seenNow = [...explored, ...(shownNow ?? [])];
  const unseen = besideUnseen(seenNow);
  return (
    <>
      <GmDungeonMap
        levels={levels.levels.map((l, i) => ({ name: l.name, current: i === index }))}
        onLevel={(i) => {
          setPicked(i);
          setDrawing(null);
        }}
        levelEye={eyes.level}
        source={drawn ? { src: null, alt: `${level.name}, the map`, drawn } : picture?.src ? { src: picture.src, alt: `${level.name}, the map` } : { src: linked.src, alt: `${level.name}, the map`, failed: linked.failed }}
        emptyWords={!grid ? levelWithoutGrid(level) : linked.none && !drawn ? BIG_MAP_WORDS.noPlayersPicture : undefined}
        grid={
          !grid || !now
            ? null
            : seen
              ? {
                  width: grid.width,
                  height: grid.height,
                  pixels: grid.pixels,
                  doors: playersDoors(seen),
                  unfound: new Set<number>(),
                  painted: picture?.src ? undefined : { doors: grid.doors.filter((_, i) => unfound.has(i)), grid },
                  rooms: [],
                  dim: picture?.src ? [] : dimRuns(grid.width, grid.height, picture?.cleared ?? seen.squares),
                  fog: 'dark',
                }
              : { width: grid.width, height: grid.height, pixels: drawn ? grid.pixels : linked.pixels, doors: now.grid.doors.map((d, i) => ({ ...d, broken: gmDoor.doors[i]?.shown === 'broken', unseen: !!drawn && unseen(d) })), unfound: walled, rooms: linked.labelled ? [] : level.rooms, dim: dimRuns(grid.width, grid.height, seenNow), fog: 'dim' }
        }
        level={seen ? null : now}
        markers={seen ? seen.markers : markers}
        group={group}
        plans={seen ? [] : plans}
        guides={seen ? [] : guides.flatMap((s) => (s.path ? [{ squares: startOf(s.path.path, markers.find((m) => m.group === s.group)?.at), letter: nameOf(s.actorId).charAt(0).toUpperCase() }] : []))}
        stair={seen ? null : stair}
        onLine={onLine}
        onPlace={(g, to) => void putDown(g, to)}
        onTap={seen ? undefined : onTap}
        doors={seen ? null : gmDoor}
        tapAnyZoom={!own}
        keyRows={keyOf(level.entryId).map(({ entryId, ...row }) => ({ ...row, eye: eyes.room(row.number), ...(onKey && entryId !== undefined ? { onOpen: () => onKey(entryId) } : {}) }))}
        switches={
          grid ? (
            <>
              <PlayersViewSwitch on={playersView} onChange={setPlayersView} />
              {perStep?.familiarFormula != null && (
                <FamiliarGround on={familiarAhead ?? loaded.familiar.has(group)} unread={familiarAhead === null && loaded.familiarUnread.has(group)} figure={distanceFigure(turnDistance(perStep, members, true))} onChange={(on) => void setFamiliar(on)} />
              )}
            </>
          ) : undefined
        }
        foot={seen ? { figure: BIG_MAP_WORDS.playersView, beside: null } : foot}
        notes={notes}
        onClear={!seen && (plans.length > 0 || guides.length > 0 || markers.some((m) => lineOf(m.group)?.way)) ? onClear : undefined}
        nextLabel={nextLabel}
        nextHeld={nextHeld}
        onNext={(button) => void next(button)}
        onClose={onClose}
        onRetry={linked.again}
      />
      {!seen && gmDoor.popUp}
      {blocked.sheet}
    </>
  );
}

/** A sent line from the group's marker, which the line itself may leave out. */
const startOf = (path: readonly Square[], marker: Square | undefined): readonly Square[] => (marker && !same(path[0], marker) ? [marker, ...path] : path);
