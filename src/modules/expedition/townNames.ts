// The names of a town that players read (#2243; docs/specs/town.md, TWN4; supabase/migrations/20270102001710_town_2243_names.sql):
// the eye of the map's key, whether the eye of a row is open, and the players' read of the names. An eye has one state for
// the whole campaign. The database decides what is sent; a town where nothing is named reads as one that has nothing.
import { defineCommand, fromWrite, isGm, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { townKeySentence } from './placeLog.ts';
import { PLACE_COLUMNS, readsAs, toPlace, type Place } from './placePlay.ts';
import type { TownPlaceRef, TownState } from './town.ts';

const gmOnly = (user: CurrentUser, target: { campaignId: string }) => isGm(user, target.campaignId);

/**
 * The key's eye: players read the name of every place in the key of this town's map, or none. One that the pack hides waits
 * for its own eye (town.showPlace). It is apart from the map's own eye (place.shareMap). A logged change of the town's row,
 * so a town changed since says so, and Undo puts the one before back.
 */
export const showTownKey = defineCommand({
  name: 'town.showKey',
  describe: townKeySentence,
  log: 'verbose',
  target: (input: { campaignId: string; place: Place; shown: boolean }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  wrote: (input) => ({ table: 'places', id: input.place.id }),
  run: async (db, _user, input): Promise<CommandResult<Place>> => {
    const written = fromWrite(await db.from('places').update({ key_shown: input.shown, version: input.place.version }).eq('id', input.place.id).select(PLACE_COLUMNS));
    return written.ok ? ok({ ...toPlace(written.value, null), notes: input.place.notes, notesVersion: input.place.notesVersion }) : written;
  },
});

/** One name of a town, as a player may read it. */
export interface TownName {
  /** `place:<entry id>`, `service:<id>` for a common one, or `key:…` for a line of the key that has no place of its own. */
  key: string;
  name: string;
  /** Its number on the town's map; null when it has none that players may read. */
  mapNumber: string | null;
  /** In the key of the map. */
  inKey: boolean;
  /** Named by its own eye: it stands in Places, and in Shops or Services as it offers. */
  listed: boolean;
  shop: boolean;
  service: boolean;
  /** It has rooms and food (#2256). Sent only for a place named by its own eye, in the Scene's read. */
  lodging?: true;
  /** The pack marks it a way out of the town (#2254). Sent as `lodging` is. */
  wayOut?: true;
  /** A common shop or service of the setting, not a place of this town. */
  common: boolean;
}

/** The rows of public.town_names_for_players, by group. A group with none is not in the map. Pure. */
export function readTownNames(rows: readonly Record<string, unknown>[]): Map<number, TownName[]> {
  const out = new Map<number, TownName[]>();
  for (const row of rows) {
    const group = Number(row.group_number);
    const names = out.get(group) ?? [];
    names.push({
      key: String(row.entry_key), name: String(row.name ?? ''), mapNumber: row.map_number ? String(row.map_number) : null,
      inKey: row.in_key === true, listed: row.listed === true, shop: row.shop === true, service: row.service === true, common: row.common === true, ...(row.lodging === true ? { lodging: true as const } : {}),
      ...(row.way_out === true ? { wayOut: true as const } : {}),
    });
    out.set(group, names);
  }
  return out;
}

/** The names of the town that each of the reader's groups is in; null if they couldn't be loaded. */
export async function loadTownNames(db: Db, campaignId: string, asPlayer?: string): Promise<Map<number, TownName[]> | null> {
  const { data, error } = await db.rpc('town_names_for_players', readsAs(campaignId, asPlayer));
  return error ? null : readTownNames(data ?? []);
}

/**
 * Whether the eye of a row is open: as the GM set it, under any key the list holds the place by. One nobody touched is shut,
 * but a common shop or service of the setting starts open, in a town that is not from before the eyes (`commonShut`).
 */
export function townEyeOpen(town: { town?: TownState; commonShut?: boolean }, place: Pick<TownPlaceRef, 'key' | 'oldKeys'>): boolean {
  const held = [place.key, ...(place.oldKeys ?? [])].flatMap((key) => town.town?.[key] ?? []);
  return held.length > 0 ? held.some((entry) => entry.shown) : place.key.startsWith('service:') && !town.commonShut;
}
