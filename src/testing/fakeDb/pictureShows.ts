// The stand-in's copy of a creature's or a person's picture shown to a group, and put away by a player (M3 of the Scene
// build, #1664; …_m3_1664_shown_picture.sql), and of a picture in a place's text (#2043). Held to the database by
// pictureShows.scenario.ts and placePictures.scenario.ts (src/testing/scenarios). The copies, checked by the
// function-lineage check:
// mirrors: private.entry_picture from 20261226021626_scene_2082_new_pictures_only.sql
// mirrors: private.keep_pack_gm_images from 20261226021626_scene_2082_new_pictures_only.sql
// mirrors: private.put_picture_shows_aside from 20261226021551_m3_1664_shown_picture.sql
// mirrors: private.carry_picture_shows from 20261226021551_m3_1664_shown_picture.sql
// mirrors: private.can_read_shown_picture from 20261226021551_m3_1664_shown_picture.sql
// mirrors: public.show_picture from 20261226021551_m3_1664_shown_picture.sql
// mirrors: public.shown_pictures from 20261226021551_m3_1664_shown_picture.sql
// mirrors: public.put_picture_away from 20270102000900_db_2487_repeated_request_check.sql
import { rowMoment } from './bookRowShows.ts';

type Row = Record<string, unknown>;

export interface PictureTables {
  assets: Row[];
  campaign_packs: Row[];
  library_entries: Row[];
  picture_shows: Row[];
  picture_put_aways: Row[];
}

/** The tables only the database's own functions write. */
export const PICTURE_TABLES: readonly string[] = ['picture_shows', 'picture_put_aways'];

const words = (value: unknown, plain: (text: string) => string): string => (typeof value === 'string' ? plain(value).trim() : '');
const live = (s: Row) => !s.undone && !s.replaced;

/** Which entry, for which group, as the app's commands name it. */
export interface PictureAsked {
  campaign: unknown;
  party_group: unknown;
  pack: unknown;
  the_kind: unknown;
  the_entry: unknown;
}

/** The pictures of a place's text, as its entry stores them (`bookPictures`). */
const bookPicturesOf = (place: Row): Row[] => {
  const stored = ((place.data ?? {}) as Row).bookPictures;
  return Array.isArray(stored) ? stored.filter((p): p is Row => typeof p === 'object' && p !== null) : [];
};

/** The picture asked for, not checked yet: a stat block's or a person's own, or one of a place's text by its id. */
function namedPicture(entries: readonly Row[], asked: PictureAsked, plain: (text: string) => string): { id: string; alt: string; name: string } | null {
  if (asked.the_kind === 'image') {
    const places = entries.filter((e) => e.kind === 'location').sort((a, b) => (String(a.pack_entry_id) < String(b.pack_entry_id) ? -1 : 1));
    const found = places.flatMap((place) => bookPicturesOf(place).map((picture) => ({ place, picture }))).find(({ picture }) => picture.id === asked.the_entry && picture.type === 'art' && words(picture.alt, plain));
    return found ? { id: String(asked.the_entry), alt: words(found.picture.alt, plain), name: words(found.picture.title, plain) || String(found.place.name) } : null;
  }
  const entry = entries.find((e) => e.kind === asked.the_kind && e.pack_entry_id === asked.the_entry);
  if (!entry || !['statBlock', 'npc'].includes(String(asked.the_kind))) return null;
  const data = (entry.data ?? {}) as Row;
  return { id: typeof data.imageId === 'string' ? data.imageId.trim() : '', alt: words(data.imageAlt, plain), name: String(entry.name) };
}

/** private.entry_picture: the picture kept as art, from the entry as stored, never a map or a crop; `kept`: a file of pack-files that is a picture for players. */
export function entryPicture(tables: PictureTables, asked: PictureAsked, kept: (path: string) => boolean, plain: (text: string) => string): { path: string; alt: string; name: string } | null {
  const entries = tables.library_entries.filter((e) => e.pack_id === asked.pack);
  const named = namedPicture(entries, asked, plain);
  if (!named?.alt || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(named.id)) return null;
  if (!tables.campaign_packs.some((cp) => cp.campaign_id === asked.campaign && cp.pack_id === asked.pack)) return null;
  const path = `${String(asked.pack)}/${named.id}`;
  const isMap = entries.some((m) => m.kind === 'map' && !m.removed && String(m.pack_entry_id).trim() === named.id);
  const isCrop = entries.some((e) => e.kind === 'location' && !e.removed && bookPicturesOf(e).some((p) => p.id === named.id && p.type === 'crop'));
  return !isMap && !isCrop && kept(path) ? { path, alt: named.alt, name: named.name } : null;
}

/**
 * private.gm_images_of: the images of these entries that are the GM's, by id: each map, and each crop of a place's text.
 * The stand-in keeps them at a pack's save alone: no part of the app changes or deletes such an entry another way.
 */
export const gmImagesOf = (entries: readonly Row[]): string[] =>
  entries.flatMap((e) => {
    if (e.kind === 'map') return [String(e.pack_entry_id).trim()];
    return e.kind === 'location' ? bookPicturesOf(e).flatMap((p) => (p.type === 'crop' && typeof p.id === 'string' ? [p.id.trim()] : [])) : [];
  });

/** The one live record of an entry's picture for a group. */
export const livePicture = (tables: PictureTables, asked: PictureAsked): Row | undefined =>
  tables.picture_shows.find(
    (s) => s.campaign_id === asked.campaign && Number(s.group_number) === Number(asked.party_group) && s.pack_id === asked.pack && s.entry_kind === asked.the_kind && s.entry_id === asked.the_entry && live(s),
  );

/** Whether a copy may be shown: made for it (public.show_picture's check), its file there (`kept`), and shown by nothing yet. */
export const copyReady = (tables: PictureTables, campaign: unknown, copy: unknown, kept: (path: string) => boolean): boolean =>
  tables.assets.some((a) => a.id === copy && a.campaign_id === campaign && a.kind === 'mapView' && a.visibility === 'gm' && (a.name ?? '') === '' && kept(`${String(a.campaign_id)}/${String(a.id)}`)) &&
  !tables.picture_shows.some((s) => s.asset_id === copy);

/** Whether a copy is shown now to a group the reader is in (private.can_read_shown_picture's rule; put_picture_away's too). */
export const pictureShownIn = (tables: PictureTables, copy: unknown, inMyGroup: (campaign: unknown, group: number) => boolean): boolean =>
  tables.picture_shows.some((s) => s.asset_id === copy && s.shown === true && live(s) && inMyGroup(s.campaign_id, Number(s.group_number)));

/** A player's live mark on a copy. */
export const livePutAway = (tables: PictureTables, copy: unknown, player: unknown): Row | undefined => tables.picture_put_aways.find((p) => p.asset_id === copy && p.player_user_id === player && !p.undone);

/** public.shown_pictures, for the groups the reader is in, without what that player put away. */
export const shownPictures = (tables: PictureTables, campaign: unknown, groups: readonly number[], player: unknown): Row[] =>
  tables.picture_shows
    .filter((s) => s.campaign_id === campaign && groups.includes(Number(s.group_number)) && s.shown === true && live(s) && !livePutAway(tables, s.asset_id, player))
    .sort((a, b) => Number(a.group_number) - Number(b.group_number) || String(a.shown_at).localeCompare(String(b.shown_at)))
    .map((s) => ({ group_number: Number(s.group_number), asset_id: s.asset_id, alt: s.alt }));

/** private.put_picture_shows_aside: whoever has the group number next may be others. */
export function putPicturesAside(tables: PictureTables, campaign: unknown, group: number, now: number): void {
  for (const s of tables.picture_shows) if (s.campaign_id === campaign && Number(s.group_number) === group && live(s)) Object.assign(s, { replaced: true, replaced_at: rowMoment(now) });
}

/** private.carry_picture_shows: as carryBookRows (bookRowShows.ts), on the same copies. */
export function carryPictures(tables: PictureTables, campaign: unknown, from: number, to: number, now: number, backTo: number | null, newId: () => string): void {
  putPicturesAside(tables, campaign, to, now);
  const start = tables.picture_shows.filter((s) => {
    if (s.campaign_id !== campaign || s.undone) return false;
    if (backTo === null) return Number(s.group_number) === from && live(s);
    return Number(s.group_number) === to && String(s.created_at) < rowMoment(backTo) && s.replaced === true && String(s.replaced_at) >= rowMoment(backTo);
  });
  tables.picture_shows.push(...start.map((s) => ({ ...structuredClone(s), id: newId(), group_number: to, carried: true, created_at: rowMoment(now), replaced: false, replaced_at: null })));
}
