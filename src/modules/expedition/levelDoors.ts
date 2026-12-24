// The GM's device tells the database which door of a level's map file is which way of the pack (SB21; #1791, #1802). The
// database can't read it off the file, and until it knows, players are sent no door of a level with a hidden way they have
// not found (public.level_for_players). Sent when the map file is added, when the GM's Scene stands on the level, when the
// GM opens its map, and for every dungeon when the GM opens the campaign and after a pack update (CampaignDoors.tsx).
import { defineCommand, fromError, isGm, ok, type CommandResult } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { loadDoorShape, type BigMapLevels } from './bigMap.ts';
import type { DoorTie } from './doorTies.ts';
import { asJson, type GroupDoors } from './dungeonMaps.ts';

export interface SendDoorsInput {
  campaignId: string;
  gridId: string;
  ties: readonly DoorTie[];
  /** Every hidden way of the pack with its door point (`hiddenWays`): what the ties were worked out from. */
  ways: Record<string, unknown>;
  /** What the pack said of its ways and places when they were read (`loadDoorShape`); left out for a
   *  level of no pack; refused when it is not the pack's now. */
  shape?: string | null;
  /** The doors each group has in sight now (`doorsInSight`); left out: what was kept of them stays. */
  sights?: readonly GroupDoors[];
}

/** map.sendDoors: the GM's alone; the same again changes nothing. Not logged: nothing in the game changes. */
export const sendDoors = defineCommand({
  name: 'map.sendDoors',
  log: 'none',
  target: (input: SendDoorsInput) => ({ campaignId: input.campaignId }),
  allowed: (user, target: { campaignId: string }) => isGm(user, target.campaignId),
  run: async (db, _user, input): Promise<CommandResult<null>> => {
    const { error } = await db.rpc('send_door_ties', {
      grid: input.gridId,
      ties: asJson(input.ties),
      ways: asJson(input.ways),
      ...(input.shape ? { shape: input.shape } : {}),
      ...(input.sights ? { sights: asJson(input.sights) } : {}),
    });
    return error ? fromError(error) : ok(null);
  },
});

/** What a dungeon's levels have to send, one for each level that keeps a grid. Pure. */
export const doorsToSend = (campaignId: string, dungeon: Pick<BigMapLevels, 'levels' | 'hiddenWays' | 'shape'>): SendDoorsInput[] =>
  dungeon.levels.flatMap(({ grid, ties }) => (grid ? [{ campaignId, gridId: grid.id, ties, ways: dungeon.hiddenWays, shape: dungeon.shape }] : []));

/** A level of the campaign with a map file, by its grid. */
export interface DoorLevel {
  gridId: string;
  /** The pack place it is. */
  pack: { packId: string; entryId: string };
  /** The database holds its doors, worked out from the pack as it is now; false too when that couldn't be read. */
  sent: boolean;
}

/** Each level of the campaign with a map file and a pack: one read for a campaign with none, else three and one a pack.
 *  Null when one can't be read. */
export async function loadDoorLevels(db: Db, campaignId: string): Promise<DoorLevel[] | null> {
  const grids = await db.from('level_grids').select('id, place_id').eq('campaign_id', campaignId).eq('replaced', false).eq('undone', false);
  if (grids.error) return null;
  if (!grids.data?.length) return [];
  const [places, ties] = await Promise.all([
    db.from('places').select('id, pack_id, pack_entry_id').in('id', grids.data.map((g) => g.place_id)).eq('undone', false),
    db.from('level_door_ties').select('grid_id, pack_id, shape').eq('campaign_id', campaignId),
  ]);
  if (places.error || ties.error) return null;
  const packIds = [...new Set((places.data ?? []).flatMap((p) => p.pack_id ?? []))];
  const shapes = new Map(await Promise.all(packIds.map(async (id) => [id, await loadDoorShape(db, campaignId, id)] as const)));
  return grids.data.flatMap((g): DoorLevel[] => {
    const place = (places.data ?? []).find((p) => p.id === g.place_id);
    if (!place?.pack_id || !place.pack_entry_id) return [];
    const kept = (ties.data ?? []).find((t) => t.grid_id === g.id);
    return [{ gridId: g.id, pack: { packId: place.pack_id, entryId: place.pack_entry_id }, sent: kept?.pack_id === place.pack_id && kept.shape !== null && kept.shape === shapes.get(place.pack_id) }];
  });
}
