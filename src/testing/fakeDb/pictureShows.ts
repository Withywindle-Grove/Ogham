// The stand-in's copy of a creature's or a person's picture shown to a group, and put away by a player (M3 of the Scene
// build, #1664; …_m3_1664_shown_picture.sql). Held to the database by src/testing/scenarios/pictureShows.scenario.ts. The
// copies, checked by the function-lineage check:
// mirrors: private.entry_picture from 20261223145000_m3_1664_shown_picture.sql
// mirrors: private.put_picture_shows_aside from 20261223145000_m3_1664_shown_picture.sql
// mirrors: private.carry_picture_shows from 20261223145000_m3_1664_shown_picture.sql
// mirrors: private.can_read_shown_picture from 20261223145000_m3_1664_shown_picture.sql
// mirrors: public.show_picture from 20261223145000_m3_1664_shown_picture.sql
// mirrors: public.shown_pictures from 20261223145000_m3_1664_shown_picture.sql
// mirrors: public.put_picture_away from 20261223145000_m3_1664_shown_picture.sql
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

/** private.entry_picture: the picture the entry has kept as art, from the entry as stored; `kept`: a file of pack-files. */
export function entryPicture(tables: PictureTables, asked: PictureAsked, kept: (path: string) => boolean, plain: (text: string) => string): { path: string; alt: string; name: string } | null {
  const entry = tables.library_entries.find((e) => e.pack_id === asked.pack && e.kind === asked.the_kind && e.pack_entry_id === asked.the_entry);
  if (!entry || !['statBlock', 'npc'].includes(String(asked.the_kind))) return null;
  if (!tables.campaign_packs.some((cp) => cp.campaign_id === asked.campaign && cp.pack_id === asked.pack)) return null;
  const data = (entry.data ?? {}) as Row;
  const id = typeof data.imageId === 'string' ? data.imageId.trim() : '';
  const alt = words(data.imageAlt, plain);
  const path = `${String(asked.pack)}/${id}`;
  const isMap = tables.library_entries.some((m) => m.pack_id === asked.pack && m.kind === 'map' && String(m.pack_entry_id).trim() === id);
  return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(id) && alt && !isMap && kept(path) ? { path, alt, name: String(entry.name) } : null;
}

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
