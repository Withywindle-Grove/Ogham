// The GM's device tells the database which door of a level's map file is which way of the pack (SB21; #1791, #1802). The
// database can't read it off the file, and until it knows, players are sent no door of a level with a hidden way they have
// not found (public.level_for_players). Sent when the map file is added, when the GM's Scene stands on the level, when the
// GM opens its map, and for every dungeon when the GM opens the campaign and after a pack update (CampaignDoors.tsx).
import { defineCommand, failed, fromError, isGm, ok, type CommandResult } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import type { BigMapLevels } from './bigMap.ts';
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

/** The most levels one map.sendDoorsOfLevels takes (`public.send_doors_of_levels`). */
export const MOST_LEVELS = 50;
/** How long map.sendDoorsOfLevels waits for its answer, then ends its request (ms). The database ends it at eight seconds;
 *  one that never answers would hold the campaign's queue, and the GM's next taps wait in it (core/commandQueue.ts). */
export const SEND_MOST_MS = 20_000;

/** map.sendDoorsOfLevels: map.sendDoors for several levels in one request, at most `MOST_LEVELS`. Gives back the grids whose
 *  doors were refused; the others' are kept all the same. */
export const sendDoorsOfLevels = defineCommand({
  name: 'map.sendDoorsOfLevels',
  log: 'none',
  target: (input: { campaignId: string; levels: readonly Omit<SendDoorsInput, 'campaignId' | 'sights'>[] }) => ({ campaignId: input.campaignId }),
  allowed: (user, target: { campaignId: string }) => isGm(user, target.campaignId),
  run: async (db, _user, input): Promise<CommandResult<string[]>> => {
    const levels = asJson(input.levels.map(({ gridId, ties, ways, shape }) => ({ grid: gridId, ties, ways, shape: shape ?? null })));
    const ends = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Beside the request, not only by its signal: the client may still wait for its sign-in, before the request goes.
    const late = new Promise<CommandResult<string[]>>((done) => {
      timer = setTimeout(() => {
        ends.abort();
        done(failed('The doors got no answer.'));
      }, SEND_MOST_MS);
    });
    const asked = async (): Promise<CommandResult<string[]>> => {
      const { data, error } = await db.rpc('send_doors_of_levels', { levels }).abortSignal(ends.signal);
      return error ? fromError(error) : ok(data ?? []);
    };
    return Promise.race([asked(), late]).finally(() => clearTimeout(timer));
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

/** Each level of the campaign with a map file and a pack, in one read. Null when it can't be read. */
export async function loadDoorLevels(db: Db, campaignId: string): Promise<DoorLevel[] | null> {
  const { data, error } = await db.rpc('door_levels', { campaign: campaignId });
  if (error) return null;
  return (data ?? []).map((l) => ({ gridId: l.grid_id, pack: { packId: l.pack_id, entryId: l.pack_entry_id }, sent: l.sent }));
}
