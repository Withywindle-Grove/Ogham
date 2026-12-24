// The stand-in's copy of a dungeon's doors (M11 of the Scene build, #1791, #1802; …_m11_1791_dungeon_doors.sql): which
// door is which way, which doors no player may know of, a door's state, and what each group saw. Held to the database by
// src/testing/scenarios/dungeonDoors.scenario.ts. The copies, checked by the function-lineage check:
// mirrors: private.way_hidden from 20261226020450_doors_1955_updates_and_own_states.sql
// mirrors: private.route_ids_before from 20261224034000_ways_1822_renamed_ways.sql
// mirrors: private.way_shown from 20261224034000_ways_1822_renamed_ways.sql
// mirrors: private.way_state_kept from 20261224034000_ways_1822_renamed_ways.sql
// mirrors: private.door_kept from 20261224034000_ways_1822_renamed_ways.sql
// mirrors: private.door_now from 20261224034000_ways_1822_renamed_ways.sql
// mirrors: private.hide_copies_of_renamed_way from 20261224034000_ways_1822_renamed_ways.sql
// mirrors: private.place_under from 20261226020625_fix_2077_place_in_doubt.sql
// mirrors: private.pack_shape from 20261226020450_doors_1955_updates_and_own_states.sql
// mirrors: private.level_unsafe from 20261226020625_fix_2077_place_in_doubt.sql
// mirrors: private.hidden_doors from 20261223200000_m11_1791_dungeon_doors.sql
// mirrors: private.door_open from 20261226020450_doors_1955_updates_and_own_states.sql
// mirrors: private.door_look from 20261223200000_m11_1791_dungeon_doors.sql
// mirrors: private.keep_sight from 20261223200000_m11_1791_dungeon_doors.sql
// mirrors: private.keep_sights from 20261223200000_m11_1791_dungeon_doors.sql
// mirrors: private.key_carried from 20261223200000_m11_1791_dungeon_doors.sql
// mirrors: private.walls_joined from 20261223200000_m11_1791_dungeon_doors.sql
// mirrors: public.send_door_ties from 20261226020450_doors_1955_updates_and_own_states.sql
// mirrors: public.set_door_state from 20261226020450_doors_1955_updates_and_own_states.sql
import type { GridWall } from '../../modules/expedition/dungeonMaps.ts';
import { wallPieces } from '../../modules/expedition/levelFile.ts';
import { idNow, isHiddenWay, ROUTE_FIELDS } from '../../modules/expedition/packWays.ts';
import { marksNow } from '../../modules/expedition/renamedWays.ts';
import { wayType } from '../../modules/library/routes.ts';
import { placeInDoubt } from './bookRowShows.ts';

type Row = Record<string, unknown>;
type Refusal = { message: string; code?: string };
type Result = { data: unknown; error: Refusal | null };

export interface DungeonDoorTables {
  library_entries: Row[];
  library_entry_secrets: Row[];
  campaign_packs: Row[];
  places: Row[];
  actors: Row[];
  inventory_lines: Row[];
  party_groups: Row[];
  level_grids: Row[];
  way_reveals: Row[];
  way_states: Row[];
  door_states: Row[];
  level_door_ties: Row[];
  group_sights: Row[];
}

/** The two tables, which only the database's own functions (and, on a sight, Undo) write; the GM's alone to read. */
export const DUNGEON_DOOR_TABLES: readonly string[] = ['level_door_ties', 'group_sights'];

/** What the stand-in gives the functions below: who asks, a repeat of a request, and how a row is written. */
export interface DungeonDoorParts<Tag> {
  me(): string | null;
  isGm(campaign: unknown): boolean;
  newId(): string;
  /** The door state this request made already (private.made_by_request). */
  madeBefore(tag: Tag): unknown;
  repeated(tag: Tag, id: unknown): boolean;
  change(row: Row, patch: Row, tag: Tag): void;
  log(table: 'door_states' | 'group_sights', row: Row, tag: Tag): void;
  /** private.hide_level_copies, for every group. */
  holdCopies(grid: unknown): void;
}

/** A door of a level tied to a way, as the GM's device sends it. */
interface Tie {
  door: number;
  route: string;
  hidden: boolean;
  guess?: true;
}

const isRow = (value: unknown): value is Row => typeof value === 'object' && value !== null && !Array.isArray(value);
const said = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const doorsOf = (level: Row) => (level.doors as Row[] | undefined) ?? [];
/** A JSON value as text, an object's fields in one order (Postgres compares jsonb so). */
const asText = (raw: unknown): string => JSON.stringify(isRow(raw) ? Object.entries(raw).sort(([a], [b]) => a.localeCompare(b)) : (raw ?? null));
const SHAPE_FIELDS = [...ROUTE_FIELDS, 'replaces', 'parentId', 'vtt'];
const onlyKeys = (row: Row, keys: readonly string[]) => Object.keys(row).every((k) => keys.includes(k));

type End = [number, number];
const compared = (a: readonly number[], b: readonly number[]) => a[0]! - b[0]! || a[1]! - b[1]!;
const rounded = (n: number, places: number) => Number(n.toFixed(places)) + 0;

/** private.walls_joined: touching pieces of one straight line on the same squares as one, in the order of their numbers. */
function wallsJoined(walls: readonly Pick<GridWall, 'line' | 'squares'>[]): Row[] {
  const groups = new Map<string, { squares: End[]; parts: { lo: End; hi: End }[] }>();
  for (const { line, squares } of walls) {
    const [a, b] = [line[0]!, line[1]!].map(([x, y]): End => [rounded(x, 6), rounded(y, 6)]) as [End, End];
    if (compared(a, b) === 0) continue;
    const [lo, hi] = compared(a, b) < 0 ? [a, b] : [b, a];
    const [dx, dy] = [hi[0] - lo[0], hi[1] - lo[1]];
    const long = Math.hypot(dx, dy);
    const on = squares.map(([x, y]): End => [x, y]).sort(compared);
    const key = JSON.stringify([on, rounded(dx / long, 4), rounded(dy / long, 4), rounded((lo[0] * dy - lo[1] * dx) / long, 4)]);
    const group = groups.get(key) ?? { squares: on, parts: [] };
    group.parts.push({ lo, hi });
    groups.set(key, group);
  }
  return [...groups.values()]
    .flatMap(({ squares, parts }) => {
      const runs: { lo: End; hi: End }[] = [];
      for (const part of parts.sort((a, b) => compared(a.lo, b.lo) || compared(a.hi, b.hi))) {
        const last = runs[runs.length - 1];
        if (last && compared(part.lo, last.hi) <= 0) last.hi = compared(part.hi, last.hi) > 0 ? part.hi : last.hi;
        else runs.push({ ...part });
      }
      return runs.map((run) => ({ ...run, squares }));
    })
    .sort((a, b) => compared(a.lo, b.lo) || compared(a.hi, b.hi) || JSON.stringify(a.squares).localeCompare(JSON.stringify(b.squares)))
    .map(({ lo, hi, squares }) => ({ line: [lo, hi], squares }));
}

/** private.door_wall_pieces: a door as the walls beside it are kept. */
function doorAsWalls(door: Row, level: Row): GridWall[] {
  const line = door.line as End[];
  const parts = line.slice(1).map(([x, y], i) => ({ from: { x: line[i]![0], y: line[i]![1] }, to: { x, y } }));
  return wallPieces(parts, Number(level.width), Number(level.height));
}

export function dungeonDoors<Tag>(tables: DungeonDoorTables, parts: DungeonDoorParts<Tag>) {
  const fail = (message: string): Result => ({ data: null, error: { message, code: 'P0001' } });
  const denied: Result = { data: null, error: { message: "You don't have permission to do that.", code: '42501' } };
  const secretsOf = (entry: Row) => tables.library_entry_secrets.find((s) => s.id === entry.id)?.data as Row | undefined;
  const wholeOf = (entry: Row): Row => ({ ...(entry.data as Row), ...secretsOf(entry) });
  const entriesOf = (pack: unknown, kind: string) => tables.library_entries.filter((e) => e.pack_id === pack && e.kind === kind);
  const routeOf = (pack: unknown, route: unknown) => entriesOf(pack, 'route').find((e) => e.pack_entry_id === route);
  const tiesRow = (level: Row) => tables.level_door_ties.find((t) => t.grid_id === level.id);
  const tiesOf = (level: Row) => (tiesRow(level)?.ties as Tie[] | undefined) ?? [];
  const liveLevel = (id: unknown, campaign: unknown) => tables.level_grids.find((g) => g.id === id && g.campaign_id === campaign && !g.replaced && !g.undone);

  const wayHidden = (pack: unknown, route: unknown): boolean => {
    const entry = routeOf(pack, route);
    if (!entry) return false;
    return isHiddenWay(wholeOf(entry)) || ROUTE_FIELDS.some((f) => f in (secretsOf(entry) ?? {}));
  };
  /** A way's live mark in one of the three tables, through the pack's renames: the app's rule (`marksNow`), which the
   *  scenarios hold to the database. */
  const markOf = (rows: Row[], campaign: unknown, pack: unknown, route: unknown, tie?: (a: Row, b: Row) => number): Row | undefined => {
    const marks = rows.filter((r) => r.campaign_id === campaign && r.pack_id === pack && !r.undone);
    if (marks.length === 0) return undefined;
    const routes = entriesOf(pack, 'route').map((e) => ({ packEntryId: String(e.pack_entry_id), removed: e.removed === true, data: wholeOf(e) }));
    return marksNow(marks, routes, tie).get(String(route));
  };
  const revealOf = (campaign: unknown, pack: unknown, route: unknown) => markOf(tables.way_reveals, campaign, pack, route, (a, b) => Number(a.shown) - Number(b.shown));
  const wayShown = (campaign: unknown, pack: unknown, route: unknown): boolean => revealOf(campaign, pack, route)?.shown === true;
  const wayStateKept = (campaign: unknown, pack: unknown, route: unknown, state: 'open' | 'opened'): boolean => !!markOf(tables.way_states.filter((w) => w.state === state), campaign, pack, route);
  const doorKept = (campaign: unknown, pack: unknown, route: unknown) => markOf(tables.door_states, campaign, pack, route, (a, b) => String(a.route_entry_id).localeCompare(String(b.route_entry_id)));
  /** Whether `id` is one a route had before (private.hide_copies_of_renamed_way). */
  const wasOnce = (pack: unknown, route: unknown, id: unknown): boolean => {
    const entry = routeOf(pack, route);
    const list = entry ? wholeOf(entry).replaces : null;
    return Array.isArray(list) && list.some((old) => said(old) !== '' && said(old) === id);
  };
  const doorNow = (campaign: unknown, pack: unknown, route: unknown): string => {
    const kept = doorKept(campaign, pack, route)?.state;
    if (kept) return kept === 'spiked' ? 'open' : String(kept);
    if (wayStateKept(campaign, pack, route, 'open')) return 'open';
    const entry = routeOf(pack, route);
    const whole = entry ? wholeOf(entry) : {};
    return isRow(whole.locked) ? 'locked' : whole.stuck === true ? 'stuck' : 'open';
  };

  /** private.pack_shape: what the doors of a pack's levels are worked out from; null for no pack. */
  const packShape = (pack: unknown): string | null => {
    const entries = [...entriesOf(pack, 'route'), ...entriesOf(pack, 'location')];
    const parts = entries.map((e) => {
      const whole = wholeOf(e);
      return JSON.stringify([e.kind, e.pack_entry_id, e.removed === true, SHAPE_FIELDS.filter((f) => f in whole).map((f) => [f, asText(whole[f]), f in (secretsOf(e) ?? {})])]);
    });
    return parts.length > 0 ? parts.sort().join() : null;
  };

  /** private.level_unsafe: a hidden way, not shown, touches the level (or may), and the GM's device has not looked at it as
   *  the pack is now, or can't have found it on this level: its place, or a place above the way's rooms, is in doubt. */
  const unsafe = (level: Row): boolean => {
    const place = tables.places.find((p) => p.id === level.place_id);
    const pack = place?.pack_id;
    if (!place || !pack) return false;
    const locations = entriesOf(pack, 'location').map((e) => ({ packEntryId: String(e.pack_entry_id), data: wholeOf(e) }));
    const now = idNow(locations);
    const byId = new Map(locations.map((l) => [l.packEntryId, l.data]));
    const own = placeInDoubt(tables, pack, place.pack_entry_id) ? null : now(place.pack_entry_id);
    const under = (id: unknown) => {
      // The level's place is not found in the pack, or is in doubt: any hidden way may touch it.
      if (own === null || !byId.has(own)) return true;
      let at = now(id);
      let written = id;
      for (let step = 0; step < 20; step += 1) {
        if (at === null || !byId.has(at) || at === own || placeInDoubt(tables, pack, String(written).trim())) return true;
        written = byId.get(at)!.parentId;
        at = now(written);
        if (at === null) return false;
      }
      return true;
    };
    /** Whether the climb from a room passes a place in doubt that the pack took out: the device looks for the room there. */
    const strays = (id: unknown) => {
      let at = now(id);
      for (let step = 0; step < 12 && at !== null && byId.has(at); step += 1) {
        if (placeInDoubt(tables, pack, at)) return true;
        at = now(byId.get(at)!.parentId);
      }
      return false;
    };
    const sent = tables.level_door_ties.find((t) => t.grid_id === level.id && t.pack_id === pack && t.shape === packShape(pack))?.ways as Row | undefined;
    return entriesOf(pack, 'route').some((e) => {
      const id = String(e.pack_entry_id);
      if (e.removed === true || !wayHidden(pack, id) || wayShown(level.campaign_id, pack, id)) return false;
      const way = wholeOf(e);
      if (own !== null && sent && id in sent && asText(sent[id]) === asText(way.door) && !strays(way.from) && !strays(way.to)) return false;
      return under(way.from) || under(way.to);
    });
  };

  /** private.hidden_doors: the doors no player may know of, by number. */
  const hidden = (level: Row): Set<number> => {
    const pack = tiesRow(level)?.pack_id;
    const ways = tiesOf(level).filter((t) => t.hidden || wayHidden(pack, t.route)).map((t) => ({ door: t.door, shown: wayShown(level.campaign_id, pack, t.route) }));
    return new Set(
      doorsOf(level).flatMap((door, i) => {
        const own = ways.filter((t) => t.door === i);
        return own.some((t) => !t.shown) || (door.secret === true && own.length === 0) ? [i] : [];
      }),
    );
  };

  /** private.door_open: its way's state (a `guess` is none), a plain way before a hidden one; else its own; else open. */
  const doorOpen = (level: Row, door: number): boolean => {
    const own = tiesOf(level).filter((t) => t.door === door && !t.guess);
    const tie = own.find((t) => !t.hidden) ?? own[0];
    const state = tie ? doorNow(level.campaign_id, tiesRow(level)?.pack_id, tie.route) : (tables.door_states.find((d) => d.grid_id === level.id && d.door_number === door && !d.undone)?.state ?? 'open');
    return ['open', 'spiked', 'broken'].includes(String(state));
  };

  /** The live sights of a level by these groups, the newest first; a null group: what the GM showed to every player. */
  const sightsOf = (level: Row, groups: readonly (number | null)[]) =>
    tables.group_sights.filter((s) => s.grid_id === level.id && !s.undone && groups.includes((s.group_number as number | null) ?? null)).reverse();
  const lookOf = (level: Row, door: number, groups: readonly (number | null)[]) =>
    sightsOf(level, groups).flatMap((s) => s.looks as { door: number; open: boolean }[]).find((l) => l.door === door)?.open;

  /**
   * private.keep_sight: what a group had in sight is kept (null: what the GM showed to all). `fresh`: only what differs
   * from what is kept; `quiet`: with no line. The words of a refusal; null when it went.
   */
  const keepSight = (level: Row, group: number | null, given: { doors?: unknown; rooms?: unknown }, tag: Tag, { fresh = false, quiet = false } = {}): Refusal | null => {
    const doors = given.doors ?? [];
    if (!Array.isArray(doors) || doors.some((d) => !Number.isInteger(d) || d < 0 || d >= doorsOf(level).length)) return { message: "Those doors aren't on this map.", code: 'P0001' };
    const rooms = given.rooms ?? [];
    const onMap = (at: unknown) => Array.isArray(at) && at.length === 2 && at.every((n, i) => Number.isInteger(n) && n >= 0 && n < Number(i === 0 ? level.width : level.height));
    if (!Array.isArray(rooms) || rooms.some((r) => !isRow(r) || said(r.number).length < 1 || said(r.number).length > 40 || !onMap(r.at))) return { message: "Those rooms aren't on this map.", code: 'P0001' };
    const hid = hidden(level);
    const seen = tiesRow(level) && !unsafe(level) ? [...new Set(doors as number[])].sort((a, b) => a - b).filter((d) => !hid.has(d)) : [];
    const looks = seen.map((door) => ({ door, open: doorOpen(level, door) })).filter((l) => !fresh || lookOf(level, l.door, [group]) !== l.open);
    if (looks.length === 0 && rooms.length === 0) return null;
    const at = new Date().toISOString();
    const row: Row = {
      id: parts.newId(), campaign_id: level.campaign_id, group_number: group, grid_id: level.id, looks, rooms: rooms.map((r: Row) => ({ number: said(r.number), at: r.at })),
      undone: false, version: 1, created_by: parts.me(), created_at: at, updated_at: at,
    };
    tables.group_sights.push(row);
    if (!quiet) parts.log('group_sights', structuredClone(row), tag);
    return null;
  };
  /** private.keep_sights: what several groups have in sight now. */
  const keepSights = (campaign: unknown, sights: unknown, tag: Tag, quiet = false): Refusal | null => {
    if (sights === undefined || sights === null) return null;
    if (!Array.isArray(sights) || sights.length > 50) return { message: "Those doors aren't on this map.", code: 'P0001' };
    for (const one of sights as unknown[]) {
      if (!isRow(one) || !onlyKeys(one, ['group', 'grid', 'doors']) || !tables.party_groups.some((g) => g.campaign_id === campaign && g.number === one.group)) return { message: "That group isn't in this campaign.", code: 'P0001' };
      const level = liveLevel(one.grid, campaign);
      if (!level) return { message: 'That map has changed since.', code: 'P0001' };
      const refused = keepSight(level, Number(one.group), { doors: one.doors }, tag, { fresh: quiet, quiet });
      if (refused) return refused;
    }
    return null;
  };

  /** What a player is sent of a level's walls, doors, looks and rooms (public.level_for_players), of the squares known. */
  const forPlayers = (level: Row, groups: readonly number[], known: ReadonlySet<string>) => {
    const held = unsafe(level);
    const hid = held ? new Set(doorsOf(level).keys()) : hidden(level);
    const touches = (piece: { squares?: unknown }) => (piece.squares as End[]).some(([x, y]) => known.has(`${x},${y}`));
    const doors = doorsOf(level).flatMap((d, i) => (!hid.has(i) && touches(d) ? [{ d, i }] : []));
    const rooms = new Map<string, unknown>();
    for (const r of sightsOf(level, groups).flatMap((s) => s.rooms as { number: string; at: unknown }[])) if (!rooms.has(r.number)) rooms.set(r.number, r.at);
    return {
      held,
      walls: wallsJoined([...((level.walls as GridWall[] | undefined) ?? []), ...doorsOf(level).flatMap((d, i) => (hid.has(i) ? doorAsWalls(d, level) : []))].filter(touches)),
      doors: doors.filter(({ d }) => d.secret !== true).map(({ d }) => ({ line: d.line, squares: d.squares, closed: d.closed ?? true })),
      looks: tiesRow(level) ? doors.map(({ d, i }) => ({ line: d.line, squares: d.squares, open: lookOf(level, i, groups) ?? lookOf(level, i, [null]) ?? false })) : [],
      rooms: [...rooms].map(([number, at]) => ({ number, at })).sort((a, b) => (a.number < b.number ? -1 : 1)),
    };
  };

  /** private.key_carried: an approved line of the key (the adventure's own item first) with someone of the party in play. */
  const keyCarried = (campaign: unknown, pack: unknown, key: string): boolean => {
    const attached = tables.campaign_packs.filter((cp) => cp.campaign_id === campaign).map((cp) => cp.pack_id);
    const packs = tables.library_entries.filter((e) => e.kind === 'item' && e.pack_entry_id === key && (e.pack_id === pack || attached.includes(e.pack_id))).map((e) => e.pack_id);
    const from = packs.includes(pack) ? [pack] : packs;
    const inPlay = (a: Row) => ['pc', 'hireling', 'animal', 'vehicle'].includes(String(a.kind ?? 'pc')) && (a.approval ?? 'approved') === 'approved' && (a.status ?? 'active') === 'active';
    return tables.inventory_lines.some(
      (l) => l.campaign_id === campaign && (l.approval ?? 'approved') === 'approved' && Number(l.qty) > 0 && l.source_entry_id === key && from.includes(l.source_pack_id) && tables.actors.some((a) => a.id === l.actor_id && a.campaign_id === campaign && inPlay(a)),
    );
  };

  /** What SB21's table lets a door of each state become. */
  const mayBecome = (was: string, to: string, hasLock: boolean, under: unknown): boolean =>
    was === 'open' ? ['stuck', 'blocked'].includes(to) || (to === 'locked' && hasLock)
    : was === 'stuck' ? ['broken', 'blocked'].includes(to)
    : was === 'locked' ? ['open', 'broken', 'blocked'].includes(to)
    : was === 'broken' ? to === 'blocked'
    : was === 'blocked' && to === (under === 'spiked' ? 'open' : (under ?? 'open'));

  const rpcs: Record<string, (args: Row, tag: Tag) => Result> = {
    // Like public.door_shape: the shape of a pack the campaign has places of, for the GM alone.
    door_shape: ({ campaign, pack }) => ({ data: parts.isGm(campaign) && tables.places.some((p) => p.campaign_id === campaign && p.pack_id === pack) ? packShape(pack) : null, error: null }),
    // Like public.send_door_ties (map.sendDoors): the GM's device says which door is which way; unlogged.
    send_door_ties: ({ grid, ties, ways, sights, shape }, tag) => {
      const level = tables.level_grids.find((g) => g.id === grid);
      if (!level || !parts.isGm(level.campaign_id)) return denied;
      if (level.replaced || level.undone) return fail('That map has changed since.');
      const pack = tables.places.find((p) => p.id === level.place_id)?.pack_id ?? null;
      const isTie = (t: unknown) =>
        isRow(t) && onlyKeys(t, ['door', 'route', 'hidden', 'guess']) && (!('guess' in t) || t.guess === true) &&Number.isInteger(t.door) && Number(t.door) >= 0 && Number(t.door) < doorsOf(level).length && typeof t.hidden === 'boolean' && !!routeOf(pack, t.route);
      if (!Array.isArray(ties) || !ties.every(isTie) || !isRow(ways) || (pack === null && (ties.length > 0 || Object.keys(ways).length > 0))) return fail("Those doors aren't on this map.");
      const now = packShape(pack);
      if ((shape ?? null) !== now) return fail('The adventure has changed since. Open the map again.');
      const row = tiesRow(level);
      const before = row && row.shape !== now ? new Set<number>() : hidden(level);
      const next = { pack_id: pack, ties: structuredClone(ties), ways: structuredClone(ways), shape: now };
      if (row) Object.assign(row, next, { updated_at: new Date().toISOString() });
      else tables.level_door_ties.push({ grid_id: level.id, campaign_id: level.campaign_id, ...next, updated_at: new Date().toISOString() });
      if ([...hidden(level)].some((d) => !before.has(d))) parts.holdCopies(level.id);
      return { data: null, error: keepSights(level.campaign_id, sights, tag, true) };
    },
    // Like public.set_door_state (DT-A; M11): the GM sets a door's state. With `seen`, the state the pop-up showed, the
    // change must be one of SB21's; without it (the pop-up of before M11) a door with nothing kept is locked or stuck.
    set_door_state: ({ campaign, pack, route, state, label, seen, grid, door, sights }, tag) => {
      const made = parts.madeBefore(tag);
      if (made) return { data: { ...tables.door_states.find((d) => d.id === made) }, error: null };
      if (!parts.isGm(campaign)) return denied;
      const to = said(state);
      if (!['stuck', 'locked', 'open', 'spiked', 'blocked', 'broken'].includes(to)) return fail('A door is open, stuck, locked, blocked or broken.');
      const way = said(route);
      const strict = typeof seen === 'string';
      let whole: Row = {};
      let standing: Row | undefined;
      let kept: Row | undefined;
      let was: string;
      if (grid !== undefined && grid !== null) {
        const level = liveLevel(grid, campaign);
        if (!level) return fail('That map has changed since.');
        if (way || !Number.isInteger(door) || Number(door) < 0 || Number(door) >= doorsOf(level).length || !tiesRow(level) || tiesOf(level).some((t) => t.door === door && !t.guess)) return fail("That door isn't on this map.");
        standing = tables.door_states.find((d) => d.grid_id === level.id && d.door_number === door && !d.undone);
        kept = standing;
        was = String(standing?.state ?? 'open');
      } else {
        if (!tables.campaign_packs.some((cp) => cp.campaign_id === campaign && cp.pack_id === pack)) return fail("That adventure isn't in this campaign.");
        const entry = way && way.length <= 200 ? routeOf(pack, way) : undefined;
        if (!entry) return fail("That isn't a way of this adventure.");
        whole = wholeOf(entry);
        if (!['door', 'secret'].includes(wayType(whole)) && !strict) return fail("That way isn't a door.");
        standing = tables.door_states.find((d) => d.campaign_id === campaign && d.pack_id === pack && d.route_entry_id === way && !d.undone);
        kept = doorKept(campaign, pack, way);
        was = strict ? doorNow(campaign, pack, way) : String(kept?.state ?? (isRow(whole.locked) ? 'locked' : 'stuck'));
      }
      if (standing && standing.state === to && parts.repeated(tag, standing.id)) return { data: { ...standing }, error: null };
      if (strict) {
        if (way && wayHidden(pack, way) && !wayShown(campaign, pack, way)) return fail('That door is still secret. Reveal it first.');
        if (was !== said(seen)) return fail('That door has changed since. Tap it again.');
        if (!mayBecome(was, to, isRow(whole.locked), kept?.under)) return fail("That can't be done to this door now.");
        if (to === 'locked' && was === 'open' && !keyCarried(campaign, pack, said((whole.locked as Row).keyItemId))) return fail('Nobody in the party carries the key to this door.');
      } else if (['blocked', 'broken'].includes(was) || ['blocked', 'broken'].includes(to)) return fail('That door has changed since. Tap it again.');
      else if (was === to) return fail(`The door is ${to} already.`);
      const named = said(label).slice(0, 200) || null;
      if (standing) parts.change(standing, { state: to, under: to === 'blocked' ? standing.state : null, ...(named ? { label: named } : {}) }, tag);
      else {
        const at = new Date().toISOString();
        const onGrid = grid !== undefined && grid !== null;
        standing = {
          id: parts.newId(), campaign_id: campaign, pack_id: onGrid ? null : pack, route_entry_id: way || null, grid_id: onGrid ? grid : null, door_number: onGrid ? door : null, label: named,
          state: to, under: to === 'blocked' ? was : null, undone: false, version: 1, created_by: parts.me(), created_at: at, updated_at: at,
        };
        tables.door_states.push(standing);
        parts.log('door_states', structuredClone(standing), tag);
      }
      return { data: { ...standing }, error: keepSights(campaign, sights, tag) };
    },
  };

  return { wayHidden, wayShown, revealOf, wayStateKept, wasOnce, unsafe, keepSight, keepSights, forPlayers, rpcs };
}
