// The GM's device tells the database which door of a level's map file is which way of the pack (SB21; #1791, #1802). The
// database can't read it off the file, and until it knows, players are sent no door of a level with a hidden way they have
// not found (public.level_for_players). Sent when the map file is added, when the GM's Scene stands on the level and when
// the GM opens its map.
import { defineCommand, fromError, isGm, ok, type CommandResult } from '../../core/commands.ts';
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

/** What a dungeon's levels have to send, one for each level that keeps a grid. Pure. */
export const doorsToSend = (campaignId: string, dungeon: Pick<BigMapLevels, 'levels' | 'hiddenWays' | 'shape'>): SendDoorsInput[] =>
  dungeon.levels.flatMap(({ grid, ties }) => (grid ? [{ campaignId, gridId: grid.id, ties, ways: dungeon.hiddenWays, shape: dungeon.shape }] : []));
