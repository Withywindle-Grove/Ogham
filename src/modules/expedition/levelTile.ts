// What a place page's map reads of the dungeon level its place is on (#2044; sfm-2, sfm-3 and reading 5): the pack's own
// picture of the level for the GM's tile, and whether the players may be shown the place's own map by its eye. The
// database holds the same rule for the eye (private.labelled_map_stays_gm). Pure; the read is placeMap.ts's.
import { samePath } from '../library/packBundle.ts';
import type { PackMap } from '../library/packMaps.ts';
import { levelOf } from './levelFile.ts';
import { levelSources, readLevelPicture, type LevelSource } from './levelPictures.ts';
import { idNow } from './packWays.ts';

/** The level's own picture, for the GM: its place in the pack, and where the picture is. */
export interface LevelTile {
  entryId: string;
  name: string;
  source: LevelSource;
  alt: string;
}

/** A place entry of the pack, with its hidden part. */
export interface PlaceRow {
  packEntryId: string;
  name: string;
  data: Record<string, unknown>;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const words = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** The pack's maps that are some level's picture for the GM, by id or by the same file: never the players'. */
function labelledMaps(rows: readonly PlaceRow[], maps: readonly PackMap[]): Set<string> {
  const ids = new Set(rows.flatMap(({ data }) => (isObject(data.vtt) && isObject(data.vtt.gmPicture) ? [words(data.vtt.gmPicture.image)] : [])).filter(Boolean));
  const files = new Set(maps.filter((map) => ids.has(map.id)).map((map) => samePath(map.file)));
  return new Set([...ids, ...maps.filter((map) => files.has(samePath(map.file))).map((map) => map.id)]);
}

/**
 * For a place of the pack. `own`: the map its page shows without this, and the entry that map belongs to (`from`), with
 * the pack's map it is (none: one the GM added); null: no map. `tile`: the level's own picture, unless the page shows the
 * map of a place inside the level. `gmOnly`: the eye may not show `own` to the players.
 */
export function levelTile(packId: string, entryId: string, rows: readonly PlaceRow[], maps: readonly PackMap[], own: { kept: boolean; from: string; map: PackMap | null } | null): { tile: LevelTile | null; gmOnly: boolean } {
  const now = idNow(rows);
  const byId = new Map(rows.map((row) => [row.packEntryId, { id: row.packEntryId, parentId: now(row.data.parentId), vtt: isObject(row.data.vtt), row }]));
  // Every id here is the one of today (`idNow`), so a renamed place is found.
  const level = byId.get(levelOf(now(entryId) ?? '', byId) ?? '')?.row;
  const barred = !!own?.map && labelledMaps(rows, maps).has(own.map.id);
  if (!level) return { tile: null, gmOnly: barred };
  const { vtt } = level.data;
  const { gm } = levelSources(packId, vtt, own !== null);
  const inside = own !== null && now(own.from) !== level.packEntryId && levelOf(now(own.from) ?? '', byId) === level.packEntryId;
  const image = isObject(vtt) ? [vtt.gmPicture, vtt.playersPicture].map(readLevelPicture).find((picture) => picture && gm.from === 'pack' && gm.path.endsWith(`/${picture.image}`))?.image : undefined;
  const alt = maps.find((map) => map.id === image)?.alt || `${level.name}, the map`;
  return {
    tile: gm.from === 'pack' && !inside ? { entryId: level.packEntryId, name: level.name, source: gm, alt } : null,
    // A map that the pack doesn't name for the place is the level's map file's, or an old copy of a labelled one.
    gmOnly: barred || (!!own?.kept && !own.map && levelSources(packId, vtt, true).players.from !== 'kept'),
  };
}
