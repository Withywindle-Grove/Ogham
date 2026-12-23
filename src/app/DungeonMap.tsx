// The GM's map of a dungeon level, wired (spec scene-build, SB20 and SB22; page 97, 97-G60 to G66, approved 2026-12-22;
// #1792). Opened by the dungeon place page's map tile and, in a dungeon on a level with a grid, by Travel. It draws
// `GmDungeonMap` (src/ui/GmDungeonMap.tsx) from what `loadMapRead` reads.
//   * A drag, or a tap on a square when zoomed in, sets the group's plan (`plan.set`); the marker stays. A plan that ends
//     on a way between levels can take it: the stair's small group. Clear removes the plan (`plan.clear`), and puts a
//     player's line away.
//   * Next turn is the strip's own (`onNextTurn`): it carries out every group's plan with the clock's step
//     (turnPlans.ts). The map closes once the clock has moved; a turn that did not go leaves it open.
//   * Whether this map opens where the party stands is useBigMapHere.tsx's; put down anywhere is DungeonMapWays.tsx's; the
//     eyes are mapEyes.tsx's; the Players' view and the players' copies of each level (sb-1) are DungeonMapReveal.tsx's.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { assetPath, fileLinks, forgetFileLinks } from '../core/files.ts';
import type { Db } from '../core/supabase.ts';
import { dimRuns, exploredOn, loadRevealed, markersOf, waysAt } from '../modules/expedition/bigMap.ts';
import { BIG_MAP_WORDS, footWords, squaresWithin, type PlanStop } from '../modules/expedition/bigMapWords.ts';
import { levelNow } from '../modules/expedition/doorsStanding.ts';
import type { Square } from '../modules/expedition/dungeonMaps.ts';
import { setTurnFamiliar } from '../modules/expedition/dungeonTurn.ts';
import { turnFeet } from '../modules/expedition/gridFeet.ts';
import { sightRadius } from '../modules/expedition/gridFog.ts';
import { shortestPath } from '../modules/expedition/gridPath.ts';
import { clearGroupPlan, setGroupPlan, type GroupPlan } from '../modules/expedition/groupPlans.ts';
import type { MapKeyRow } from '../modules/expedition/mapKey.ts';
import type { PerStepMovement } from '../modules/expedition/modes.ts';
import type { DrawnLine } from '../modules/expedition/planLine.ts';
import { putAwaySceneSuggestion } from '../modules/expedition/sceneSuggestions.ts';
import type { Traveller } from '../modules/expedition/travel.ts';
import { turnDistance } from '../modules/expedition/turnDistance.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { GmDungeonMap, type DrawnPlan, type StairGroup } from '../ui/GmDungeonMap.tsx';
import { Switch } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useLogChanged, useLogVersion } from './campaignLog.tsx';
import { loadMapRead, type MapRead } from './dungeonMapRead.ts';
import { COPY_FAILED_WORDS, PlayersViewSwitch, usePlayersCopies, usePlayersView, useLiveReveals, type CopyMaker } from './DungeonMapReveal.tsx';
import { usePutDown } from './DungeonMapWays.tsx';
import { TURN_TILE_WORDS } from './GmTurnTile.tsx';
import { useMapEyes } from './mapEyes.tsx';
import { registry } from './services.ts';
import { DOORS_FAILED_WORDS, useSentDoors } from './useLevelDoors.ts';
import { usePlayersPicture } from './usePlayersPicture.tsx';

const same = (a: Square | undefined, b: Square | undefined) => !!a && !!b && a[0] === b[0] && a[1] === b[1];

/** A plan this device has just drawn or cleared, shown until the read of round `until` has it (null: still saving). */
interface Ahead {
  group: number;
  plan: GroupPlan | null;
  until: number | null;
}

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
  keyOf,
  nextLabel,
  onNextTurn,
  onClose,
  onChanged,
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
  /** A level's key, by its pack entry id (mapKeyOf). */
  keyOf: (entryId: string) => readonly MapKeyRow[];
  /** The mode's own words for a turn. */
  nextLabel?: string;
  /** The strip's Next turn; false: it was refused before it was sent, and says why itself. */
  onNextTurn: (button: Element) => boolean;
  onClose: () => void;
  /** Something changed: the page reads its place again. */
  onChanged?: () => void;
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

  const reads = `${round}:${logVersion}`;
  const reveals = useLiveReveals(db, campaignId, reads);
  const [playersView, setPlayersView] = useState(false);
  const seen = usePlayersView(db, grid?.id ?? null, group, playersView, reads);
  const picture = usePlayersPicture({ db, campaignId, level: seen?.found ? level : null, moves: loaded?.moves ?? null, reveals, group, make: makeCopy });
  const copies = usePlayersCopies({ db, user, campaignId, levels: loaded?.levels.levels ?? null, moves: loaded?.moves ?? null, reveals, views: loaded?.views ?? null, groups: loaded?.groups ?? null, make: makeCopy, onTied: again });

  // #1791: which door is which way, sent before anything players see of the levels.
  const doors = useSentDoors(db, user, campaignId, loaded?.levels ?? null);

  const now = useMemo(() => (loaded && level ? levelNow(level, loaded.levels.packDoors, loaded.doors) : null), [loaded, level]);
  const eyes = useMapEyes({ db, user, campaignId, dungeon: loaded?.levels ?? null, index, reveals, moves: loaded?.moves ?? [], keyOf, explain: blocked.explain, onChanged: changed });
  const busy = useRef(false);
  const putDown = usePutDown({ db, user, campaignId, group, levels: loaded?.levels ?? null, index, now, moves: loaded?.moves ?? [], radii: loaded?.radii ?? new Map(), busyRef: busy, changed });

  // The plans: the line under the finger, what this device has drawn and not read back yet, else what is stored.
  const [drawing, setDrawing] = useState<{ group: number; line: DrawnLine } | null>(null);
  const [ahead, setAhead] = useState<readonly Ahead[]>([]);
  /** What ended a group's line, for as long as its plan is that line. */
  const [stops, setStops] = useState<ReadonlyMap<number, { path: readonly Square[]; stop: PlanStop | null }>>(new Map());
  /** The group whose plan the foot tells: the last one drawn, else the page's. */
  const [told, setTold] = useState(group);
  /** Changes of plans go one after another; true once all are kept. */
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
  }

  // The turn tapped here: the map closes when the clock has moved, and once it has read what the turn's plans explored:
  // closing sends the players' copy of that (`usePlayersCopies`, whose effect runs before this one), and no other screen
  // sends a copy that only grew.
  const [tappedAt, setTappedAt] = useState<number | null>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    if (tappedAt !== null && turnAt !== tappedAt && read?.turnAt === turnAt) close.current();
  }, [tappedAt, turnAt, read]);
  async function next(button: Element) {
    // The turn is made and the map is about to close: a second tap would make a second turn.
    if (tappedAt !== null && turnAt !== tappedAt) return;
    // A plan still on its way is part of this turn.
    if (!(await saving.current)) {
      saving.current = Promise.resolve(true);
      return;
    }
    setTappedAt(onNextTurn(button) ? turnAt : null);
  }

  // The read failed, or the place is on no level: say so and close (the tile and Travel fall back to what is built).
  const failed = read?.value;
  useEffect(() => {
    if (failed === null) {
      show({ text: "Couldn't load the dungeon's map. Check your connection and try again.", error: true });
      close.current();
    } else if (failed === 'none') close.current();
  }, [failed, show]);

  const [familiarAhead, setFamiliarAhead] = useState<boolean | null>(null);
  async function setFamiliar(on: boolean) {
    if (familiarAhead !== null) return;
    setFamiliarAhead(on);
    const done = await runCommand(registry, db, user, setTurnFamiliar, { campaignId, group, familiar: on });
    if (!done.ok) blocked.explain(done.message, '');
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
  /** The feet a group has left this turn; null: the turn gives no distance. */
  const feetOf = (g: number) => {
    const familiar = g === group && familiarAhead !== null ? familiarAhead : loaded.familiar.has(g);
    const distance = turnDistance(perStep, g === group ? members : membersOf(g), familiar);
    const figure = distance?.kind === 'figure' ? distance : null;
    return { left: turnFeet(moves, g, turnAt, figure?.distance ?? null).left, unit: figure?.unit ?? perStep?.unit ?? 'ft' };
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
  const foot = grid ? footWords({ squares: (toldLine?.path.length ?? 0) + (toldLine?.way ? 1 : 0), squareFeet: grid.feet, ...feetOf(speaks), stop: toldLine?.stop ?? null }) : null;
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
                if (!far.grid) return blocked.explain(far.name, BIG_MAP_WORDS.wayNoGrid(far.name), button);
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

  const linked = link && link.assetId === assetId ? link : null;
  const explored = grid ? exploredOn(moves, grid.id) : [];
  const shownNow = revealed?.gridId === grid?.id ? (revealed?.value ?? []) : [];
  const notes = seen
    ? []
    : [
        ...(grid && !own ? [BIG_MAP_WORDS.noMarker] : []),
        ...(grid && own && sightRadius(loaded.radii.get(group) ?? [], grid.feet) === null ? [BIG_MAP_WORDS.noLight] : []),
        ...(copies.failed ? [COPY_FAILED_WORDS] : []),
        ...(doors.failed ? [DOORS_FAILED_WORDS] : []),
      ];
  const { unfound, walled } = level;
  return (
    <>
      <GmDungeonMap
        levels={levels.levels.map((l, i) => ({ name: l.name, current: i === index }))}
        onLevel={(i) => {
          setPicked(i);
          setDrawing(null);
        }}
        levelEye={eyes.level}
        source={picture?.src ? { src: picture.src, alt: `${level.name}, the map` } : { src: linked?.src ?? null, alt: `${level.name}, the map`, failed: !!linked && !linked.src }}
        emptyWords={grid ? undefined : BIG_MAP_WORDS.noGrid}
        grid={
          !grid || !now
            ? null
            : seen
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
              : { width: grid.width, height: grid.height, pixels: grid.pixels, doors: now.grid.doors, unfound: walled, rooms: level.rooms, dim: dimRuns(grid.width, grid.height, [...explored, ...shownNow]), fog: 'dim' }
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
        tapAnyZoom={!own}
        keyRows={keyOf(level.entryId).map((row) => ({ ...row, eye: eyes.room(row.number) }))}
        switches={
          grid ? (
            <>
              <PlayersViewSwitch on={playersView} onChange={setPlayersView} />
              {perStep?.familiarFormula != null && <Switch label={TURN_TILE_WORDS.familiar} on={familiarAhead ?? loaded.familiar.has(group)} onChange={(on) => void setFamiliar(on)} />}
            </>
          ) : undefined
        }
        foot={seen ? BIG_MAP_WORDS.playersView : foot}
        notes={notes}
        onClear={!seen && (plans.length > 0 || guides.length > 0 || markers.some((m) => lineOf(m.group)?.way)) ? onClear : undefined}
        nextLabel={nextLabel}
        onNext={(button) => void next(button)}
        onClose={onClose}
        onRetry={() => {
          if (assetId) forgetFileLinks(assetPath(campaignId, assetId));
          setLinkRound((n) => n + 1);
        }}
      />
      {blocked.sheet}
    </>
  );
}

/** A sent line from the group's marker, which the line itself may leave out. */
const startOf = (path: readonly Square[], marker: Square | undefined): readonly Square[] => (marker && !same(path[0], marker) ? [marker, ...path] : path);
