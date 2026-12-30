// The arrival in a town (#2252; docs/specs/town.md, TWN6; supabase/migrations/…_town_2252_arrival.sql). Data and logic
// only. The database notes that a move brought a group to a town; the arrival waits until the GM answers it, for every
// device: End expedition (which ends the arrival with it), or Not now. The GM reads it with the town's page
// (`GmTown.arrival`), and those who arrived read it in the small read (`PlayersTown.arrivals`).
// The town's art is a file of the pack, which no player reads. The GM's device makes the players' copy
// (picture.addCopy) and ties it to the arrival (arrival.addPicture), as for a creature's picture.
import { defineCommand, fromError, isGm, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';

const gmOnly = (user: CurrentUser, target: { campaignId: string }) => isGm(user, target.campaignId);
export interface ArrivalRef {
  campaignId: string;
  arrivalId: string;
}

/** Not now: the expedition goes on, and no device shows this arrival again. Sent again, it changes nothing. */
export const arrivalNotNow = defineCommand({
  name: 'arrival.notNow',
  describe: (_entry, { by }) => by('went on with the expedition in the town'),
  log: 'verbose',
  target: (input: ArrivalRef) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  run: async (db, _user, input): Promise<CommandResult<null>> => {
    const { error } = await db.rpc('arrival_not_now', { campaign: input.campaignId, arrival: input.arrivalId });
    return error ? fromError(error) : ok(null);
  },
});

/** Ties the players' copy of the town's art to its arrival. Its answer is the copy that players have: the first one stays. */
export const addArrivalPicture = defineCommand({
  name: 'arrival.addPicture',
  describe: (_entry, { by }) => by('showed players the picture of the town'),
  log: 'verbose',
  target: (input: ArrivalRef & { copyId: string }) => ({ campaignId: input.campaignId }),
  allowed: gmOnly,
  run: async (db, _user, input): Promise<CommandResult<string>> => {
    const { data, error } = await db.rpc('add_arrival_picture', { campaign: input.campaignId, arrival: input.arrivalId, players_copy: input.copyId });
    return error ? fromError(error) : ok(data);
  },
});

export const ARRIVAL_COMMANDS = [arrivalNotNow, addArrivalPicture] as const;

/** The arrival that waits for the GM's answer. */
export interface GmArrival {
  /** What `arrivalNotNow` and `addArrivalPicture` name. */
  id: string;
  /** The groups that arrived together. */
  groups: number[];
  /** The town's place in the campaign. */
  townId: string;
  name: string;
  region: string | null;
  /** The size as the pack or the GM wrote it. */
  size: string | null;
  /** The town's art, a file of `pack-files`; null: it has none. */
  picturePath: string | null;
  /** Whether players have their copy of the art. False with a `picturePath`: this device makes one. */
  copied: boolean;
}

/** An arrival as a player who was there reads it. */
export interface PlayersArrival {
  /** The same for each device: a player's own close is kept by it, on that device. */
  id: string;
  name: string;
  /** Null: the pack has none, or the group doesn't know it. */
  region: string | null;
  /** By which the skyline is drawn where there is no art; null: no known size. */
  size: 'hamlet' | 'village' | 'town' | 'city' | null;
  /** The players' copy of the art, by its id in `campaign-files`; null: none, or not there yet. */
  copyId: string | null;
}

const word = (value: unknown): string | null => (typeof value === 'string' && value ? value : null);

/** The GM's part as sent; anything else reads as none. Pure. */
export function readGmArrival(part: unknown): GmArrival | null {
  if (!part || typeof part !== 'object') return null;
  const row = part as Record<string, unknown>;
  if (!word(row.id)) return null;
  return {
    id: String(row.id),
    groups: Array.isArray(row.groups) ? row.groups.map(Number) : [],
    townId: String(row.town_id),
    name: String(row.name ?? ''),
    region: word(row.region),
    size: word(row.size),
    picturePath: word(row.picture),
    copied: row.copied === true,
  };
}

/** A player's rows as sent, the oldest arrival first. Pure. */
export const readPlayersArrivals = (rows: readonly Record<string, unknown>[]): PlayersArrival[] =>
  rows.map((row) => ({ id: String(row.id), name: String(row.name), region: word(row.region), size: word(row.size) as PlayersArrival['size'], copyId: word(row.picture) }));
