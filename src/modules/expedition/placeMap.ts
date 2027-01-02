// A place's map (December dec-7 piece 5m-2; docs/plans/dec-7-5-place-page-and-map.md; 07 Adventure packs §9; mc-32;
// mockup december/11, frames 2c and 4d, approved 2026-11-13, pg-1; supabase/migrations/…_dec_7_5m_2_place_map.sql).
// The pack names a map for a place (a library entry of kind `map`, 5m-1) and the file it is; the picture never comes
// with the pack. The GM picks the file once from their device: the app stores a smaller copy as the campaign's own map
// asset (kind 'map', visibility 'gm': the GM's alone until shared, 5m-3) and ties it to the place
// (places.map_asset_id). A place the GM made by hand may take a map the same way. Two commands, as a place's picture:
//   place.addMap uploads the copy: the asset row and its file. Making a file isn't undone; nothing is deleted once in.
//     The copy of a map that the pack names keeps which one it is (`assets.map_entry_id`): the eye of a dungeon level's
//     map goes by it (private.labelled_map_stays_gm). A level's map file, or a map with no pack, leaves it empty.
//   place.setMap ties it to the place (null: takes it off), a logged change of the place: Undo puts the one before back.
//
// One copy per campaign (⚑ 1 of the plan, settled by frame 2c): a map that belongs to several of the pack's places is
// asked for once. The place it was added at holds the tie; every other place whose map it is finds it there.
import { defineCommand, failed, fromWrite, isGm, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import { assetPath, FILES_BUCKET, forgetFileLinks, PACK_FILES_BUCKET, packPicturePath, splitPackPicturePath } from '../../core/files.ts';
import type { Db } from '../../core/supabase.ts';
import { readEntries, rowsOf } from '../library/entryRead.ts';
import { mapsForPlace, readStoredMap, type MapPin, type PackMap } from '../library/packMaps.ts';
import { loadMapCopyName, MAP_NOT_SAVED_WORDS } from './placeMapName.ts';
import { levelTile, type LevelTile } from './levelTile.ts';
import { readsAs, type Place } from './placePlay.ts';
import { setMapSentence, shareMapSentence } from './placeLog.ts';

const gmOnly = (user: CurrentUser, target: { campaignId: string }) => isGm(user, target.campaignId);

/** A map of a pack: its pack, and its entry's id there. */
export interface PackMapRef {
  packId: string;
  mapId: string;
}

/** What a copy keeps of the pack's map it is: the map's own row, whose id tells players nothing. Null: the pack has no such
 *  map now; 'unread': it couldn't be read. */
export async function mapEntryRow(db: Db, map: PackMapRef): Promise<string | null | 'unread'> {
  const rows = rowsOf(await readEntries(db, { packIds: [map.packId], kinds: ['map'], entryIds: [map.mapId], fields: ['id'] }));
  return rows ? (rows[0]?.id ?? null) : 'unread';
}

/** The map's copy: uploaded as the campaign's map asset, the GM's alone. `packMap`: the pack's map that the picture is; left
 *  out for any other picture (a level's map file). Gives back the asset's id. */
export const addPlaceMap = defineCommand({
  name: 'place.addMap',
  log: 'verbose',
  target: (input: { campaignId: string; place: Pick<Place, 'id'>; title: string; image: Blob; packMap?: PackMapRef }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  run: async (db, _user, input): Promise<CommandResult<string>> => {
    // The names are read here, not taken from the caller's copy: a players' name given since would be missed.
    const named = await loadMapCopyName(db, input.campaignId, input.place.id, input.title);
    if (!named.ok) return named;
    const entry = input.packMap ? await mapEntryRow(db, input.packMap) : null;
    if (entry === 'unread') return failed(MAP_NOT_SAVED_WORDS);
    // A refusal (not the GM) says so; anything else is a plain "try again".
    const made = fromWrite(await db.from('assets').insert({ campaign_id: input.campaignId, kind: 'map', name: named.value, visibility: 'gm', map_entry_id: entry }).select('id'));
    if (!made.ok) return made.reason === 'not-allowed' ? made : failed(MAP_NOT_SAVED_WORDS);
    const assetId = String(made.value.id);
    const upload = await db.storage
      .from(FILES_BUCKET)
      .upload(assetPath(input.campaignId, assetId), input.image, { upsert: true, contentType: input.image.type || 'image/jpeg' });
    if (upload.error) {
      // Nothing uploaded: the empty slot goes (it never held a picture).
      await db.from('assets').delete().eq('id', assetId);
      return failed("Couldn't upload the map. Check your connection and try again.");
    }
    return ok(assetId);
  },
});

/**
 * The place's map becomes this asset (null: the place has none tied). A logged change of the place, written from the
 * caller's copy as place.edit is: a place changed since says so ("That's changed since…"), and a player's write matches
 * no row, so the access rules refuse it. Undo puts the one before back.
 */
export const setPlaceMap = defineCommand({
  name: 'place.setMap',
  describe: setMapSentence,
  log: 'verbose',
  target: (input: { campaignId: string; place: Pick<Place, 'id' | 'version'>; assetId: string | null }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  // The place's row (FX3-15, #938): the tie is a field of it.
  wrote: (input) => ({ table: 'places', id: input.place.id }),
  run: async (db, _user, input): Promise<CommandResult<null>> => {
    const written = fromWrite(await db.from('places').update({ map_asset_id: input.assetId, version: input.place.version }).eq('id', input.place.id).select('id'));
    if (!written.ok) return written;
    if (input.assetId) forgetFileLinks(assetPath(input.campaignId, input.assetId));
    return ok(null);
  },
});

/**
 * The map's eye (5m-3; mc-44a; set 1's frame 3): the GM shares the campaign's copy with the players (`shown`) or takes it
 * back. It sets the copy's own visibility, `all` or `gm`, under the read rules as they stand (an asset shown to `all`
 * is read by every member of the campaign: its file, and its row while its title is one they are told, #2037); a logged change of the asset, so Undo puts the one before
 * back. A player's write matches no row, so the access rules refuse it; so does a map of another campaign than the one
 * named (the GM's check is on the campaign named).
 */
export const shareMap = defineCommand({
  name: 'place.shareMap',
  describe: shareMapSentence,
  log: 'verbose',
  target: (input: { campaignId: string; assetId: string; shown: boolean }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  // The copy's own row (FX3-15, #938): its visibility is a field of it.
  wrote: (input) => ({ table: 'assets', id: input.assetId }),
  run: async (db, _user, input): Promise<CommandResult<null>> => {
    const written = fromWrite(await db.from('assets').update({ visibility: input.shown ? 'all' : 'gm' }).eq('id', input.assetId).eq('campaign_id', input.campaignId).eq('kind', 'map').select('id'));
    return written.ok ? ok(null) : written;
  },
});

/** Whether the campaign's copy of a map is shared with the players (its eye open); null when it can't be read. */
export async function loadMapShown(db: Db, assetId: string): Promise<boolean | null> {
  const { data, error } = await db.from('assets').select('visibility').eq('id', assetId).maybeSingle();
  if (error || !data) return null;
  return data.visibility === 'all';
}

/** The log line one run of the eye wrote, found by that run's own request id (so its Undo takes back that share and
 *  no other); null when there is none. */
export async function shareEventOf(db: Db, campaignId: string, requestId: string): Promise<string | null> {
  const { data, error } = await db.from('events').select('id').eq('campaign_id', campaignId).eq('type', shareMap.name).eq('request_id', requestId).limit(1);
  return error || !data?.[0] ? null : (data[0] as { id: string }).id;
}

/** Registered by the expedition module (index.ts), beside PLACE_COMMANDS. */
export const PLACE_MAP_COMMANDS = [addPlaceMap, setPlaceMap, shareMap] as const;

/** A place's map as the GM's page shows it. */
export type PlaceMapState =
  /** No map: the pack names none for this place (or it's a place made by hand with none tied). Nothing is drawn. */
  | { kind: 'none' }
  /** The pack names a map and this campaign has no copy yet (frame 2c): its title, its file, and "+ Map". */
  | { kind: 'wanted'; map: PackMap; from?: string; packed?: string; undone?: true }
  /** The campaign's copy: its asset, with the title and words for a screen reader. */
  | { kind: 'added'; assetId: string; title: string; alt: string; from?: string };
// `packed` (B14, p2p-27): the picture came with the pack (its path in `pack-files`), so "+ Map" takes it from there with
// no file to pick; absent, the GM picks the file by hand as before (a pack with no pictures, or a missing one).
// `undone` (B14 review, 2026-11-24): the GM undid a tie of this pack map in this campaign (the log holds a place.setMap
// to its copy, undone), so the page doesn't tie it again on its own; "+ Map" offers the pack's picture, one tap.
// `from` (S13, mc-58, frame 1b): the pack entry of the place up the trail whose map this is, when it isn't the place's
// own (a spot no map names shows the map of the place it is in).

/**
 * A place's map as the GM's page reads it, with what its dungeon level adds (#2044): `level`, the pack's own picture of
 * the level, which the tile shows in place of the map; `gmOnly`: the map has labels, or may have, so its eye can't show it.
 * `pins` (#2389): where the numbers stand on the copy's picture, only where the copy keeps which map of the pack it is; a
 * level's map file, a map with no pack and a copy older than that keep none, as their picture may be another.
 */
export type PlaceMapRead = PlaceMapState & { level?: LevelTile; gmOnly?: true; pins?: readonly MapPin[] };

/** A pack place's entry id, then those of the places it is in, nearest first (S13). Alone: the place's own only. */
export type UpTrail = (entryId: string) => readonly string[];
const ownOnly: UpTrail = (entryId) => [entryId];

/** One of the campaign's places as the map's tie reads it. */
export interface PlaceMapRow {
  id: string;
  packId: string | null;
  entryId: string | null;
  mapAssetId: string | null;
}

/**
 * The map that is a pack place's own: the first of its pack's maps that names it, in the order given (the stored
 * entries keep no file order, so the read sorts them by entry id: a place two maps name shows one; accepted, mp-1).
 */
function ownMap(maps: readonly PackMap[], row: Pick<PlaceMapRow, 'entryId'>, upTrail: UpTrail = ownOnly): { map: PackMap; from: string } | null {
  if (!row.entryId) return null;
  for (const id of upTrail(row.entryId)) {
    const map = mapsForPlace(maps, id)[0];
    if (map) return { map, from: id };
  }
  return null;
}

/**
 * A place's map: the one tied to it; else, for a pack's place, the map its pack names for it (ownMap), as the copy another place of the campaign already holds, or wanted. `maps` are the place's pack's maps;
 * `places` the campaign's places (any order; the place itself among them or not); `assetNames` the tied copies' names
 * (a hand-made place's map has no pack entry to take its title from). Pure.
 */
export function resolvePlaceMap(
  place: PlaceMapRow,
  maps: readonly PackMap[],
  places: readonly PlaceMapRow[],
  assetNames: ReadonlyMap<string, string> = new Map(),
  upTrail: UpTrail = ownOnly,
): PlaceMapState {
  const found = place.packId ? ownMap(maps, place, upTrail) : null;
  const map = found?.map ?? null;
  // Whose map it is, when it is a place's up the trail rather than this one's own (S13).
  const from = found && found.from !== place.entryId ? { from: found.from } : {};
  const added = (assetId: string): PlaceMapState => {
    const title = map?.title ?? assetNames.get(assetId) ?? 'The map';
    return { kind: 'added', assetId, title, alt: map?.alt || `${title}, the map`, ...from };
  };
  if (place.mapAssetId) return added(place.mapAssetId);
  if (!map) return { kind: 'none' };
  // The copy another of the pack's places already holds: one whose map (its own, or a place's up its trail) is this one.
  const held = places.find((p) => p.id !== place.id && p.mapAssetId && p.packId === place.packId && ownMap(maps, p, upTrail)?.map.id === map.id);
  return held?.mapAssetId ? added(held.mapAssetId) : { kind: 'wanted', map, ...from };
}

/**
 * The GM's read of a place's map: the campaign's places (their pack link and tie), the place's pack's map entries and
 * the tied copies' names; null when it couldn't be read. The GM's alone (places and map entries are the GM's to read).
 */
export async function loadPlaceMap(db: Db, campaignId: string, place: Pick<Place, 'id' | 'pack'>, upTrail: UpTrail = ownOnly): Promise<PlaceMapRead | null> {
  const rows = await db.from('places').select('id, pack_id, pack_entry_id, map_asset_id').eq('campaign_id', campaignId).eq('undone', false);
  if (rows.error || !rows.data) return null;
  const places: PlaceMapRow[] = rows.data.map((r) => ({
    id: String(r.id),
    packId: r.pack_id ? String(r.pack_id) : null,
    entryId: r.pack_entry_id ? String(r.pack_entry_id) : null,
    mapAssetId: r.map_asset_id ? String(r.map_asset_id) : null,
  }));
  const self = places.find((p) => p.id === place.id) ?? { id: place.id, packId: place.pack?.packId ?? null, entryId: place.pack?.entryId ?? null, mapAssetId: null };
  let maps: PackMap[] = [];
  let onLevel: (state: PlaceMapState, copyOf: string | null) => PlaceMapRead = (state) => state;
  if (self.packId) {
    // In the database's order of the entries' ids, as before the shared read (it decides which map comes first for a place with several).
    const { packId, entryId } = self;
    const [entries, located] = await Promise.all([
      readEntries(db, { packIds: [packId], kinds: ['map'], order: 'packEntryId', hidden: true }).then(rowsOf),
      readEntries(db, { packIds: [packId], kinds: ['location'], fields: ['parentId', 'vtt', 'replaces'], hidden: true }).then(rowsOf),
    ]);
    if (!entries || !located) return null;
    maps = entries.map((e) => readStoredMap({ packEntryId: e.packEntryId, name: e.name, data: e.data }));
    onLevel = (state, copyOf) => {
      if (!entryId) return state;
      const own = state.kind === 'none' ? null : { from: state.from ?? entryId, map: ownMap(maps, self, upTrail)?.map ?? null };
      // Where the copy is tied, which the database judges its eye by (private.labelled_map_stays_gm).
      const holders = places.flatMap((p) => {
        if (state.kind !== 'added' || p.mapAssetId !== state.assetId || p.packId !== packId || !p.entryId) return [];
        const named = ownMap(maps, p, upTrail);
        return [{ entryId: p.entryId, from: named?.from ?? p.entryId, map: named?.map ?? null }];
      });
      const mapOfCopy = entries.find((e) => e.id === copyOf)?.packEntryId ?? null;
      const { tile, gmOnly } = levelTile(packId, entryId, located, maps, own, holders, mapOfCopy);
      const pins = mapOfCopy ? maps.find((map) => map.id === mapOfCopy)?.pins : undefined;
      return { ...state, ...(tile ? { level: tile } : {}), ...(gmOnly ? { gmOnly } : {}), ...(pins ? { pins } : {}) };
    };
  }
  const state = resolvePlaceMap(self, maps, places, new Map(), upTrail);
  // The pack's picture is offered only for a place that is a row of the campaign (the tie is written on that row).
  if (state.kind === 'wanted' && self.packId && places.some((p) => p.id === place.id)) {
    const kept = await db.storage.from(PACK_FILES_BUCKET).list(self.packId, { search: state.map.id });
    if (!kept.data?.some((file) => file.name === state.map.id)) return onLevel(state, null);
    const packed = { ...state, packed: packPicturePath(self.packId, state.map.id) };
    return (await tieUndone(db, campaignId, self.packId, state.map.id, maps, places, upTrail)) ? onLevel({ ...packed, undone: true }, null) : onLevel(packed, null);
  }
  if (state.kind !== 'added') return onLevel(state, null);
  const asset = await db.from('assets').select('name, map_entry_id').eq('id', state.assetId).maybeSingle();
  // The pack's map that the copy is; unread or not kept, the copy counts as the level's map file's.
  const copyOf = asset.data?.map_entry_id ? String(asset.data.map_entry_id) : null;
  if (ownMap(maps, self, upTrail)) return onLevel(state, copyOf);
  // A hand-made place's map (or one whose pack entry is gone): its title is the copy's own name.
  const name = asset.data?.name ? String(asset.data.name) : '';
  return onLevel(name ? resolvePlaceMap(self, maps, places, new Map([[state.assetId, name]]), upTrail) : state, copyOf);
}

/**
 * Whether the GM undid a tie of this pack map in this campaign (B14 review, 2026-11-24: an Undo of the tie holds): a
 * place.setMap that tied a copy to a place whose map (its own, or a place's up its trail) is this one, with a line in
 * the log reverting it. The whole campaign, not the one place: there is one copy a map, so a tie made again at another
 * place the map is for would bring it back here too. A log that can't be read counts as undone: nothing is tied on its
 * own then, and "+ Map" is one tap.
 */
async function tieUndone(db: Db, campaignId: string, packId: string, mapId: string, maps: readonly PackMap[], places: readonly PlaceMapRow[], upTrail: UpTrail): Promise<boolean> {
  const sets = await db.from('events').select('id, target_id, after').eq('campaign_id', campaignId).eq('type', setPlaceMap.name);
  if (sets.error || !sets.data) return true;
  const forMap = new Set(places.filter((p) => p.packId === packId && ownMap(maps, p, upTrail)?.map.id === mapId).map((p) => p.id));
  const ties = sets.data
    .filter((e) => forMap.has(String(e.target_id)) && !!(e.after as { map_asset_id?: unknown } | null)?.map_asset_id)
    .map((e) => String(e.id));
  if (!ties.length) return false;
  const back = await db.from('events').select('id').eq('campaign_id', campaignId).in('reverts_event_id', ties).limit(1);
  return back.error || !back.data ? true : back.data.length > 0;
}

/**
 * A copy of a map the campaign already has (B14 review, 2026-11-24: a tie that stopped part-way is finished with it) and no place has ever been tied to: made by place.addMap (its line in the
 * log) under the map's name, kept as this map of the pack (`entry`, mapEntryRow), and named by no place.setMap and no place's tie. The oldest first, so two devices finishing
 * the same part-way tie pick the same one. Null when there is none, or the log can't be read (a new copy is made then).
 */
export async function untiedMapCopy(db: Db, campaignId: string, name: string, entry: string): Promise<string | null> {
  const made = await db.from('events').select('target_id, seq').eq('campaign_id', campaignId).eq('type', addPlaceMap.name).eq('target_table', 'assets').order('seq');
  if (made.error || !made.data?.length) return null;
  const ids = [...new Set(made.data.map((e) => String(e.target_id)))];
  const [assets, places, sets] = await Promise.all([
    db.from('assets').select('id, name').eq('campaign_id', campaignId).eq('kind', 'map').eq('map_entry_id', entry).in('id', ids),
    db.from('places').select('map_asset_id').eq('campaign_id', campaignId),
    db.from('events').select('after').eq('campaign_id', campaignId).eq('type', setPlaceMap.name),
  ]);
  if (assets.error || places.error || sets.error) return null;
  const named = new Set((assets.data ?? []).filter((a) => String(a.name) === name).map((a) => String(a.id)));
  const tiedOnce = new Set<string>([
    ...(places.data ?? []).map((p) => String(p.map_asset_id ?? '')),
    ...(sets.data ?? []).map((e) => String((e.after as { map_asset_id?: unknown } | null)?.map_asset_id ?? '')),
  ]);
  return ids.find((id) => named.has(id) && !tiedOnce.has(id)) ?? null;
}

/** A place's tie as it stands now: its version and its map's copy; null when it can't be read. */
export async function loadPlaceTie(db: Db, placeId: string): Promise<{ version: number; mapAssetId: string | null } | null> {
  const { data, error } = await db.from('places').select('version, map_asset_id').eq('id', placeId).maybeSingle();
  if (error || !data) return null;
  return { version: Number(data.version), mapAssetId: data.map_asset_id ? String(data.map_asset_id) : null };
}

/**
 * The picture that came with the pack for a wanted map (its `packed` path); null when it can't be fetched. Read past the
 * storage's cache by the picture's last save (#769: the hosted storage served the old file for up to about a minute
 * after a save): an unchanged picture keeps its address, a replaced one gets a new one; with no stamp, a fresh one.
 */
export async function loadPackPicture(db: Db, path: string): Promise<Blob | null> {
  const { folder, name } = splitPackPicturePath(path);
  const listed = await db.storage.from(PACK_FILES_BUCKET).list(folder, { search: name });
  return downloadPackPicture(db, path, listed.data?.find((file) => file.name === name)?.updated_at);
}

async function downloadPackPicture(db: Db, path: string, savedAt: string | null | undefined): Promise<Blob | null> {
  const { data, error } = await db.storage.from(PACK_FILES_BUCKET).download(path, { cacheNonce: savedAt ?? String(Date.now()) });
  return error ? null : data;
}

/** The same, told apart: a picture the pack doesn't hold is `missing`, one that couldn't be read is `failed` (#2043). */
export async function readPackPicture(db: Db, path: string): Promise<Blob | 'missing' | 'failed'> {
  const { folder, name } = splitPackPicturePath(path);
  const listed = await db.storage.from(PACK_FILES_BUCKET).list(folder, { search: name });
  if (listed.error || !listed.data) return 'failed';
  const file = listed.data.find((one) => one.name === name);
  return file ? ((await downloadPackPicture(db, path, file.updated_at)) ?? 'failed') : 'missing';
}

/** The map a group's players see (P5): the campaign's copy, shown to them, of the last place shown to the group. */
export interface PlayersMap {
  assetId: string;
  title: string;
  /** The town where the reader's character stays while the party is away (#2751): this is the town's map. Absent: the group's own. */
  town?: string;
}

/**
 * The maps a player reads, by group (public.map_for_players; plan dec-9-the-players-scene P5, Francis's yes "1a",
 * 2026-11-22): only a copy whose eye is open, of the last place shown to one of their groups; null when it can't be read.
 */
export async function loadPlayersMaps(db: Db, campaignId: string, asPlayer?: string): Promise<Map<number, PlayersMap> | null> {
  const { data, error } = await db.rpc('map_for_players', readsAs(campaignId, asPlayer));
  if (error) return null;
  return readPlayersMaps(data ?? []);
}

type PlayersMapRow = { group_number: unknown; asset_id: unknown; title?: unknown; town?: unknown };
const playersMapOf = (r: PlayersMapRow): PlayersMap => ({ assetId: String(r.asset_id), title: String(r.title ?? ''), ...(typeof r.town === 'string' && { town: r.town }) });

/** The groups' own rows of public.map_for_players (its own read, or the part of the players' Scene read, perf P2), by group. Pure. */
export function readPlayersMaps(rows: readonly PlayersMapRow[]): Map<number, PlayersMap> {
  return new Map(rows.map((r) => [Number(r.group_number), playersMapOf(r)] as const).filter(([, map]) => map.town === undefined));
}

/** The maps of the towns where the reader's characters stay while the party is away (#2751), by the town's id. Pure. */
export function readStayersMaps(rows: readonly PlayersMapRow[]): Map<string, PlayersMap> {
  return new Map(rows.map(playersMapOf).flatMap((map) => (map.town === undefined ? [] : [[map.town, map] as const])));
}

/** A way on whose far place stands on the players' map (#2390): the way's route (null: the place the group is at), and its spot as a percentage of the picture. */
export interface MapWay {
  groupNumber: number;
  routeId: string | null;
  x: number;
  y: number;
}

/**
 * Where a player's ways lead on the map they are shown (public.map_ways_for_players; mbm-6), asked when the map opens.
 * Null when it can't be read. The GM's view of a player has no map, so it never asks as them.
 */
export async function loadMapWays(db: Db, campaignId: string): Promise<MapWay[] | null> {
  const { data, error } = await db.rpc('map_ways_for_players', { campaign: campaignId });
  if (error) return null;
  return (data ?? []).map((r) => ({ groupNumber: Number(r.group_number), routeId: r.route_id === null ? null : String(r.route_id), x: Number(r.x), y: Number(r.y) }));
}
