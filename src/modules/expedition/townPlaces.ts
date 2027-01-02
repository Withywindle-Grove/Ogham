// The town screen as the campaign keeps it (M5b step 6c; ruled 2026-10-30, ST3, ST12; town.ts is the pure part).
// places.town (supabase/migrations/20261104170000_m5b_6c_town_screen.sql) holds what the GM set for each place in a
// town; places is the GM's alone, so a hidden place in town never reaches a player's device (hard rule 5). Players
// read the places shown to their group through public.scene_town, and nothing else. Show players / Hide
// (town.showPlace) and Open / Closed (town.openPlace) are each one Verbose log line with Undo (the old value back).
// Where the party is for the screen: each group's current place in the newest expedition, under way or ended (after
// End expedition the party stays where it is, dt-2), so the screen works in town and in Downtime too.
import { defineCommand, failed, fromError, fromWrite, isGm, ok, type ChangeTarget, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { Json } from '../../core/database.types.ts';
import type { Db } from '../../core/supabase.ts';
import { readEntries, rowsOf } from '../library/entryRead.ts';
import { loadGroupPlaces, PLACE_COLUMNS as WHOLE_PLACE, readsAs, toPlace, type GroupPlace, type Place } from './placePlay.ts';
import { readPackLocations } from './renamedPlaces.ts';
import { withEntry, type TownPlaceRef, type TownState } from './town.ts';
import { townPlaceSentence } from './placeLog.ts';

const gmOnly = (user: CurrentUser, target: { campaignId: string }) => isGm(user, target.campaignId);
const PLACE_COLUMNS = 'id, campaign_id, name, description, version, safety, town, key_shown, common_shut';

type Change = { campaignId: string; place: Place; entry: TownPlaceRef };

/** A town as the campaign keeps it now, by its place's id (#2260), with the eye of its map's key (#2250); null when it couldn't be read. The GM's alone. */
export async function loadTownNow(db: Db, townId: string): Promise<Place | null> {
  const { data, error } = await db.from('places').select(WHOLE_PLACE).eq('id', townId).maybeSingle();
  return error || !data ? null : toPlace(data as Record<string, unknown>, null);
}

/** The place that the campaign made of a pack's (#2260). `id` null: none is made. The whole null: it couldn't be read. */
export async function loadMadePlace(db: Db, campaignId: string, { packId, packEntryId }: { packId: string; packEntryId: string }): Promise<{ id: string | null } | null> {
  const { data, error } = await db.from('places').select('id').eq('campaign_id', campaignId).eq('pack_id', packId).eq('pack_entry_id', packEntryId).eq('undone', false).order('created_at').limit(1);
  return error ? null : { id: data?.[0] ? String(data[0].id) : null };
}

/** The town's own row (FX3-15, #938; #711): its list of places is a field of it, so Undo on it leaves another town's. */
const townListRow = (input: Change): ChangeTarget => ({ table: 'places', id: input.place.id });

/**
 * The key of the id a renamed place in town was made with in the campaign (#533); null when it has had no other id, or was
 * never made in this town. Its own id first, as public.make_place_from_pack finds it; its town by any id the town had, as
 * private.town_part_of reads it (#569, point 5).
 */
async function madeKeyOf(db: Db, { campaignId, place, entry }: Change): Promise<CommandResult<string | null>> {
  if (!place.pack || !entry.oldKeys?.length) return ok(null);
  const keys = [entry.key, ...entry.oldKeys];
  const locations = await readPackLocations(db, place.pack.packId, new Map());
  if (!locations) return failed("Couldn't read the town's places. Check your connection and try again.");
  const townNow = locations.now.get(place.pack.entryId) ?? place.pack.entryId;
  const { data, error } = await db
    .from('places')
    .select('pack_entry_id')
    .eq('campaign_id', campaignId)
    .eq('pack_id', place.pack.packId)
    .in('pack_parent_id', [place.pack.entryId, townNow, ...(locations.byEntry.get(`location/${townNow}`) ?? [])])
    .eq('undone', false)
    .in('pack_entry_id', keys.map((key) => key.slice('place:'.length)))
    .order('created_at');
  if (error) return fromError(error);
  const made = data.map((row) => `place:${row.pack_entry_id}`);
  return ok(made.find((key) => key === entry.key) ?? made[0] ?? null);
}

/** The town's list as changed; `visitId`: the town opens with it, both or neither (public.show_town_place, #2098). */
async function writeTown(db: Db, input: Change & { others?: readonly Change['entry'][] }, change: { shown?: boolean; open?: boolean }, madeKey: string | null = null, visitId: string | null = null): Promise<CommandResult<Place & { townOpened: boolean }>> {
  const first = withEntry(input.place.town, input.entry, change, madeKey);
  const town = (input.others ?? []).reduce<TownState>((state, entry) => withEntry(state, entry, change), first);
  const asRead = (row: unknown): Place => ({ ...toPlace(row as Record<string, unknown>, null), notes: input.place.notes, notesVersion: input.place.notesVersion });
  if (visitId) {
    const { data, error } = await db.rpc('show_town_place', { visit: visitId, list: town as unknown as Json, seen_version: input.place.version });
    if (error) return fromError(error);
    const { town: row, opened } = data as { town: unknown; opened: boolean };
    return ok({ ...asRead(row), townOpened: opened });
  }
  const written = fromWrite(
    await db
      .from('places')
      .update({ town: town as unknown as Json, version: input.place.version })
      .eq('id', input.place.id)
      .select(PLACE_COLUMNS),
  );
  return written.ok ? ok({ ...asRead(written.value), townOpened: false }) : written;
}

/**
 * Show players / Hide on a place in town (ST3): the GM's, for every group in this town. Players read the town only
 * once the place itself is shown to their group (a piece of it shown on the visit; review finding 2, ruled B), so
 * `visitId` names the group's visit: the town opens with this place when players don't see it yet, in the same write
 * (#2098; the database decides, and its description stays closed). One log line, one Undo. The answer's `townOpened`
 * says so.
 * `others` are more places changed the same way in the same write (Hide all, piece F; hx-2): still one log line, one
 * Undo (the town's list as it was).
 */
export const showTownPlace = defineCommand({
  name: 'town.showPlace',
  describe: townPlaceSentence('shown'),
  // Showing the first place in town shows the town too, in the same request (M5b step 6c follow-up, review finding 2, ruled B); Undo closes both. 'making': until #2098 the town was shown by its description's show row, and Undo of such an older line marks that row undone; the database lists it in public.undoable_makings.
  undo: ['making'],
  log: 'verbose',
  target: (input: Change & { shown: boolean; others?: readonly Change['entry'][]; visitId?: string | null }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  wrote: (input) => townListRow(input),
  run: async (db, _user, input) => {
    const made = input.shown ? await madeKeyOf(db, input) : ok(null);
    if (!made.ok) return made;
    return writeTown(db, input, { shown: input.shown }, made.value, input.shown ? (input.visitId ?? null) : null);
  },
});

/** Open / Closed on a place in town (ST3): the GM's. */
export const openTownPlace = defineCommand({
  name: 'town.openPlace',
  describe: townPlaceSentence('open'),
  log: 'verbose',
  target: (input: Change & { open: boolean }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  wrote: (input) => townListRow(input),
  run: (db, _user, input) => writeTown(db, input, { open: input.open }),
});

export const TOWN_PLACE_COMMANDS = [showTownPlace, openTownPlace] as const;

/**
 * The places of a pack its shops name (a shop's `locationId`; 07 §6, sh-1): the GM's list stores such a place in town
 * with kind `'shop'` (piece F), the kind Ask for… reads (piece C). Null if it couldn't be read.
 */
export async function loadShopPlaces(db: Db, packId: string): Promise<Set<string> | null> {
  const rows = rowsOf(await readEntries(db, { packIds: [packId], kinds: ['shop'], fields: ['locationId'], hidden: true }));
  if (!rows) return null;
  return new Set(rows.flatMap((row) => {
    const at = row.data.locationId;
    return typeof at === 'string' && at.trim() ? [at.trim()] : [];
  }));
}

/**
 * The GM's view of where each group is between expeditions: the groups' current places in the newest expedition
 * (ended or not). Empty when there's none; null if it couldn't be loaded.
 */
export async function loadLastPlaces(db: Db, campaignId: string): Promise<Map<number, GroupPlace> | null> {
  const newest = await db.from('expeditions').select('id').eq('campaign_id', campaignId).eq('undone', false).order('created_at', { ascending: false }).limit(1);
  if (newest.error) return null;
  const id = newest.data?.[0]?.id;
  return id ? loadGroupPlaces(db, campaignId, String(id)) : new Map();
}

/**
 * A player's view of a town (public.scene_town): the place's name and the places in town shown to their group. A
 * place in town from a pack (`place:<entry id>`) carries its map number (tsn-1, tsn-6), named by `townPlaceName`; null
 * for a setting's shop or lodging, a place with no `key` and a place made by hand.
 */
export interface SceneTown {
  group: number;
  name: string;
  places: { key: string; name: string; kind: string; open: boolean; mapNumber?: string | null }[];
}

/** For each of the reader's groups at a settlement place with something shown; null if it couldn't be loaded. */
export async function loadSceneTowns(db: Db, campaignId: string, asPlayer?: string): Promise<Map<number, SceneTown> | null> {
  const { data, error } = await db.rpc('scene_town', readsAs(campaignId, asPlayer));
  if (error) return null;
  return readSceneTowns(data ?? []);
}

/** The rows of public.scene_town (its own read, or the part of the players' Scene read, perf P2), by group. Pure. */
export function readSceneTowns(rows: readonly Record<string, unknown>[]): Map<number, SceneTown> {
  const out = new Map<number, SceneTown>();
  for (const row of rows) {
    const group = Number(row.group_number);
    const town = out.get(group) ?? { group, name: String(row.place_name ?? ''), places: [] };
    town.places.push({ key: String(row.entry_key), name: String(row.name ?? ''), kind: String(row.kind ?? ''), open: row.open !== false, mapNumber: row.map_number ? String(row.map_number) : null });
    out.set(group, town);
  }
  return out;
}
