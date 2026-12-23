// A way's state for the campaign (EB8; spec encounter-loop-b, "A locked way" and "A way that opens after an event";
// elb-6 A, elb-7 A; supabase/migrations/20261209150000_eb8_805_way_states.sql): which locked ways the GM let the party
// through (they stay open), which ways that wait for an event the GM opened, and, for a lock still shut, the key the pack
// names and who in the party carries it. The GM's reads alone: a player's device reads no way's state, no lock and no
// key (their ways on gain an opened way, and nothing else). No screen here: Move on (moveOnWays.ts, moveOnRows.ts) uses it.

import { groupOf, type GroupOf } from '../../core/partyGroups.ts';
import type { Db } from '../../core/supabase.ts';
import { readEntries, rowsOf } from '../library/entryRead.ts';
import { inSentence } from './moveOn.ts';
import { marksNow, type PackRoutes } from './renamedWays.ts';

/** The ways of one adventure pack opened in a campaign, by the route's pack id. */
export interface WayStates {
  /** Locked ways the GM let them through ("open"): no lock line, no question. */
  open: ReadonlySet<string>;
  /** Ways with `onlyAfter` the GM opened ("opened"): a way as any other. */
  opened: ReadonlySet<string>;
}

/** No way opened yet. */
export const NO_WAY_STATES: WayStates = { open: new Set(), opened: new Set() };

/** The ways of `packId` opened in the campaign, its rows not undone; `routes`: the pack's, for its renames (`marksNow`).
 *  Null when it can't be read. */
export async function loadWayStates(db: Db, campaignId: string, packId: string, routes: Promise<PackRoutes | null>): Promise<WayStates | null> {
  const [{ data, error }, known] = await Promise.all([
    db.from('way_states').select('route_entry_id, state').eq('campaign_id', campaignId).eq('pack_id', packId).eq('undone', false),
    routes,
  ]);
  if (error || !known) return null;
  return wayStatesOf(data ?? [], known);
}

/**
 * What the GM's Scene's slice already holds for Move on (ST3c, #1203; public.scene_for_gm): the newest expedition's
 * visits (each group's newest first, as the read orders them), the places they stand at, and the campaign's way states.
 */
export interface MoveOnFrom {
  visits: readonly Record<string, unknown>[];
  places: readonly Record<string, unknown>[];
  wayStates: readonly Record<string, unknown>[];
}

type Visit = Record<string, unknown> & { group_number: unknown; place_id: unknown };
type HerePlace = { data: { id: unknown; name: unknown; pack_id: unknown; pack_entry_id: unknown } };

/**
 * Move on's first reads (moveOnWays.ts, loadMoveOn): the expedition's visits not undone or moved on, ordered by group,
 * each group's newest first, and the first group's place; from the slice's rows when given (ST3c). Null when the party
 * is at no pack place, or when something can't be read.
 */
export async function moveOnStart(db: Db, campaignId: string, expeditionId: string, from?: MoveOnFrom): Promise<{ visits: { data: Visit[] }; herePlace: HerePlace } | null> {
  const visits = from
    ? { data: from.visits.filter((v) => v.expedition_id === expeditionId) as Visit[], error: null }
    : await db.from('group_places').select('group_number, place_id, created_at').eq('campaign_id', campaignId).eq('expedition_id', expeditionId).eq('undone', false).eq('moved_on', false).order('group_number').order('created_at', { ascending: false });
  if (visits.error) return null;
  const first = (visits.data ?? [])[0];
  if (!first?.place_id) return null;
  const herePlace = from
    ? { data: (from.places.find((p) => p.id === first.place_id) ?? null) as HerePlace['data'] | null, error: null }
    : await db.from('places').select('id, name, pack_id, pack_entry_id').eq('id', String(first.place_id)).maybeSingle();
  if (herePlace.error || !herePlace.data?.pack_id || !herePlace.data.pack_entry_id) return null;
  return { visits: { data: (visits.data ?? []) as Visit[] }, herePlace: { data: herePlace.data } };
}

/** One pack's way states from their rows (`loadWayStates`' turn; the GM's Scene's slice, ST3c), by the routes' ids now;
 *  with no `routes`, by the ids as stored. Pure. */
export function wayStatesOf(rows: readonly Record<string, unknown>[], routes: PackRoutes): WayStates {
  const idsOf = (open: boolean) => new Set(marksNow(rows.filter((row) => (row.state === 'open') === open), routes).keys());
  return { open: idsOf(true), opened: idsOf(false) };
}

/**
 * The `hidden` routes of a pack the GM has shown to the players in the campaign (DT3, `way.reveal`; way_reveals shown,
 * not undone), by the route's pack id; `routes`: the pack's, for its renames (`marksNow`; two marks of one moment: hidden).
 * The GM's read (row-level security: a player reads none). Null when it can't be read.
 */
export async function loadWayReveals(db: Db, campaignId: string, packId: string, routes: Promise<PackRoutes | null>): Promise<Set<string> | null> {
  const [{ data, error }, known] = await Promise.all([
    db.from('way_reveals').select('route_entry_id, shown, updated_at').eq('campaign_id', campaignId).eq('pack_id', packId).eq('undone', false),
    routes,
  ]);
  if (error || !known) return null;
  const marks = marksNow(data ?? [], known, (a, b) => Number(a.shown) - Number(b.shown));
  return new Set([...marks].flatMap(([id, mark]) => (mark.shown === true ? [id] : [])));
}

/** A route as the GM's Move on reads it in the campaign: a hidden one the GM has shown (`loadWayReveals`) reads as not hidden. */
export function asRevealed<T extends { id: string; hidden: boolean }>(route: T | null, reveals: ReadonlySet<string>): T | null {
  return route?.hidden && reveals.has(route.id) ? { ...route, hidden: false } : route;
}

/** A lock's key as the GM's step names it: the item's name in the packs, and who in the party carries it. */
export interface KeyHeld {
  /** The item's name; null when no attached pack has an item by that id (the step then names no key). */
  name: string | null;
  /** The names of those in the party who carry it, sorted; empty when no one does. */
  carriers: string[];
}

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/**
 * The keys `keyIds` (items' pack ids, as a route's `locked.keyItemId` names them), each with its name and who carries it
 * (elb-6 A: "names the key and who in the party carries it"): an item of `packId` by that id, else one of another pack
 * the campaign uses; a carrier is anyone in play in the party (a character, a hireling, an animal or a vehicle,
 * approved and active) with a line of that item, approved, at least one. With `groupsHere`, only those in one of those
 * groups count: the party at the door, not someone left in town or in a group split off elsewhere (review of PR 797,
 * finding 3; anyone with no group row is with the party). The GM's read. Null when it can't be read.
 */
export async function loadKeysHeld(db: Db, campaignId: string, packId: string, keyIds: readonly string[], groupsHere?: ReadonlySet<number>): Promise<Map<string, KeyHeld> | null> {
  const out = new Map<string, KeyHeld>();
  const ids = [...new Set(keyIds.filter(Boolean))];
  if (ids.length === 0) return out;
  const packs = await db.from('campaign_packs').select('pack_id').eq('campaign_id', campaignId);
  if (packs.error) return null;
  const packIds = [...new Set([packId, ...(packs.data ?? []).map((p) => String(p.pack_id))])];
  // The items' names alone, through the one shared read of library entries (spec setting-in-play): no data, so no hidden part.
  const items = rowsOf(await readEntries(db, { packIds, kinds: ['item'], entryIds: ids, fields: [] }));
  if (!items) return null;
  // The adventure's own item first, else the first pack that has one.
  const itemOf = new Map<string, { packId: string; name: string }>();
  for (const row of [...items].sort((a, b) => Number(b.packId === packId) - Number(a.packId === packId))) {
    const id = row.packEntryId;
    if (!itemOf.has(id)) itemOf.set(id, { packId: row.packId, name: text(row.name) || id });
  }
  const found = [...itemOf.keys()];
  const lines = found.length === 0 ? { data: [], error: null } : await db.from('inventory_lines').select('actor_id, source_pack_id, source_entry_id, qty').eq('campaign_id', campaignId).eq('approval', 'approved').in('source_entry_id', found).gt('qty', 0);
  if (lines.error) return null;
  const held = (lines.data ?? []).filter((l) => l.actor_id && itemOf.get(String(l.source_entry_id))?.packId === String(l.source_pack_id));
  const actorIds = [...new Set(held.map((l) => String(l.actor_id)))];
  // Who they are and which group each is in, asked for at once (FB-3, #1369: one round trip fewer).
  const [actors, groupRows] = await Promise.all([
    actorIds.length === 0 ? { data: [], error: null } : db.from('actors').select('id, name').eq('campaign_id', campaignId).in('id', actorIds).in('kind', ['pc', 'hireling', 'animal', 'vehicle']).eq('approval', 'approved').eq('status', 'active'),
    groupsHere && actorIds.length > 0 ? db.from('party_group_members').select('actor_id, group_number').eq('campaign_id', campaignId).in('actor_id', actorIds) : { data: [], error: null },
  ]);
  if (actors.error || groupRows.error) return null;
  const members: GroupOf = new Map((groupRows.data ?? []).map((m) => [String(m.actor_id), Number(m.group_number)]));
  const inParty = (id: string) => !groupsHere || groupsHere.has(groupOf(members, id));
  const nameOf = new Map((actors.data ?? []).filter((a) => inParty(String(a.id))).map((a) => [String(a.id), text(a.name)]));
  for (const id of ids) {
    const item = itemOf.get(id);
    const carriers = item ? [...new Set(held.filter((l) => String(l.source_entry_id) === id).flatMap((l) => nameOf.get(String(l.actor_id)) || []))] : [];
    out.set(id, { name: item?.name ?? null, carriers: carriers.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' })) });
  }
  return out;
}

/** The pack's words as a sentence: a full stop added where they end in none. */
const sentence = (words: string) => (/[.!?…]$/.test(words) ? words : `${words}.`);

/**
 * Move on's words for a way's state (EB8; frames 69-10 to 69-12, 69-15 A and B; the words table of page 69). The lock's
 * and the key's names, the far end and the pack's note are the packs'; the rest the app's. What the log says too is
 * core's (`WAY_LOG_WORDS`, src/core/moveWords.ts).
 */
export const WAY_WORDS = {
  /** A shut lock's row (69-11 D): "Locked: the strongroom door." (no name: "Locked."). */
  lockedRow: (name: string | null) => (name ? `Locked: ${inSentence(name)}.` : 'Locked.'),
  /** The step's block heading (69-10): "Locked: the strongroom door" (no name: "Locked"). */
  lockedHead: (name: string | null) => (name ? `Locked: ${inSentence(name)}` : 'Locked'),
  /** The key, before its name in bold (69-10): "Opens with the **Iron key**." */
  opensWith: 'Opens with the',
  /** Who carries the key (69-10, 69-11 C): "Wren carries it.", "Ash and Wren carry it.", "No one in the party carries it." */
  carriers: (names: readonly string[]) => {
    if (names.length === 0) return 'No one in the party carries it.';
    if (names.length === 1) return `${names[0]} carries it.`;
    return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} carry it.`;
  },
  /** A way not open yet, on its row (69-12 B, F): "Not open: when three lamps are lit." (no words: "Not open."). */
  notOpen: (note: string) => (note.trim() ? `Not open: ${sentence(note.trim())}` : 'Not open.'),
  /** Its button (69-12 B), and the button's spoken name: "Open the way to 5. The Reed Gate". */
  openButton: 'Open the way',
  openLabel: (to: string) => `Open the way to ${to}`,
  /** The toast after Open the way (69-12 C): "Opened the way to 5. The Reed Gate." */
  opened: (to: string | null) => (to ? `Opened the way to ${to}.` : 'Opened the way.'),
};
