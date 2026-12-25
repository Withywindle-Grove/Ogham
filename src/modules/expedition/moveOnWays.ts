// Move on's wiring, its data and rules (piece 5b-0 of docs/plans/dec-7-5-place-page-and-map.md, ruled by the lead on
// 2026-11-14; dec-4 pieces b and d; pt-f2, pt-f3). The GM's ways on from the place the party is in, as the pack links
// them (readRoute: a one-way link counts only from its start; a hidden one is marked), what the players know of each
// far end, each way's time in the campaign's turns, and the refusal while the party is split. The GM's alone: a
// player's device never reads a route (routes.ts); players read their narrow `campaign_ways_on` (waysOn.ts).
// No screen here: moveOnRows.ts turns this read into the rows MoveOnSheet (src/ui/MoveOnParts.tsx) draws, through
// src/app/MoveOn.tsx.

import type { Db } from '../../core/supabase.ts';
import { allRows } from '../library/allRows.ts';
import { readEntries, readEntry, rowsOf } from '../library/entryRead.ts';
import { obstacleOf, readBarrier, readRoute, routeOpen, type Barrier, type Route, type RouteWay } from '../library/routes.ts';
import { ofKindByRef } from '../library/stack.ts';
import { loadWaysOn } from '../library/waysOn.ts';
import { toSeconds, type TimeUnits } from './clock.ts';
import { leftLandingsOf, loadLeftPlaces } from './leftLandings.ts';
import { loadGroupsInPlay } from './groupPlay.ts';
import { shownToGroups } from './shownToGroups.ts';
import { POINT_TO_POINT_UNIT } from './modes.ts';
import { loadPlaceChain, loadRuleSwitches, wayOutHere, type ChainEntry, type RuleSwitch } from './placeRules.ts';
import { waysInPlay } from './placesInPlay.ts';
import { loadRenames, type PackLocationReads } from './renamedPlaces.ts';
import { doorLetsThrough, doorStateOf, loadDoorStates } from './doors.ts';
import { asRevealed, loadKeysHeld, loadWayReveals, loadWayStates, moveOnStart, wayStatesOf, type KeyHeld, type MoveOnFrom } from './wayStates.ts';

/** What the players know of a far end (MoveOnParts' `ShownToPlayers`, the same three). */
export type ShownToPlayers = 'shown' | 'unshown' | 'hidden';

/** A link leaving the place the party is in, read from here: the far end is the other end of the route. */
export interface WayFromHere {
  route: Route;
  /** The pack's id of the place the link leads to: the id it has now, where the route names an old one. */
  farEnd: string;
  /** The link's obstacle, the GM's (readBarrier); null when it has none. */
  barrier: Barrier | null;
  /** Its lock is shut (EB8, elb-6 A): `locked`, and no party let through it yet in this campaign. */
  locked?: boolean;
  /** It waits for the GM to open it (`onlyAfter`, EB8, elb-7 A), not opened yet: Open the way in place of its ways. */
  closed?: boolean;
}

/**
 * The links leaving `here` (pt-f3): a route from here leads to its `to`; a route to here leads back to its `from`
 * unless it is one-way. A route with no way of moving that has a time gives no button, so it is left out. A route
 * from a place to itself is left out too (it goes nowhere).
 *
 * A route may still name a renamed place by its old id (#546), read as the players' `campaign_ways_on` reads it: the far
 * end through `renames` (`loadRenames`); the near end by `here`, the place's id now, or `madeAs`, the id the campaign's
 * place was made with.
 */
export function waysFrom(routes: readonly { route: Route; barrier: Barrier | null }[], here: string, madeAs = here, renames: ReadonlyMap<string, string> = new Map()): WayFromHere[] {
  const isHere = (id: string) => id === here || id === madeAs;
  return routes.flatMap(({ route, barrier }) => {
    const leaves = isHere(route.from);
    if (route.ways.length === 0 || (!leaves && (route.oneWay || !isHere(route.to)))) return [];
    const far = leaves ? route.to : route.from;
    const farEnd = renames.get(far) ?? far;
    return farEnd === here ? [] : [{ route, farEnd, barrier }];
  });
}

/**
 * The routes of a pack that are open in this campaign (F5, G-229): a route with `opensAfter` only once a group of the
 * campaign has been at that place, on a visit not undone, in an expedition not undone; a route with `onlyAfter` only
 * once the GM has opened it (EB8, `opened`; read here when not given). Reads nothing more when no route waits. Null when
 * it can't be read. The GM's readers use it (Move on, the way out); the players' own read, `campaign_ways_on`, gates by
 * the same rules (20261209180000_elb_805_reveal_on_open.sql): the id a route waits for and the id a place was made with are
 * each read through the pack's renames (`loadRenames`).
 */
export async function openRoutes<T extends { route: Route }>(db: Db, campaignId: string, packId: string, routes: readonly T[], renames: ReadonlyMap<string, string>, opened?: ReadonlySet<string>): Promise<T[] | null> {
  // The ways the GM opened (EB8): read only when a route waits for that and the caller has not read them.
  let openedNow = opened ?? new Set<string>();
  if (!opened && routes.some(({ route }) => route.onlyAfter)) {
    const states = await loadWayStates(db, campaignId, packId);
    if (!states) return null;
    openedNow = states.opened;
  }
  // Turned round (review R3 of spec A): from the few places routes wait for, to their visits, never every visit of the
  // campaign; each read goes a page at a time (allRows), so a campaign of more than 1000 visits reads them all.
  const now = (id: string) => renames.get(id) ?? id;
  const waitedFor = new Set(routes.flatMap(({ route }) => (route.opensAfter ? [now(route.opensAfter)] : [])));
  if (waitedFor.size === 0) return routes.filter(({ route }) => routeOpen(route, new Set(), openedNow));
  // A place made before its entry was renamed keeps the old id (#315 part c): the ids those entries had count too.
  const madeAs = [...waitedFor, ...[...renames].flatMap(([old, id]) => (waitedFor.has(id) ? [old] : []))];
  const places = await allRows((from, to) =>
    db.from('places').select('id, pack_entry_id').eq('campaign_id', campaignId).eq('pack_id', packId).in('pack_entry_id', madeAs).order('id').range(from, to),
  );
  if (!places) return null;
  const entryOf = new Map(places.map((p) => [String(p.id), p.pack_entry_id ? now(String(p.pack_entry_id)) : '']));
  const visits =
    entryOf.size === 0
      ? []
      : await allRows((from, to) =>
          db.from('group_places').select('id, place_id, expedition_id').eq('campaign_id', campaignId).eq('undone', false).in('place_id', [...entryOf.keys()]).order('id').range(from, to),
        );
  if (!visits) return null;
  const expeditionIds = [...new Set(visits.map((v) => String(v.expedition_id)))];
  const live = expeditionIds.length === 0 ? [] : await allRows((from, to) => db.from('expeditions').select('id').in('id', expeditionIds).eq('undone', false).order('id').range(from, to));
  if (!live) return null;
  const liveIds = new Set(live.map((e) => String(e.id)));
  const visited = new Set(visits.filter((v) => liveIds.has(String(v.expedition_id))).map((v) => entryOf.get(String(v.place_id)) ?? '').filter(Boolean));
  return routes.filter(({ route }) => routeOpen(route.opensAfter ? { ...route, opensAfter: now(route.opensAfter) } : route, visited, openedNow));
}

/**
 * The unit of one step in point to point at a place (p2p-6: "its unit of time … from the place"): the unit its ways
 * are timed in, where they all share one. Where they are timed in different units, or the place has no way on, the
 * rulings don't say: until that is ruled it is the campaign's turn, the unit Move on already counts every way in
 * (`moveTime`, pt-f2). A way's amount plays no part, and a way whose unit is blank says nothing: the others decide.
 * Takes any ways with a unit: the GM's, or the players' own narrow read.
 */
export function stepUnitOfWays(ways: readonly Pick<RouteWay, 'unit'>[]): string {
  const units = new Set(ways.map((way) => way.unit.trim().toLowerCase()).filter(Boolean));
  const [only] = units;
  return units.size === 1 && only ? only : POINT_TO_POINT_UNIT;
}

/** The same, from the GM's read of the ways leaving the place the party is in (`loadMoveOn`); a way not open yet (EB8) has no say. */
export function stepUnitHere(read: Pick<MoveOnRead, 'ways'>): string {
  return stepUnitOfWays(read.ways.filter((link) => !link.closed).flatMap((link) => link.route.ways));
}

/**
 * What the players know of a far end, on the GM's row (frame 11): a hidden link is "hidden" whatever was shown; else
 * "shown" once a piece of that place has been shown to a group in this campaign (the test `campaign_ways_on` and
 * `party_moves` use), "unshown" before.
 */
export function shownOf(hidden: boolean, farShown: boolean): ShownToPlayers {
  if (hidden) return 'hidden';
  return farShown ? 'shown' : 'unshown';
}

/** A way's key on its destination's row: the route's id and the way's own id, so two links to one place never clash. */
export const wayKeyOf = (routeId: string, way: Pick<RouteWay, 'by'>): string => `${routeId}|${way.by}`;

/** The move's time in the campaign's turns and seconds, or why it can't be made. */
export type MoveTime = { turns: number; seconds: number } | { refusal: string };

/**
 * How long a way takes, as the database's Move on takes it (pt-f2, #637): whole turns of this campaign, and the same
 * in seconds. The way's own time and any obstacle's extra turns. A way counted in another unit is turned into turns;
 * one that isn't a whole number of turns, or takes no time, can't be a move.
 */
export function moveTime(way: Pick<RouteWay, 'value' | 'unit'>, extraTurns: number, units: TimeUnits): MoveTime {
  const turn = units.turn;
  const own = toSeconds({ value: way.value, unit: way.unit }, units);
  if (!turn || own === null) return { refusal: `This way’s time can’t be read in turns. Check the adventure pack.` };
  const seconds = own + Math.max(0, extraTurns) * turn;
  if (seconds === 0) return { refusal: 'This way takes no time: a move takes at least 1 turn. Use Somewhere else instead.' };
  if (seconds % turn !== 0) return { refusal: 'This way’s time isn’t a whole number of turns. Check the adventure pack.' };
  return { turns: seconds / turn, seconds };
}

/** The database's refusal while the party is split (pt-f3 point 3, ruled 2026-11-11), said before the move is sent. */
export const SPLIT_PARTY_WORDS = 'Join the party up first: for now a move between linked places takes the whole party.';

/**
 * Whether Move on can go now, for the pop-up that stays tappable (pt-f3 point 3: no disabled button, no hiding): the
 * refusal's words while the party is in more than one group, else null.
 */
export function moveBlocked(groupCount: number): string | null {
  return groupCount > 1 ? SPLIT_PARTY_WORDS : null;
}

// ---- The GM's read ----

/** A place a link leads to, as the GM's Move on lists it. */
export interface FarEnd {
  /** The pack's id for it. */
  entryId: string;
  /** Its name in the pack (the far end's own; the id when the pack has no such place). */
  name: string;
  /** Its number on the map's key, as the pack writes it; null without one. */
  number: string | null;
  /** The campaign's place for it; null until the campaign makes it (place.fromPack, before the move). */
  placeId: string | null;
  /** A piece of it has been shown to a group in this campaign. */
  shown: boolean;
  /**
   * The place it sits in (the pack's `parentId`), for the GM's heading over its rows (WT1 A): its id and its name in
   * the pack; null when it sits in none. Read from the entry as every reader reads it.
   */
  area: { entryId: string; name: string } | null;
}

/**
 * What the players of the group here read on a far end's row, from their own read (`campaign_ways_on`, sf-9): its map
 * number as sent, and whether it stands under "Elsewhere". Only for a far end they have not explored.
 */
export interface PlayersRead {
  number: string | null;
  elsewhere: boolean;
}

/** What the GM's Move on needs, read for the place the party is in. */
export interface MoveOnRead {
  here: { placeId: string; packId: string; entryId: string; name: string };
  ways: WayFromHere[];
  farEnds: Map<string, FarEnd>;
  /** How many groups the party is in now, each with someone in it (more than one: the move is refused, `moveBlocked`). */
  groups: number;
  /** The chain of each place an obstacle's crossing passes (`barrier.through`), by its id, for its name and check. */
  throughs: Map<string, ChainEntry[]>;
  /**
   * The chain of each far end, by its pack id, for whether its "none" is in force (G-27, dg-4): a move into such a place
   * asks for no check (`intoNoneOf`).
   */
  farChains: Map<string, ChainEntry[]>;
  /** The chain of the party's place (it, then the places it sits in): its Area, for a move's crossing (EB7, `crossingOf`). */
  hereChain: ChainEntry[];
  /** The GM's switches on places' rules (a place's own check in force or not). */
  switches: RuleSwitch[];
  /** The pack marks the place the party is at a way out (`wayOutHere`): Move on's list ends with "End expedition" (B10). */
  wayOut: boolean;
  /** The pack's id of the place the party's place sits in (its `parentId`): its Area's rows come first (WT1 A). */
  hereArea: string | null;
  /**
   * What the players of the party's group read of each far end not explored, by the far end's pack id, from their own
   * read (sf-9); a far end missing here (nothing of this place shown to them yet, or the read failed) is said by its
   * number alone (`playersLineOf`).
   */
  players: Map<string, PlayersRead>;
  /** The players' own read failed (cs-22): their lines fall back to the far end's number, and Move on says so. */
  playersUnread: boolean;
  /**
   * The keys of the locks still shut on the ways from here (EB8, elb-6 A), by the item's pack id (`locked.keyItemId`):
   * the item's name and who in the party carries it (`loadKeysHeld`). A key no pack has is missing here.
   */
  keys: Map<string, KeyHeld>;
  /** Each route's row id to its pack id: the caller's ask names its way by the players' row id (sl-1, #911). */
  routeRows: Map<string, string>;
}

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/**
 * The GM's Move on, read for the expedition under way: where the party's first group is, the links leaving it in that
 * place's pack, and each far end's name, number, campaign place and whether it was shown. Null when the party is at
 * no pack place, or when something can't be read. `asked`: the row of the route a waiting ask names, there though it is
 * switched off: until `campaign_ways_on` leaves such a way out too, the caller can ask for it (#2086).
 */
export async function loadMoveOn(db: Db, campaignId: string, expeditionId: string, from?: MoveOnFrom, asked?: string): Promise<MoveOnRead | null> {
  const start = await moveOnStart(db, campaignId, expeditionId, from);
  if (!start) return null;
  const { visits, herePlace } = start;
  const packId = String(herePlace.data.pack_id);
  const herePlaceId = String(herePlace.data.id);
  // The place's entry: by the id it was made with, else the entry that replaced that id (#315 part c; nothing rewritten).
  const madeAs = String(herePlace.data.pack_entry_id);
  let hereEntry = madeAs;
  const oldIdsReads: PackLocationReads = new Map();
  const hereLocation = (id: string) => readEntry(db, { packId, kind: 'location', entryId: id, hidden: true });

  // FB-3 (#1369): every read that needs nothing read before it is sent now, beside the first ones, and waited for only
  // where its answer is used: the GM's switches, the players' own read and the chain of the party's place (read from
  // the id the place was made with, which the chain follows to the entry that replaced it, as below).
  const early = Promise.all([loadRuleSwitches(db, campaignId), loadPlaceChain(db, packId, madeAs, oldIdsReads), loadWaysOn(db, campaignId)]);
  // A load that stops early leaves them unwaited: never an unhandled failure.
  early.catch(() => undefined);
  const [routeRead, firstHere, renames, states, doors, reveals, groups] = await Promise.all([
    readEntries(db, { packIds: [packId], kinds: ['route'], hidden: true }),
    hereLocation(madeAs),
    loadRenames(db, packId, oldIdsReads),
    from ? wayStatesOf(from.wayStates.filter((w) => w.pack_id === packId)) : loadWayStates(db, campaignId, packId), loadDoorStates(db, campaignId, packId), loadWayReveals(db, campaignId, packId),
    loadGroupsInPlay(db, campaignId, visits.data.map((v) => Number(v.group_number))),
  ]);
  let hereRow = firstHere;
  const whole = rowsOf(routeRead);
  if (!whole || hereRow.kind === 'couldNotRead' || !renames || !states || !doors || !reveals || !groups) return null;
  // The groups whose current place is this one (each group's newest visit not moved on); a group nobody is in is nowhere.
  const groupsHere = new Set<number>();
  const seenGroups = new Set<number>();
  for (const v of visits.data ?? []) {
    const g = Number(v.group_number);
    if (seenGroups.has(g)) continue;
    seenGroups.add(g);
    if (String(v.place_id) === herePlaceId && groups.has(g)) groupsHere.add(g);
  }
  const renamed = renames.get(madeAs);
  if (hereRow.kind === 'nothing' && renamed) {
    hereEntry = renamed;
    hereRow = await hereLocation(hereEntry);
    if (hereRow.kind === 'couldNotRead') return null;
  }
  const hereData = hereRow.kind === 'found' ? hereRow.row.data : {};
  const wayOut = wayOutHere([{ data: hereData }]);
  const hereArea = text(hereData.parentId) || null;
  // EB8: a lock the GM let a party through, or a door the GM opened or spiked (DT4, elb-6), stays open (its barrier as
  // the pack wrote it, never forced to a question); a way waiting for the GM stands closed, with Open the way.
  const shut = (route: Route) => !!route.locked && !doorLetsThrough(doorStateOf(route, doors.get(route.id) ?? null, states.open.has(route.id)));
  const closed = (route: Route) => !!route.onlyAfter && !states.opened.has(route.id);
  const read = whole.flatMap((r) => {
    const route = asRevealed(readRoute(r.packEntryId, r.data), reveals);
    const barrier = readBarrier(r.data.barrier, 'gm');
    return route ? [{ route, barrier: shut(route) ? obstacleOf(route, barrier) : barrier }] : [];
  });
  const open = await openRoutes(db, campaignId, packId, read, renames, states.opened);
  if (!open) return null;
  const listed = new Set(open.map(({ route }) => route.id));
  const routes = read.filter(({ route }) => listed.has(route.id) || closed(route));
  const ways = waysFrom(routes, hereEntry, madeAs, renames).map((way) => ({ ...way, ...(shut(way.route) ? { locked: true } : {}), ...(closed(way.route) ? { closed: true } : {}) }));
  const keyIds = ways.flatMap((w) => (w.locked && w.route.locked?.keyItemId ? [w.route.locked.keyItemId] : []));
  const farIds = [...new Set(ways.map((w) => w.farEnd))];
  // The keys and the chains of the places the ways pass and lead to need only the ways: sent now, beside the far ends' reads.
  const throughIds = [...new Set(ways.flatMap((w) => (w.barrier?.through ? [w.barrier.through] : [])))];
  const chainIds = [...throughIds, ...farIds];
  const late = Promise.all([loadKeysHeld(db, campaignId, packId, keyIds, groupsHere.size > 0 ? groupsHere : undefined), ...chainIds.map((id) => loadPlaceChain(db, packId, id, oldIdsReads))]);
  late.catch(() => undefined);

  const farEnds = new Map<string, FarEnd>();
  const players = new Map<string, PlayersRead>();
  let left: Set<string> | null = new Set();
  let playersUnread = false;
  // The ways in play (#2086): none to a place, nor by a way, that the campaign has switched off.
  let offered: WayFromHere[] = [];
  if (farIds.length > 0) {
    // Two lines read side by side (FB-3, #1369): the far ends' entries, then the places they sit in; and the campaign's
    // places for them, then what was shown there and which were left. Neither waits for the other.
    const named = readEntries(db, { packIds: [packId], kinds: ['location'], entryIds: farIds, hidden: true }).then(async (entryRead) => {
      const entries = rowsOf(entryRead);
      if (!entries) return null;
      // The places the far ends sit in, for the GM's headings (WT1 A): their names in the pack.
      const parentOf = new Map<string, string | null>();
      for (const id of farIds) {
        const data = ofKindByRef(entries, 'location', id)?.data ?? {};
        parentOf.set(id, text(data.parentId) || null);
      }
      const parentIds = [...new Set([...parentOf.values()].filter((p): p is string => p !== null))];
      const parents = rowsOf(await readEntries(db, { packIds: [packId], kinds: ['location'], entryIds: parentIds, fields: [] }));
      return parents && { entries, parentOf, parents };
    });
    const made = (async () => {
      const places = await db.from('places').select('id, pack_entry_id').eq('campaign_id', campaignId).eq('pack_id', packId).eq('undone', false).in('pack_entry_id', farIds);
      if (places.error) return null;
      const placeOf = new Map((places.data ?? []).map((p) => [String(p.pack_entry_id), String(p.id)]));
      // A far end's place made before its entry was renamed is stored under the old id (#315 part c).
      const oldIds = [...renames].flatMap(([old, now]) => (farIds.includes(now) && !placeOf.has(now) ? [old] : []));
      if (oldIds.length > 0) {
        const older = await db.from('places').select('id, pack_entry_id, created_at').eq('campaign_id', campaignId).eq('pack_id', packId).eq('undone', false).in('pack_entry_id', oldIds).order('created_at').order('id');
        if (older.error) return null;
        for (const p of older.data ?? []) {
          const now = renames.get(String(p.pack_entry_id));
          if (now && !placeOf.has(now)) placeOf.set(now, String(p.id));
        }
      }
      const [shown, left] = await Promise.all([shownToGroups(db, campaignId, [herePlaceId, ...placeOf.values()]), loadLeftPlaces(db, campaignId, placeOf, groupsHere)]);
      return shown && left && { placeOf, shown, left };
    })();
    const [names, campaignPlaces] = await Promise.all([named, made]);
    if (!names || !campaignPlaces) return null;
    const { entries, parentOf, parents } = names;
    const { placeOf, shown } = campaignPlaces;
    left = campaignPlaces.left;
    const askedRoute = whole.find((r) => r.id === asked)?.packEntryId;
    const inPlay = await waysInPlay(db, campaignId, ways, { packId, entryId: hereEntry }, [...(hereRow.kind === 'found' ? [hereRow.row] : []), ...entries, ...whole], (id) => placeOf.has(id), (id) => id === askedRoute);
    if (!inPlay) return null;
    offered = inPlay;
    const offeredEnds = new Set(offered.map((w) => w.farEnd));
    const [, , waysOn] = await early;
    // As campaign_ways_on gives it to a group at this place: nothing at all until something of this place has been
    // shown to that group (mc-28b), and a far end's name only once something of it has been shown to the same group.
    // The GM's row says "Shown" when that is so for any group here now.
    const hereGroups = [...groupsHere].filter((g) => shown.has(`${herePlaceId}:${g}`));
    const farShown = (placeId: string) => hereGroups.some((g) => shown.has(`${placeId}:${g}`));
    playersUnread = waysOn === null;
    const parentName = new Map(parents.map((p) => [p.packEntryId, text(p.name)]));
    for (const id of offeredEnds) {
      const entry = ofKindByRef(entries, 'location', id);
      const data = entry?.data ?? {};
      const placeId = placeOf.get(id) ?? null;
      const parent = parentOf.get(id) ?? null;
      // A parent the pack doesn't name (not found, or no name) gives no heading: never its raw id.
      const parentTitle = parent ? parentName.get(parent) : undefined;
      const area = parent && parentTitle ? { entryId: parent, name: parentTitle } : null;
      farEnds.set(id, { entryId: id, name: text(entry?.name) || id, number: text(data.key) || null, placeId, shown: placeId !== null && farShown(placeId), area });
    }
    // What the party's group reads of each far end (sf-9), from the players' own read, which the GM may call too: the
    // first group here that has a row for it (a split party can't move on anyway: `moveBlocked`). Its rows name the
    // library's row of a route, the GM's ways its pack id.
    const routeOfRow = new Map(whole.map((r) => [r.id, r.packEntryId]));
    const farOfRoute = new Map(ways.map((w) => [w.route.id, w.farEnd]));
    for (const link of [...(waysOn ?? [])].sort((a, b) => a.groupNumber - b.groupNumber)) {
      if (!groupsHere.has(link.groupNumber) || link.to) continue;
      const far = farOfRoute.get(routeOfRow.get(link.routeId) ?? '');
      if (far && offeredEnds.has(far) && !players.has(far)) players.set(far, { number: link.number, elsewhere: link.elsewhere });
    }
  }
  const [[switches, hereChain], [keys, ...chains]] = await Promise.all([early, late]);
  if (!switches || !hereChain || !keys || chains.some((c) => c === null)) return null;
  const chainOfId = (ids: readonly string[], from: number) => new Map(ids.map((id, i) => [id, chains[from + i] as ChainEntry[]]));
  const throughs = chainOfId(throughIds, 0);
  const farChains = chainOfId(farIds, throughIds.length);
  // No way back to a landing place (fx3-1): a far end that is its Area's arrival place, left, is not offered at all.
  for (const id of leftLandingsOf(farChains, left ?? new Set())) [farEnds, farChains, players].forEach((m) => m.delete(id));
  return { here: { placeId: String(herePlace.data.id), packId, entryId: hereEntry, name: text(herePlace.data.name) }, ways: offered.filter((w) => farEnds.has(w.farEnd)), farEnds, groups: groups.size, throughs, farChains, hereChain, switches, wayOut, hereArea, players, playersUnread, keys, routeRows: new Map(whole.map((r) => [r.id, r.packEntryId])) };
}

