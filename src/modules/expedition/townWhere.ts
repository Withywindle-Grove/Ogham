// Where each character is in a town, and Move on there (#2245; docs/specs/town.md, TWN2;
// supabase/migrations/20270102000180_town_2245_who_is_where.sql). A move takes no time and asks nobody. The database
// decides what is sent: a character at a place that is not named to the reader reads as on the town's own page.
import { defineCommand, fromError, isGm, isMember, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { LogSentence } from '../../core/events.ts';
import { listWords } from '../../core/nameWords.ts';
import type { Db } from '../../core/supabase.ts';
import type { GroupTarget } from './groupPlay.ts';
import { readsAs } from './placePlay.ts';

/** The table of the moves. A row names the town and the place by id; the place's words come from the read alone. */
const TABLE = 'character_settlements';

/** "You moved Wren to another place in Stilt Market.": the place itself is not named. */
export const moveInTownSentence: LogSentence = (entry, { by, names, named }) => {
  const made = entry.events.filter((e) => e.targetTable === TABLE && e.before === null).flatMap((e) => (e.after ? [e.after] : []));
  const who = listWords(made.map((row) => named(names.characters, row.actor_id, 'a character')).sort());
  const town = named(names.placeNames ?? new Map(), made[0]?.place_id, 'the town');
  return by(`moved ${who || 'a character'} ${made[0]?.spot ? `to another place in ${town}` : `back to ${town}`}`);
};

/** Move on in a town: the GM moves anybody, a player their own characters alone. */
export const mayMoveInTown = (user: CurrentUser, { campaignId, who }: { campaignId: string; who: readonly GroupTarget[] }): boolean =>
  isGm(user, campaignId) || (isMember(user, campaignId) && who.length > 0 && who.every((c) => c.campaignId === campaignId && c.ownerUserId === user.id));

/**
 * Move on: the characters `who` go to a place of the town they are in, by its key (`TownName.key`), or with null back to
 * the town's own page. Its answer: the moves it made, none for a character who is there already. A player's move to a place
 * that is hidden from them fails with the words for one that does not exist.
 */
export const moveInTown = defineCommand({
  name: 'town.moveTo',
  describe: moveInTownSentence,
  // Undo marks the move undone and opens the place before it again; the database lists it in public.undoable_makings.
  undo: ['making'],
  log: 'simple',
  target: (input: { campaignId: string; who: readonly GroupTarget[]; to: string | null }) => input,
  allowed: mayMoveInTown,
  wrote: (_input, moved: string[]) => (moved[0] ? { table: TABLE, id: moved[0] } : null),
  run: async (db, _user, input): Promise<CommandResult<string[]>> => {
    const { data, error } = await db.rpc('move_in_town', { campaign: input.campaignId, who: input.who.map((c) => c.id), ...(input.to === null ? {} : { spot: input.to }) });
    return error ? fromError(error) : ok((data ?? []).map((row) => String(row.id)));
  },
});

/** Where one character is. */
export interface Whereabouts {
  townId: string;
  /** The town's name for the reader; null for a player until the town was shown to a group. */
  townName: string | null;
  /** The place in the town; null: on the town's own page, or at a place that is not named to the reader. */
  at: { key: string; name: string; mapNumber: string | null } | null;
}

/** The rows of public.town_whereabouts, by character. Pure. */
export function readWhereabouts(rows: readonly Record<string, unknown>[]): Map<string, Whereabouts> {
  return new Map(
    rows.map((row) => [
      String(row.actor_id),
      {
        townId: String(row.town_id),
        townName: row.town_name ? String(row.town_name) : null,
        at: row.entry_key ? { key: String(row.entry_key), name: String(row.place_name ?? ''), mapNumber: row.map_number ? String(row.map_number) : null } : null,
      },
    ]),
  );
}

/**
 * Who is where: the GM reads each character in a town, a player those in the towns of their own characters. Null if it
 * couldn't be loaded. `asPlayer`: see `readsAs`.
 */
export async function loadWhereabouts(db: Db, campaignId: string, asPlayer?: string): Promise<Map<string, Whereabouts> | null> {
  const { data, error } = await db.rpc('town_whereabouts', readsAs(campaignId, asPlayer));
  return error ? null : readWhereabouts(data ?? []);
}
