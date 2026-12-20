// Levels and the ways between them, and the GM putting a group anywhere, on the GM's big map (dungeon-maps DM7, DM4's
// party.place; frames 82-5 and 82-9 of december/82, redrawn and approved 17 Dec 2026; #960). DungeonMap.tsx calls it.
//   * Take the stairs? (82-5): a walk or a placing that stops on a way between levels (the pack's `fromSquare`,
//     `toSquare`) opens it, one button a way, up or down by the pack's order of the levels (`waysAt`). A tap steps the
//     marker onto the way's square on the far level (`party.step`, one square), sets the place, and the map switches
//     to that level; the toast with Undo. A way to a level with no map file explains itself in a pop-up.
//   * Anywhere (82-9): a held marker let go on a square, or a tap where the group has no marker on the level shown:
//     `party.place` with what that square clears; no path, no feet, no time.
//   * Either way a stop in a room makes the room the group's place; on another level, the level is, if not a room. One
//     Undo takes back the place first, then the move.
//   * Somewhere else to a room of a level with a grid sets the marker on the room's number square (`markAtRoom`).
import { useState, type RefObject } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { ChangeTarget } from '../core/undo.ts';
import { BIG_MAP_WORDS, exploredOn, loadBigMapLevels, markersOf, roomAt, roomMiddle, waysAt, type BigMapLevels, type GridMoveRow, type WayFromSquare } from '../modules/expedition/bigMap.ts';
import { placeParty, stepParty, type Square } from '../modules/expedition/dungeonMaps.ts';
import { fogCleared, sightGrid, sightRadius } from '../modules/expedition/gridFog.ts';
import type { MapKeyRow } from '../modules/expedition/mapKey.ts';
import { loadReadablePlaceEntry, setPlace } from '../modules/expedition/placePlay.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { TakeStairs } from '../ui/DungeonMapParts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { countTreasureOnArrival } from './partyXpFeed.ts';
import { registry } from './services.ts';

/** One Undo's steps, newest first: the command's name and the row it answered. */
export type MoveSteps = { name: string; target: ChangeTarget | null }[];

/** Who a toast names: the party, or a group of a split party. */
const whoOf = (g: number) => (g === 1 ? 'The party' : `Group ${g}`);

/**
 * Somewhere else to a room of a dungeon level that keeps a grid (82-9's ⓘ: "on a dungeon level the marker stands at the
 * place's number"): the group's marker set down on the room's number square (`party.place`, the room cleared whole, no
 * feet, no time). Gives back the placing for the move's Undo; null where there is nothing to set down (not a room on
 * a level with a grid, or the read or the command failed).
 */
export async function markAtRoom(db: Db, user: CurrentUser, campaignId: string, group: number, pack: { packId: string; entryId: string }): Promise<{ name: string; target: ChangeTarget | null } | null> {
  const found = await loadBigMapLevels(db, campaignId, { pack });
  if (!found || found === 'none') return null;
  const level = found.levels[found.at];
  const room = level?.rooms.find((r) => r.entryId === pack.entryId);
  const middle = room ? roomMiddle(room) : null;
  if (!level?.grid || !room || !middle) return null;
  const at: Square = [Math.floor(middle.x), Math.floor(middle.y)];
  const explored = fogCleared({ sight: sightGrid(level.grid), rooms: level.rooms, path: [at], radius: null, explored: [] });
  const placed = await runCommand(registry, db, user, placeParty, { campaignId, group, gridId: level.grid.id, at, explored });
  return placed.ok ? { name: placeParty.name, target: placed.target ?? null } : null;
}

export function useLevelWays({
  db,
  user,
  campaignId,
  group,
  levels,
  moves,
  radii,
  index,
  keyOf,
  busyRef,
  arrived,
  undo,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  /** The page's group. */
  group: number;
  /** The dungeon's levels and ways; null until read. */
  levels: BigMapLevels | null;
  moves: readonly GridMoveRow[];
  /** The radius text of each lit light the page's group carries (the fog). */
  radii: readonly (string | null)[];
  /** The level shown. */
  index: number;
  keyOf: (entryId: string) => readonly MapKeyRow[];
  /** Set while a move is sent: one at a time. */
  busyRef: RefObject<boolean>;
  /** A group arrived on the level at `at`: the map shows it and reads again. */
  arrived: (at: number) => void;
  /** The toast's Undo of a move's steps. */
  undo: (steps: MoveSteps) => void;
}) {
  const show = useToast();
  const blocked = useBlockedSheet();
  // Take the stairs? (82-5): the group and the ways from the square it stopped on.
  const [stairs, setStairs] = useState<{ group: number; over: string; ways: WayFromSquare[] } | null>(null);

  /** Take the stairs? opens when a group stops on a way between levels (82-5). */
  function offer(g: number, at: number, to: Square) {
    const ways = levels ? waysAt(levels.ways, at, to) : [];
    const here = levels?.levels[at];
    if (ways.length === 0 || !here) return;
    const room = roomAt(here.rooms, to);
    const named = room ? keyOf(here.entryId).find((r) => r.number === room.key) : undefined;
    setStairs({ group: g, over: named ? `${named.number}. ${named.name}` : here.name, ways });
  }

  /**
   * Group `g` arrives on `to` of the level at `at` without walking (a placing, or a way between levels): the move, the
   * squares it clears there, and the place (its room; else the level when the group changes level). Gives back the
   * steps for Undo (the place first) and the place's name, or null when the move was refused (said in a toast).
   */
  async function arrive(g: number, at: number, to: Square, kind: 'place' | 'way'): Promise<{ steps: MoveSteps; where: string } | null> {
    const there = levels?.levels[at];
    const target = there?.grid;
    if (!levels || !there || !target || busyRef.current) return null;
    const before = markersOf(moves).find((m) => m.group === g);
    const changed = before ? before.gridId !== target.id : g !== group || at !== levels.at;
    const cleared = fogCleared({ sight: sightGrid(target), rooms: there.rooms, path: [to], radius: sightRadius(radii, target.feet), explored: exploredOn(moves, target.id, g) });
    busyRef.current = true;
    const command = kind === 'place' ? placeParty : stepParty;
    const made =
      kind === 'place'
        ? await runCommand(registry, db, user, placeParty, { campaignId, group: g, gridId: target.id, at: to, explored: cleared })
        : await runCommand(registry, db, user, stepParty, { campaignId, group: g, gridId: target.id, path: [to], explored: cleared });
    if (!made.ok) {
      busyRef.current = false;
      show({ text: made.message, error: true });
      return null;
    }
    const room = roomAt(there.rooms, to);
    const entryId = room?.entryId ?? (changed ? there.entryId : null);
    const entry = entryId && levels.packId ? await loadReadablePlaceEntry(db, levels.packId, entryId) : null;
    const moved = entry ? await runCommand(registry, db, user, setPlace, { campaignId, group: g, name: '', packEntry: entry }) : null;
    busyRef.current = false;
    if (moved && !moved.ok) show({ text: moved.message, error: true });
    // Arrived: the group's treasure counts there, as Move on and Where now? count it (LU3, lu-3; #1417 item 1).
    if (moved?.ok && moved.value.placeId) void countTreasureOnArrival(registry, db, user, { campaignId, placeId: moved.value.placeId, group: g });
    arrived(at);
    return {
      steps: [...(moved?.ok ? [{ name: setPlace.name, target: moved.target ?? null }] : []), { name: command.name, target: made.target ?? null }],
      where: moved?.ok && entry ? entry.name : there.name,
    };
  }

  /** The GM puts group `g` down on `to` of the level shown (82-9): no path, no feet, no time; Undo. */
  async function putDown(g: number, to: Square) {
    const done = await arrive(g, index, to, 'place');
    if (!done) return;
    show({ text: BIG_MAP_WORDS.placed(whoOf(g), done.where), detail: BIG_MAP_WORDS.placedDetail, onUndo: () => undo(done.steps) });
    offer(g, index, to);
  }

  /** A tap on Take the stairs?'s way (82-5): the marker onto the way's square on the far level, and the map follows. */
  async function take(way: WayFromSquare) {
    const far = levels?.levels[way.level];
    if (!stairs || !far) return;
    if (!far.grid) return blocked.explain(BIG_MAP_WORDS.way(way.direction, far.name), BIG_MAP_WORDS.wayNoGrid(far.name));
    const g = stairs.group;
    setStairs(null);
    const done = await arrive(g, way.level, way.square, 'way');
    if (!done) return;
    show({ text: BIG_MAP_WORDS.tookWay(whoOf(g), way.direction, done.where), onUndo: () => undo(done.steps) });
  }

  const sheets = (
    <>
      {stairs && (
        <TakeStairs
          over={stairs.over}
          ways={stairs.ways.map((w) => ({ direction: w.direction, level: levels?.levels[w.level]?.name ?? '' }))}
          onTake={(i) => {
            const way = stairs.ways[i];
            if (way) void take(way);
          }}
          onClose={() => setStairs(null)}
        />
      )}
      {blocked.sheet}
    </>
  );
  return { offer, putDown, sheets };
}
