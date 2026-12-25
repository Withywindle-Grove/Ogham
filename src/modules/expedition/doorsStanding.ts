// How a level's doors stand now on the GM's device (spec scene-build, SB20 and SB21; #1792): what the marker and the light
// may pass. A door tied to a way of the pack has that way's state; one no way names has a state of its own, by its number.
// The map file's own `closed` is not read (reading 10). The database's `private.door_open` says the same.
import type { Db } from '../../core/supabase.ts';
import type { BigMapLevel, BigMapLevels } from './bigMap.ts';
import type { LevelGridRow } from './levelGrids.ts';
import { doorIs, doorStandsOpen, doorStatesOf, type DoorIs } from './doors.ts';
import { doorsNow, wayOfDoor } from './doorSights.ts';
import { DOOR_STATES, type DoorState } from './dungeonTurn.ts';
import { sightGrid } from './gridFog.ts';
import { walkGrid, type OpenGrid } from './gridPath.ts';
import { loadRouteIds } from './renamedWays.ts';
import { loadWayStates } from './wayStates.ts';

/** What the GM recorded of a campaign's doors. */
export interface DoorsKept {
  /** By the way's id in the pack. */
  ways: ReadonlyMap<string, DoorState>;
  /** By `plainDoor`: the doors no way names. */
  plain: ReadonlyMap<string, DoorState>;
  /** The locked ways Move on let a party through. */
  letThrough: ReadonlySet<string>;
  /** The state under a block, by the way's id or by `plainDoor`: what Unblock gives back. */
  under: ReadonlyMap<string, DoorState>;
}

const plainDoor = (gridId: string, door: number) => `${gridId}:${door}`;

/** The states of a pack's doors in the campaign, by the ways' ids now (`marksNow`; the GM's read). Null when they can't be read. */
export async function loadDoorsKept(db: Db, campaignId: string, packId: string): Promise<DoorsKept | null> {
  const routes = loadRouteIds(db, packId);
  const [states, ways, known] = await Promise.all([
    db.from('door_states').select('pack_id, route_entry_id, grid_id, door_number, state, under, updated_at').eq('campaign_id', campaignId).eq('undone', false),
    loadWayStates(db, campaignId, packId, routes),
    routes,
  ]);
  if (states.error || !ways || !known) return null;
  const rows = states.data ?? [];
  const plain = new Map<string, DoorState>();
  for (const row of rows) {
    const state = DOOR_STATES.find((s) => s === row.state);
    if (state && row.grid_id && row.door_number !== null) plain.set(plainDoor(row.grid_id, row.door_number), state);
  }
  const ofPack = rows.filter((row) => row.route_entry_id && row.pack_id === packId);
  const under = new Map(doorStatesOf(ofPack.map((row) => ({ ...row, state: row.under })), known));
  for (const row of rows) {
    const state = DOOR_STATES.find((s) => s === row.under);
    if (state && row.grid_id && row.door_number !== null) under.set(plainDoor(row.grid_id, row.door_number), state);
  }
  return { ways: doorStatesOf(ofPack, known), plain, letThrough: ways.open, under };
}

/** One door of a level as the GM's pop-up and map have it. */
export interface DoorHere {
  /** The way of the pack whose door it is; null: none, and its state is kept by its number. */
  way: string | null;
  state: DoorIs;
  /** The state under its block. */
  under: DoorState | null;
  /** The party has not found it: the GM's map marks it, and Reveal is all it offers. */
  secret: boolean;
  /** The pack gives it a lock, and the key's item, where it names one. */
  hasLock: boolean;
  keyId: string | null;
}

export function doorHere({ grid, ties, walled }: Pick<BigMapLevel, 'grid' | 'ties' | 'walled'>, packDoors: BigMapLevels['packDoors'], kept: DoorsKept, door: number): DoorHere {
  const way = wayOfDoor(ties, door);
  const pack = way ? (packDoors.get(way) ?? null) : null;
  const plain = plainDoor(grid?.id ?? '', door);
  return {
    way,
    state: way ? doorIs(pack, kept.ways.get(way) ?? null, kept.letThrough.has(way)) : doorIs(null, kept.plain.get(plain) ?? null, false),
    under: kept.under.get(way ?? plain) ?? null,
    secret: walled.has(door),
    hasLock: !!pack?.locked,
    keyId: pack?.locked?.keyItemId ?? null,
  };
}

/** The numbers of a level's doors that stand open or broken. */
export function openDoors(level: Pick<BigMapLevel, 'grid' | 'ties' | 'walled'>, packDoors: BigMapLevels['packDoors'], kept: DoorsKept): Set<number> {
  return new Set((level.grid?.doors ?? []).flatMap((_, i) => (doorStandsOpen(doorHere(level, packDoors, kept, i).state) ? [i] : [])));
}

/** A level as the GM's marker and the light meet it now. */
export interface LevelNow {
  /** The grid as the marker meets it, each door closed or open as it stands; one known to be secret and not found is closed. */
  grid: LevelGridRow;
  /** Walls and shut doors shut it, for a step. */
  open: OpenGrid;
  /** The walls alone, a door known to be secret and not found among them: tells a wall from a shut door. */
  walls: OpenGrid;
  /** The level as the light meets it: every door players may not know of is closed, one that only may be secret too
   *  (#1961). What a group clears and has in sight goes by this one, as players are sent it. */
  light: { grid: LevelGridRow; open: OpenGrid };
}

/** Null for a level that keeps no grid. */
export function levelNow(level: BigMapLevel, packDoors: BigMapLevels['packDoors'], kept: DoorsKept): LevelNow | null {
  if (!level.grid) return null;
  const row = level.grid;
  const open = openDoors(level, packDoors, kept);
  const grid = { ...row, doors: doorsNow(row.doors, open, level.walled) };
  const lit = { ...row, doors: doorsNow(row.doors, open, level.unfound) };
  return { grid, open: sightGrid(grid), walls: walkGrid(grid, level.walled), light: { grid: lit, open: sightGrid(lit) } };
}
