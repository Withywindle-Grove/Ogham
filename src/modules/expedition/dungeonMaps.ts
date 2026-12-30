// The dungeon maps' commands and the players' reads (DM-C, #955; docs/specs/dungeon-maps.md, DM3 to DM6;
// supabase/migrations/20261211180000_dm_c_955_dungeon_maps.sql). No screen here: Add the map file (DM-D), the big map
// (DM-E), the fog (DM-F), Reveal and the players' map (DM-G) and the caller's path (DM-I) call them.
//   * place.addGrid: the GM keeps a VTT file's grid, walls and doors beside the place's map copy (the GM's alone).
//   * map.setView: the GM ties the players' copy of the level's picture (an asset of kind `mapView`, sb-1).
//   * party.step / party.place: the GM moves a group along a path of squares (its feet logged) or sets it down on any
//     square of any level (no feet, no time). Each move keeps the squares it explored; its Undo removes only those.
//   * map.reveal / map.hide: the GM reveals a room's outline or a whole level to every player, or hides it again.
// Each is logged with Undo; nothing is erased (hard rule 4). Players read a level only through levelForPlayers.
import { defineCommand, failed, fromError, isGm, ok, stale, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { Json } from '../../core/database.types.ts';
import { FILES_BUCKET, assetPath, storageRefused } from '../../core/files.ts';
import type { Db } from '../../core/supabase.ts';
import type { LogEntry } from '../../core/events.ts';
import { groupName } from '../../core/partyGroups.ts';
import type { LevelDrawing, PlayersCopy } from './levelDrawing.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const gmOnly = (user: CurrentUser, target: { campaignId: string }) => isGm(user, target.campaignId);

/** The row a command made or changed, from the function's answer; a refusal when it gave none. */
function rowId(data: unknown): CommandResult<{ id: string }> {
  return isRecord(data) && typeof data.id === 'string' ? ok({ id: data.id }) : fromError({ code: '42501', message: '' });
}

/** A square of a level's grid: [column, row], whole numbers from 0. */
export type Square = readonly [number, number];

/** A wall of the file: its line (points in squares) and every square it touches (for the players' read, rule 5). */
export interface GridWall {
  line: readonly (readonly [number, number])[];
  squares: readonly Square[];
}

/** A door of the file: a wall that may be closed, and secret when the pack ties a secret way to it (DM2). */
export interface GridDoor extends GridWall {
  closed: boolean;
  secret?: boolean;
}

/** What place.addGrid keeps (DM3): the file's grid beside the place's map copy. */
export interface LevelGridInput {
  campaignId: string;
  /** The level: the campaign's place whose map this is. */
  placeId: string;
  /** The map's campaign copy (place.addMap), the GM's alone. */
  assetId: string;
  width: number;
  height: number;
  /** A square's size in feet (the pack's, else what the GM typed). */
  feet: number;
  /** The picture's pixels a square. */
  pixels: number;
  walls: readonly GridWall[];
  doors: readonly GridDoor[];
}

export const asJson = (value: unknown) => value as Json;

/** place.addGrid: the GM's alone. A new grid for the place replaces its old one; one Undo puts the old one back. */
// The log lines (DM-C, #955; moved from core's describeEntry, nit 4 of the PR 972 review): the GM's lines alone (they
// hold squares). The group a move is for: "the party" for group 1, else the group's name.
const moveGroup = (entry: LogEntry): string => {
  const group = typeof entry.main.after?.group_number === 'number' ? entry.main.after.group_number : (entry.main.groupNumber ?? null);
  return group !== null && group !== 1 ? groupName(group) : 'the party';
};

export const addLevelGrid = defineCommand({
  name: 'place.addGrid',
  // A level's grid makes a row (DM-C, #955); Undo marks it undone and the old grid is back; the database lists it in public.undoable_makings.
  undo: ['making'],
  describe: (entry, { by, names, named }) => {
    const made = entry.events.find((e) => e.targetTable === 'level_grids' && e.before === null)?.after ?? entry.main.after ?? {};
    return by(`added the map file’s grid to ${named(names.placeNames ?? new Map(), made.place_id, 'a place')}`);
  },
  log: 'simple',
  target: (input: LevelGridInput) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  wrote: (_input, row: { id: string }) => ({ table: 'level_grids', id: row.id }),
  run: async (db, _user, input): Promise<CommandResult<{ id: string }>> => {
    const { data, error } = await db.rpc('add_level_grid', {
      place: input.placeId,
      asset: input.assetId,
      width: input.width,
      height: input.height,
      feet: input.feet,
      pixels: input.pixels,
      walls: asJson(input.walls),
      doors: asJson(input.doors),
    });
    return error ? fromError(error) : rowId(data);
  },
});

/**
 * The database's refusal of a copy an earlier try started: it was shown, replaced or deleted since (that try's answer was
 * lost), so it can never be sent, and only a fresh read says what players have now: stale, never "try again" (#1925).
 */
const startedCopyGone = (error: { code?: string }, started: boolean) => started && error.code === 'P0001';

/**
 * map.setView: the GM ties a group's first players' copy of the level's picture to its grid and shows it (HO-2: one copy
 * a group, read only by that group's players; null takes it off). It makes a row (Undo marks it undone). A picture
 * painted before a take-back, or for a group that has a copy by now, is refused as stale (#1925). `again`: an earlier try
 * started this copy (`sendLevelView`, `started`).
 */
export const setLevelView = defineCommand({
  name: 'map.setView',
  // Its first tie for a grid and group makes the group's row (HO-2); Undo marks it undone, the copy held back; a later tie is an update and goes back the usual way; the database lists it in public.undoable_makings.
  undo: ['making'],
  // A line before HO-2 changed the grid's one copy (`view_asset_id`); after it, a group's (`asset_id`).
  describe: (entry, { by }) => {
    const after = entry.main.after ?? {};
    return by((after.asset_id ?? after.view_asset_id) ? 'sent players a new view of a level’s map' : 'took the players’ view off a level’s map');
  },
  log: 'verbose',
  target: (input: { campaignId: string; gridId: string; group: number; assetId: string | null; asOf: number | null; again?: boolean }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  wrote: (_input, row: { id: string }) => ({ table: 'level_grid_views', id: row.id }),
  run: async (db, _user, input): Promise<CommandResult<{ id: string }>> => {
    // `asset` null takes the copy off; the generated types name it a string, as every nullable argument.
    const { data, error } = await db.rpc('set_level_group_view', { grid: input.gridId, party_group: input.group, asset: input.assetId as string, as_of: input.asOf ?? undefined });
    if (error) return startedCopyGone(error, !!input.again) ? stale() : fromError(error);
    return rowId(data);
  },
});

/**
 * The copies a newer one took the place of, and those made for players and never shown to them, deleted (Francis,
 * 2026-12-23, both): each file through Storage, then the rows. The database names them at a send, and deletes only
 * such a copy, tied to nothing, whose file is gone. Best effort: what is left is given back by
 * the next send.
 */
async function deleteSpareCopies(db: Db, campaignId: string, copies: readonly string[]): Promise<void> {
  if (copies.length === 0) return;
  const files = await db.storage.from(FILES_BUCKET).remove(copies.map((id) => assetPath(campaignId, id)));
  if (!files.error) await db.rpc('delete_spare_copies', { campaign: campaignId, copies: [...copies] });
}

/**
 * map.sendView (sb-1, #959): the GM's device sends a players' copy of a level's picture (every square neither explored
 * nor revealed painted dark). Each send makes a copy of its own (kind `mapView`, the GM's until it is shown, neutrally
 * named) and writes its file before it is shown, never after, so a late upload never lands on a file players read
 * (#1925). `viewAssetId` is the group's copy as this device knew it: the new one takes its place and is shown
 * (public.send_level_view), unless something was taken back since `asOf` or another device has sent since: then it is
 * refused as stale, and the picture is painted again from a fresh read. With none, the caller ties the copy with
 * map.setView (logged, Undo). Gives back the new copy's asset id. Not logged itself: the file is a picture of what the
 * log already holds (the moves and the reveals), sent again after each of them.
 *
 * `started`: the copy an earlier try of this very picture (the same squares and doors) started and could not send; it is
 * used again, so a try that fails again and again leaves one copy behind, not one a try. When that try did reach the
 * database and only its answer was lost, the copy may be shown, replaced or gone by now: stale too. `onStarted` tells
 * the id of a copy just started. Never the copy of another picture: a late upload of that one could land on it.
 */
export const sendLevelView = defineCommand({
  name: 'map.sendView',
  log: 'none',
  // `wanted`: asked once the file is up, before players are shown it; false: it is not shown (#1910).
  target: (input: { campaignId: string; gridId: string; viewAssetId: string | null; asOf: number | null; name: string; image: Blob; started?: string | null; onStarted?: (assetId: string) => void; wanted?: () => boolean }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  run: async (db, _user, input): Promise<CommandResult<string>> => {
    const refused = (error: { code?: string; message: string }) => {
      const result = fromError<string>(error);
      return !result.ok && result.reason === 'failed' ? failed<string>("Couldn't send the players' map. Try again.") : result;
    };
    // Painted from a read whose take-backs were not counted: the database would refuse it, so nothing is started.
    if (input.asOf === null) return stale();
    let assetId = input.started ?? null;
    if (!assetId) {
      const made = await db.rpc('start_level_copy', { grid: input.gridId, copy_name: input.name.trim().slice(0, 200) || 'The map' });
      if (made.error) return refused(made.error);
      if (typeof made.data !== 'string') return failed("Couldn't send the players' map. Try again.");
      assetId = made.data;
      input.onStarted?.(assetId);
    }
    const upload = await db.storage.from(FILES_BUCKET).upload(assetPath(input.campaignId, assetId), input.image, { contentType: 'image/png', upsert: !!input.started });
    // Storage refuses the file of a copy that is shown, tied or gone: for one started before, the database is asked, since
    // only that try's answer may be lost. Any other failure means the file did not land.
    if (upload.error && !(input.started && storageRefused(upload.error))) return failed("Couldn't send the players' map. Check your connection and try again.");
    if (input.wanted && !input.wanted()) return failed('That map has changed since.');
    if (input.viewAssetId) {
      const { data, error } = await db.rpc('send_level_view', { grid: input.gridId, replaces: input.viewAssetId, asset: assetId, as_of: input.asOf });
      if (error) return startedCopyGone(error, !!input.started) ? stale() : refused(error);
      await deleteSpareCopies(db, input.campaignId, data ?? []);
    }
    return ok(assetId);
  },
});

/** The doors a group has in sight on a level where it stands (`doorsInSight`), by their numbers in the grid's doors. */
export interface GroupDoors {
  group: number;
  grid: string;
  doors: readonly number[];
}

/** What a move brings into sight where it stops, and the rooms it enters on the way (`doorSights.ts`; M11, #1791). */
export interface MoveSight {
  doors: readonly number[];
  rooms: readonly { number: string; at: Square }[];
}

/** A move of a group on a level's grid. */
export interface GridMoveBase {
  campaignId: string;
  /** The group moved (1 is the party). */
  group: number;
  /** The level's grid it moves on (a move to another level's square names that level's grid). */
  gridId: string;
  /** Every square the move clears besides its own (the fog, DM5); the path's own squares are added by the database. */
  explored?: readonly Square[];
  /** Kept with the move, and taken back by the same Undo; the database leaves out a door players may not know of. */
  sight?: MoveSight;
}

/** party.step: along a path of squares, the start left out; the database logs its feet (squares × a square's feet). */
export const stepParty = defineCommand({
  name: 'party.step',
  // A group's move on the grid makes a row (DM-C, #955); Undo marks it undone: the marker back and only that move's explored squares gone; the database lists it in public.undoable_makings.
  undo: ['making'],
  describe: (entry, { by }) => by(`moved ${moveGroup(entry)} ${typeof entry.main.after?.feet === 'number' ? entry.main.after.feet : 0} ft on the map`),
  log: 'simple',
  target: (input: GridMoveBase & { path: readonly Square[] }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  wrote: (_input, row: { id: string }) => ({ table: 'grid_moves', id: row.id }),
  run: async (db, _user, input): Promise<CommandResult<{ id: string }>> => {
    const { data, error } = await db.rpc('step_party', {
      campaign: input.campaignId,
      party_group: input.group,
      grid: input.gridId,
      path: asJson(input.path),
      explored: asJson(input.explored ?? []),
      ...(input.sight ? { sight: asJson(input.sight) } : {}),
    });
    return error ? fromError(error) : rowId(data);
  },
});

/** party.place: the group set down on any square of any level (no feet, no time). */
export const placeParty = defineCommand({
  name: 'party.place',
  // A group placed on the grid makes a row (DM-C, #955); Undo marks it undone; the database lists it in public.undoable_makings.
  undo: ['making'],
  describe: (entry, { by }) => by(`placed ${moveGroup(entry)} on the map`),
  log: 'simple',
  target: (input: GridMoveBase & { at: Square }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  wrote: (_input, row: { id: string }) => ({ table: 'grid_moves', id: row.id }),
  run: async (db, _user, input): Promise<CommandResult<{ id: string }>> => {
    const { data, error } = await db.rpc('place_party', {
      campaign: input.campaignId,
      party_group: input.group,
      grid: input.gridId,
      x: input.at[0],
      y: input.at[1],
      explored: asJson(input.explored ?? []),
      ...(input.sight ? { sight: asJson(input.sight) } : {}),
    });
    return error ? fromError(error) : rowId(data);
  },
});

/**
 * map.reveal: a room's outline, or what is open of the whole level (`openSquares`), as squares, to every player.
 * `whole`: the whole level, a found map (#1816): players are told that, and not which squares it leaves out.
 */
export const revealGrid = defineCommand({
  name: 'map.reveal',
  // A reveal makes a row (DM-C, #955); Undo marks it undone, the reveal hidden; the database lists it in public.undoable_makings.
  undo: ['making'],
  describe: (entry, { by }) => {
    const after = entry.main.after ?? {};
    // A line of before M11 (#1791) may hold no squares: the whole level.
    const what = typeof after.label === 'string' && after.label ? after.label : after.squares == null ? 'a whole level' : 'a room';
    return by(`revealed ${what} to players`);
  },
  log: 'simple',
  target: (input: { campaignId: string; gridId: string; label: string; squares: readonly Square[]; whole?: boolean }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  wrote: (_input, row: { id: string }) => ({ table: 'grid_reveals', id: row.id }),
  run: async (db, _user, input): Promise<CommandResult<{ id: string }>> => {
    const label = input.label.trim();
    const { data, error } = await db.rpc('reveal_grid', {
      grid: input.gridId,
      ...(label ? { label } : {}),
      squares: asJson(input.squares),
      ...(input.whole ? { whole: true } : {}),
    });
    return error ? fromError(error) : rowId(data);
  },
});

/** map.hide: a reveal hidden again (Undo shows it again). */
export const hideGridReveal = defineCommand({
  name: 'map.hide',
  // A change logs only what changed (`hidden`): the line can't name what was revealed.
  describe: (_entry, { by }) => by('hid a revealed part of the map from players again'),
  log: 'simple',
  target: (input: { campaignId: string; revealId: string }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  wrote: (input) => ({ table: 'grid_reveals', id: input.revealId }),
  run: async (db, _user, input): Promise<CommandResult<{ id: string }>> => {
    const { data, error } = await db.rpc('hide_grid_reveal', { reveal: input.revealId });
    return error ? fromError(error) : rowId(data);
  },
});

/** Registered by the expedition module (index.ts). */
export const DUNGEON_MAP_COMMANDS = [addLevelGrid, setLevelView, sendLevelView, stepParty, placeParty, revealGrid, hideGridReveal] as const;

// The players' reads --------------------------------------------------------------------------------------------------

/** A level the reader knows (the players' level buttons, DM6). */
export interface KnownLevel {
  gridId: string;
  placeId: string;
  visited: boolean;
  revealed: boolean;
}

/** The levels the reader knows; for the GM, those group 1 (or `group`) knows. Null when it couldn't be read. */
export async function loadLevelsForPlayers(db: Db, campaignId: string, group?: number): Promise<KnownLevel[] | null> {
  const { data, error } = await db.rpc('levels_for_players', { campaign: campaignId, ...(group ? { party_group: group } : {}) });
  if (error || !Array.isArray(data)) return null;
  return data.map((r) => ({ gridId: String(r.grid_id), placeId: String(r.place_id), visited: r.visited === true, revealed: r.revealed === true }));
}

/** A level as players see it (DM6): only explored and revealed squares, and what touches them. */
export interface PlayersLevel {
  gridId: string;
  placeId: string;
  width: number;
  height: number;
  feet: number;
  pixels: number;
  /** The players' copy of the picture (sb-1); null until the GM's device sends one, and while it is held back. */
  viewAssetId: string | null;
  /** A copy is tied but held back after a take-back (HO-1) until the GM's device sends it again. */
  held: boolean;
  /** Each of the reader's groups' own copy (HO-2): the group, its copy (null while held back) and whether it is held. */
  views: PlayersCopy[];
  /** The app draws this level (#1863): `squares` and `walls` are empty and `found` is false, for the drawing in `views`
   *  holds all that is known. True too while the drawing is held back. */
  drawn?: true;
  /** Shown whole, a found map (#1816): `squares` and `walls` are empty, and nothing says that a part is left out. */
  found: boolean;
  /** When the reader last saw new ground here: the copy's link is made again with it. Null with no ground seen. */
  fresh: string | null;
  squares: Square[];
  walls: GridWall[];
  /** The doors as the map file has them; none that players may not know of. */
  doors: { line: [number, number][]; squares: Square[]; closed: boolean }[];
  /** The doors as the reader's groups last saw them, open or shut, a found secret one included (pts-24, pts-34; #1791);
   *  none until the GM's device has sent the level's doors (map.sendDoors). */
  looks: { line: [number, number][]; squares: Square[]; open: boolean }[];
  /** The reader's own groups' markers on this level. */
  markers: { group: number; at: Square }[];
}

const squaresOf = (value: unknown): Square[] =>
  Array.isArray(value) ? value.filter((s): s is [number, number] => Array.isArray(s) && s.length === 2 && s.every((n) => typeof n === 'number')).map((s) => [s[0], s[1]] as const) : [];
const lineOf = (value: unknown): [number, number][] => squaresOf(value).map((p) => [p[0], p[1]]);

/** The players' read of a level, as stored; null when it couldn't be read or the reader doesn't know it. Pure. */
export function readPlayersLevel(data: unknown): PlayersLevel | null {
  if (!isRecord(data) || typeof data.grid !== 'string') return null;
  const pieces = (value: unknown) => (Array.isArray(value) ? value.filter(isRecord) : []);
  return {
    gridId: data.grid,
    placeId: String(data.place),
    width: Number(data.width),
    height: Number(data.height),
    feet: Number(data.feet),
    pixels: Number(data.pixels),
    viewAssetId: typeof data.view === 'string' ? data.view : null,
    held: data.held === true,
    views: pieces(data.views).map((v) => ({ group: Number(v.group), viewAssetId: typeof v.view === 'string' ? v.view : null, held: v.held === true, ...('drawing' in v ? { drawing: isRecord(v.drawing) ? (v.drawing as unknown as LevelDrawing) : null } : {}) })),
    ...(data.drawn === true ? { drawn: true as const } : {}),
    found: data.found === true,
    fresh: typeof data.fresh === 'string' ? data.fresh : null,
    squares: squaresOf(data.squares),
    walls: pieces(data.walls).map((w) => ({ line: lineOf(w.line), squares: squaresOf(w.squares) })),
    doors: pieces(data.doors).map((d) => ({ line: lineOf(d.line), squares: squaresOf(d.squares), closed: d.closed !== false })),
    looks: pieces(data.looks).map((d) => ({ line: lineOf(d.line), squares: squaresOf(d.squares), open: d.open === true })),
    markers: pieces(data.markers).map((m) => ({ group: Number(m.group), at: [Number(m.col), Number(m.row)] as const })),
  };
}

/** A level as players see it; for the GM (Players' view), as group 1 (or `group`) sees it. Null when not known. */
export async function loadLevelForPlayers(db: Db, gridId: string, group?: number): Promise<PlayersLevel | null> {
  const { data, error } = await db.rpc('level_for_players', { grid: gridId, ...(group ? { party_group: group } : {}) });
  return error ? null : readPlayersLevel(data);
}
