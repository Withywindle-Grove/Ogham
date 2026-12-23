// A place's map (December dec-7 piece 5m-2; docs/plans/dec-7-5-place-page-and-map.md; 07 Adventure packs §9; mc-32;
// mockup december/11, frames 2c and 4d, approved 2026-11-13, pg-1; supabase/migrations/…_dec_7_5m_2_place_map.sql).
// The pack names a map for a place (a library entry of kind `map`, 5m-1) and the file it is; the picture never comes
// with the pack. The GM picks the file once from their device: the app stores a smaller copy as the campaign's own map
// asset (kind 'map', visibility 'gm': the GM's alone until shared, 5m-3) and ties it to the place
// (places.map_asset_id). A place the GM made by hand may take a map the same way. Two commands, as a place's picture:
//   place.addMap uploads the copy: the asset row and its file. Making a file isn't undone; nothing is deleted once in.
//   place.setMap ties it to the place (null: takes it off), a logged change of the place: Undo puts the one before back.
//
// One copy per campaign (⚑ 1 of the plan, settled by frame 2c): a map that belongs to several of the pack's places is
// asked for once. The place it was added at holds the tie; every other place whose map it is finds it there.
import { defineCommand, failed, fromWrite, isGm, notAllowed, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import { assetPath, FILES_BUCKET, forgetFileLinks, PACK_FILES_BUCKET, packPicturePath, splitPackPicturePath } from '../../core/files.ts';
import type { Db } from '../../core/supabase.ts';
import { allRows } from '../library/allRows.ts';
import { readEntries, rowsOf } from '../library/entryRead.ts';
import { plainLinks } from '../library/linkMarks.ts';
import { mapsForPlace, readStoredMap, type PackMap } from '../library/packMaps.ts';
import { entryByRef } from '../library/stack.ts';
import type { Place } from './placePlay.ts';
import { setMapSentence, shareMapSentence } from './placeLog.ts';

const gmOnly = (user: CurrentUser, target: { campaignId: string }) => isGm(user, target.campaignId);

type PlaceNames = { name: string; playersName?: string };

const MAP_NOT_SAVED_WORDS = "Couldn't save the map. Try again.";

/** A link's words, never its code (rp-11); what is left of a mark that isn't whole goes too, as private.plain_link_text drops it. */
const plainWords = (value: string): string => plainLinks(value).replace(/\[\[[A-Za-z]+:[^\][\s]*(\]\])?/g, '').trim();

/**
 * A place's name as players read it: its players' name, else its own (pn-1), as plain words. '' with no name. For what
 * a player may come to read under a name taken from the place.
 */
export const nameForPlayers = (place: PlaceNames): string => plainWords(place.playersName ?? '') || plainWords(place.name);

/** The name of a copy whose map has no words of its own that players may read. */
export const PLAIN_MAP_NAME = 'A map';

/** A run of letters and digits with its accents, or "&". What draws nothing (a soft hyphen, an emoji's variant mark) doesn't start or end one. */
const WORD = /(?!\p{DI})[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N}\p{DI}]*|&/gu;
/** A word whatever its case and accents, and however they are written: upper case first, so "ß" and "SS" are one, and "İ" and "i". */
const foldWord = (word: string) => (word === '&' ? 'and' : word).normalize('NFKD').replace(/[\u0300-\u036f\p{DI}]/gu, '').toUpperCase().toLowerCase();
const wordsOf = (text: string): string[] => (text.match(WORD) ?? []).map(foldWord);
const ARTICLES = new Set(['the', 'a', 'an']);

/**
 * The title with each of these places' own names in it given way to the players' name, where the two differ: whatever
 * its case, its accents and the marks between its words, and with or without its leading article. In one pass, the
 * longest name first ("Mill" in "Mill cellar" is that place's name only where "Mill cellar" isn't one); a name put in is
 * not read again. Of two places with one name the first given counts.
 */
function withPlayersNames(title: string, places: readonly PlaceNames[]): string {
  const named = places.map((place) => ({ own: plainWords(place.name), theirs: nameForPlayers(place) }));
  const exact = new Set(named.map(({ own }) => wordsOf(own).join(' ')));
  const theirs = new Map<string, string>();
  const add = (words: string[], name: string) => void (words.length > 0 && !theirs.has(words.join(' ')) && theirs.set(words.join(' '), name));
  for (const place of named) {
    if (place.theirs === place.own) continue;
    const words = wordsOf(place.own);
    // A name of marks alone has no words to look for: only a title that is that name gives way.
    if (words.length === 0 && title === place.own) return place.theirs;
    add(words, place.theirs);
    if (ARTICLES.has(words[0] ?? '') && !exact.has(words.slice(1).join(' '))) add(words.slice(1), place.theirs);
  }
  const names = [...theirs].map(([words, name]) => ({ words: words.split(' '), name })).sort((x, y) => y.words.length - x.words.length);
  const found = [...title.matchAll(WORD)].map((m) => ({ word: foldWord(m[0]), start: m.index, end: m.index + m[0].length }));
  let given = '';
  let from = 0;
  for (let at = 0; at < found.length; ) {
    const name = names.find(({ words }) => words.every((word, i) => found[at + i]?.word === word));
    if (name) given += title.slice(from, found[at]!.start) + name.name;
    at += name ? name.words.length : 1;
    if (name) from = found[at - 1]!.end;
  }
  return given + title.slice(from);
}

/**
 * The name the campaign's copy of a map is given: the pack map's title, else the place's name as players read it. The
 * own name of the place, or of one of the `others`, is never in it where players have another name for that place.
 */
export function mapCopyName(title: string, place: PlaceNames, others: readonly PlaceNames[] = []): string {
  return (withPlayersNames(plainWords(title), [place, ...others]) || nameForPlayers(place) || PLAIN_MAP_NAME).slice(0, 200);
}

/** What a map copy's name is made from. Read without the hidden part: a players' name kept there is not one they know. */
const NAME_FIELDS = ['title', 'file', 'alt', 'locationIds', 'source', 'playerView'] as const;

/**
 * The name for a copy of this map made at this place now, from the campaign's places of the same pack as they stand and
 * the pack's own places: one the campaign has no row for yet has its name for players in the pack (`playerView.name`).
 * A map its pack gives no title comes with its id for one (packMaps.ts): no words. It is then called after the one
 * place it is the map of, or, being the map of several, plainly: one group must not read the name of another's place.
 */
export async function loadMapCopyName(db: Db, campaignId: string, placeId: string, title: string): Promise<CommandResult<string>> {
  const rows = await allRows((from, to) => db.from('places').select('id, name, players_name, pack_id, pack_entry_id, undone').eq('campaign_id', campaignId).order('id').range(from, to));
  if (!rows) return failed(MAP_NOT_SAVED_WORDS);
  const at = rows.find((p) => p.id === placeId);
  if (!at) return notAllowed(); // Only the GM reads places.
  const namesOf = (p: (typeof rows)[number]): PlaceNames => ({ name: String(p.name ?? ''), playersName: String(p.players_name ?? '') });
  const packId = at.pack_id ? String(at.pack_id) : null;
  const inPack = packId ? rows.filter((p) => p.pack_id === packId).sort((x, y) => Number(x.undone === true) - Number(y.undone === true)) : [];
  // A place taken back and made again has two rows: the one in use counts.
  const rowOf = new Map([...inPack].reverse().map((p) => [p.pack_entry_id, p]));
  const entries = packId && title ? rowsOf(await readEntries(db, { packIds: [packId], kinds: ['map', 'location'], fields: NAME_FIELDS })) : [];
  if (!entries) return failed(MAP_NOT_SAVED_WORDS);
  const named = entryByRef(entries, 'map', title);
  const untitled = named && readStoredMap({ packEntryId: named.packEntryId, name: named.name, data: named.data });
  if (untitled) {
    const only = untitled.locationIds.length === 1 ? rowOf.get(untitled.locationIds[0]!) : undefined;
    return ok(only ? mapCopyName('', namesOf(only)) : PLAIN_MAP_NAME);
  }
  // The pack's title may hold the pack's name of a place the GM has renamed since: it gives way to the name as it is now.
  const ofPack = entries.filter((e) => e.kind === 'location').map((e): PlaceNames => {
    const row = rowOf.get(e.packEntryId);
    const view = (e.data.playerView ?? {}) as { name?: unknown };
    return { name: e.name, playersName: row ? nameForPlayers(namesOf(row)) : typeof view.name === 'string' ? view.name : '' };
  });
  return ok(mapCopyName(title, namesOf(at), [...inPack.map(namesOf), ...ofPack]));
}

/** The place's names as they stand now, for a name players may read. No row to read is a refusal: only the GM reads places. */
export async function loadPlaceNames(db: Db, placeId: string): Promise<CommandResult<PlaceNames>> {
  const { data, error } = await db.from('places').select('name, players_name').eq('id', placeId).maybeSingle();
  if (error) return failed(error.message);
  return data ? ok({ name: String(data.name ?? ''), playersName: String(data.players_name ?? '') }) : notAllowed();
}

/** The map's copy: uploaded as the campaign's map asset, the GM's alone. Gives back the asset's id. */
export const addPlaceMap = defineCommand({
  name: 'place.addMap',
  log: 'verbose',
  target: (input: { campaignId: string; place: Pick<Place, 'id'>; title: string; image: Blob }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  run: async (db, _user, input): Promise<CommandResult<string>> => {
    // The names are read here, not taken from the caller's copy: a players' name given since would be missed.
    const named = await loadMapCopyName(db, input.campaignId, input.place.id, input.title);
    if (!named.ok) return named;
    // A refusal (not the GM) says so; anything else is a plain "try again".
    const made = fromWrite(await db.from('assets').insert({ campaign_id: input.campaignId, kind: 'map', name: named.value, visibility: 'gm' }).select('id'));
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
 * is read by every member of the campaign, row and file); a logged change of the asset, so Undo puts the one before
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
export async function loadPlaceMap(db: Db, campaignId: string, place: Pick<Place, 'id' | 'pack'>, upTrail: UpTrail = ownOnly): Promise<PlaceMapState | null> {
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
  if (self.packId) {
    // In the database's order of the entries' ids, as before the shared read (it decides which map comes first for a place with several).
    const entries = rowsOf(await readEntries(db, { packIds: [self.packId], kinds: ['map'], order: 'packEntryId', hidden: true }));
    if (!entries) return null;
    maps = entries.map((e) => readStoredMap({ packEntryId: e.packEntryId, name: e.name, data: e.data }));
  }
  const state = resolvePlaceMap(self, maps, places, new Map(), upTrail);
  // The pack's picture is offered only for a place that is a row of the campaign (the tie is written on that row).
  if (state.kind === 'wanted' && self.packId && places.some((p) => p.id === place.id)) {
    const kept = await db.storage.from(PACK_FILES_BUCKET).list(self.packId, { search: state.map.id });
    if (!kept.data?.some((file) => file.name === state.map.id)) return state;
    const packed = { ...state, packed: packPicturePath(self.packId, state.map.id) };
    return (await tieUndone(db, campaignId, self.packId, state.map.id, maps, places, upTrail)) ? { ...packed, undone: true } : packed;
  }
  if (state.kind !== 'added' || ownMap(maps, self, upTrail)) return state;
  // A hand-made place's map (or one whose pack entry is gone): its title is the copy's own name.
  const asset = await db.from('assets').select('name').eq('id', state.assetId).maybeSingle();
  const name = asset.data?.name ? String(asset.data.name) : '';
  return name ? resolvePlaceMap(self, maps, places, new Map([[state.assetId, name]]), upTrail) : state;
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
 * log) under the map's name, and named by no place.setMap and no place's tie. The oldest first, so two devices finishing
 * the same part-way tie pick the same one. Null when there is none, or the log can't be read (a new copy is made then).
 */
export async function untiedMapCopy(db: Db, campaignId: string, name: string): Promise<string | null> {
  const made = await db.from('events').select('target_id, seq').eq('campaign_id', campaignId).eq('type', addPlaceMap.name).eq('target_table', 'assets').order('seq');
  if (made.error || !made.data?.length) return null;
  const ids = [...new Set(made.data.map((e) => String(e.target_id)))];
  const [assets, places, sets] = await Promise.all([
    db.from('assets').select('id, name').eq('campaign_id', campaignId).eq('kind', 'map').in('id', ids),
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
  const savedAt = listed.data?.find((file) => file.name === name)?.updated_at;
  const { data, error } = await db.storage.from(PACK_FILES_BUCKET).download(path, { cacheNonce: savedAt ?? String(Date.now()) });
  return error ? null : data;
}

/** The map a group's players see (P5): the campaign's copy, shown to them, of the last place shown to the group. */
export interface PlayersMap {
  assetId: string;
  title: string;
}

/**
 * The maps a player reads, by group (public.map_for_players; plan dec-9-the-players-scene P5, Francis's yes "1a",
 * 2026-11-22): only a copy whose eye is open, of the last place shown to one of their groups; null when it can't be read.
 */
export async function loadPlayersMaps(db: Db, campaignId: string): Promise<Map<number, PlayersMap> | null> {
  const { data, error } = await db.rpc('map_for_players', { campaign: campaignId });
  if (error) return null;
  return readPlayersMaps(data ?? []);
}

/** The rows of public.map_for_players (its own read, or the part of the players' Scene read, perf P2), by group. Pure. */
export function readPlayersMaps(rows: readonly { group_number: unknown; asset_id: unknown; title?: unknown }[]): Map<number, PlayersMap> {
  return new Map(rows.map((r) => [Number(r.group_number), { assetId: String(r.asset_id), title: String(r.title ?? '') }]));
}
