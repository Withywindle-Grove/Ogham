// What a place page's map reads of the dungeon level its place is on (#2044; sfm-2, sfm-3 and reading 5): the pack's own
// picture of the level for the GM's tile, and whether the players may be shown the place's own map by its eye. The
// database holds the same rule for the eye (private.labelled_map_stays_gm). Pure; the read is placeMap.ts's.
import { samePath } from '../library/packBundle.ts';
import { packPicturePath } from '../../core/files.ts';
import type { MapPin, PackMap } from '../library/packMaps.ts';
import { levelOf } from './levelFile.ts';
import { levelSources, readLevelPicture, type LevelSource } from './levelPictures.ts';
import { idNow } from './packWays.ts';

/** The level's own picture, for the GM: its place in the pack, and where the picture is. */
export interface LevelTile {
  entryId: string;
  name: string;
  source: LevelSource;
  alt: string;
  /** Where the numbers stand on that picture (#2389); absent with none. */
  pins?: readonly MapPin[];
}

/** A place entry of the pack, with its hidden part. */
export interface PlaceRow {
  packEntryId: string;
  name: string;
  data: Record<string, unknown>;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const words = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** The map a place shows without its level's picture: the entry it belongs to, and the pack's map it is (none: one the GM
 *  added). */
export interface OwnMap {
  from: string;
  map: PackMap | null;
}

/** The pack's maps that are some level's picture for the GM, by id or by the same file: never the players'. */
function labelledMaps(rows: readonly PlaceRow[], maps: readonly PackMap[]): Set<string> {
  const ids = new Set(rows.flatMap(({ data }) => (isObject(data.vtt) && isObject(data.vtt.gmPicture) ? [words(data.vtt.gmPicture.image)] : [])).filter(Boolean));
  const files = new Set(maps.filter((map) => ids.has(map.id)).map((map) => samePath(map.file)));
  return new Set([...ids, ...maps.filter((map) => files.has(samePath(map.file))).map((map) => map.id)]);
}

/**
 * For a place of the pack. `own`: the map its page shows without this, and the entry that map belongs to (`from`), with
 * the pack's map it is (none: one the GM added); null: no map. `holders`: the places of the pack that the campaign's copy
 * is tied to, each with its own map in the same way; the page's place may show another place's copy. `copyOf`: the pack's
 * map that the copy keeps as its own (none: a level's map file, or a copy older than that). `tile`: the level's own
 * picture, unless the page shows the map of a place inside the level. `gmOnly`: the eye may not show the copy to the
 * players.
 */
export function levelTile(packId: string, entryId: string, rows: readonly PlaceRow[], maps: readonly PackMap[], own: OwnMap | null, holders: readonly (OwnMap & { entryId: string })[], copyOf: string | null): { tile: LevelTile | null; gmOnly: boolean } {
  const now = idNow(rows);
  const byId = new Map(rows.map((row) => [row.packEntryId, { id: row.packEntryId, parentId: now(row.data.parentId), vtt: isObject(row.data.vtt), row }]));
  // Every id here is the one of today (`idNow`), so a renamed place is found.
  const level = byId.get(levelOf(now(entryId) ?? '', byId) ?? '')?.row;
  const labelled = labelledMaps(rows, maps);
  /** Whether a place's copy may be a picture of its level that isn't the players': the level decides, whatever map the pack
   *  names, unless the copy keeps that it is that map. */
  const kept = ({ entryId: at, from, map }: OwnMap & { entryId: string }): boolean => {
    if ((map && labelled.has(map.id)) || (copyOf && labelled.has(copyOf))) return true;
    const isIt = !!map && copyOf === map.id;
    const on = byId.get(levelOf(now(at) ?? '', byId) ?? '')?.row;
    // The map of a room on the level is the room's own.
    if (!on || (isIt && now(from) !== on.packEntryId && levelOf(now(from) ?? '', byId) === on.packEntryId)) return false;
    const { players } = levelSources(packId, on.data.vtt, true);
    const blank = isIt && players.from === 'pack' && players.path === packPicturePath(packId, map.id);
    return players.from !== 'kept' && !blank;
  };
  const gmOnly = (!!own?.map && labelled.has(own.map.id)) || holders.some(kept);
  if (!level) return { tile: null, gmOnly };
  const { vtt } = level.data;
  const { gm } = levelSources(packId, vtt, own !== null);
  const inside = own !== null && now(own.from) !== level.packEntryId && levelOf(now(own.from) ?? '', byId) === level.packEntryId;
  const image = isObject(vtt) ? [vtt.gmPicture, vtt.playersPicture].map(readLevelPicture).find((picture) => picture && gm.from === 'pack' && gm.path.endsWith(`/${picture.image}`))?.image : undefined;
  const pictured = maps.find((map) => map.id === image);
  const alt = pictured?.alt || `${level.name}, the map`;
  return {
    tile: gm.from === 'pack' && !inside ? { entryId: level.packEntryId, name: level.name, source: gm, alt, ...(pictured?.pins ? { pins: pictured.pins } : {}) } : null,
    gmOnly,
  };
}
