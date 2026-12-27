// Divide the stash (spec docs/specs/pack-tab-make-give-reveal.md, "Divide the stash"; pt-1, pt-38, pt-46, B4; MG-1
// #1031): the Party stash's coin and things shared out in one change. The database does all of it in one step
// (public.divide_stash, supabase/migrations/…_mg1_1031_divide_and_hide_again.sql), so a half-done division never shows:
// each coin divided by the number who share, rounded down, the rest left in the stash, no coin changed into another;
// each thing named goes whole to one of those who share, the rest stay. One logged action, one Undo (hard rule 4).
// Who may: any member of the party on its stash, as Take (pk-2); the GM. The sheet (85-E1) and the pure division are
// later tickets of the spec.
import { defineCommand, failed, isGm, isMember, ok, type ChangeTarget, type CommandResult } from '../../core/commands.ts';
import type { Json } from '../../core/database.types.ts';
import type { LogSentence } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import { purseResult, type CoinNames, type Coins, type PurseRef } from './purse.ts';

/** One thing given in a division: its line, and the character it goes to (one of those who share). */
export interface DividedThing {
  lineId: string;
  to: string;
}

export interface DivideInput {
  /** The Party stash's purse, as the permission rules see it (its location). */
  stash: PurseRef;
  /** The characters who share, each once. */
  sharers: readonly string[];
  /** The things given; any other thing stays in the stash (B4). */
  things: readonly DividedThing[];
  /** The stash's coin as the sheet showed it: the division is refused if it has changed since. */
  seenCoins: Coins;
  names?: CoinNames;
}

/** The plain words for a division with nobody chosen. */
export const NOBODY_SHARES = 'Choose who shares.';

/**
 * A division's log line (#1438): "Sam divided the party stash and gave out 2 things.", or "… divided the party stash."
 * when only coin moved. The things are its lines whose carrier changed off the stash, less a container's contents,
 * which follow it (`private.carry_contents`) in the same change: a chest with three things in it is one thing given, as
 * the toast says (delta review of PR 1060, nit). A line's container is the change's own, else where the line is now.
 */
export const divideSentence: LogSentence = (entry, { by, names }) => {
  const moved = entry.events.filter((e) => e.targetTable === 'inventory_lines' && e.after && ('actor_id' in e.after || 'location_id' in e.after));
  const ids = new Set(moved.map((e) => String(e.targetId)));
  const containerOf = (e: (typeof moved)[number]) =>
    e.after && 'container_line_id' in e.after ? e.after.container_line_id : names.itemPlaces?.get(String(e.targetId))?.container_line_id;
  const given = new Set(moved.filter((e) => !ids.has(String(containerOf(e)))).map((e) => e.targetId)).size;
  return by(given === 0 ? 'divided the party stash' : `divided the party stash and gave out ${given.toLocaleString('en')} ${given === 1 ? 'thing' : 'things'}`);
};

export const divideStash = defineCommand({
  name: 'stash.divide',
  describe: divideSentence,
  target: (input: DivideInput) => input.stash,
  allowed: (user, stash) => stash.locationId !== null && (isGm(user, stash.campaignId) || isMember(user, stash.campaignId)),
  // A row that holds the division's event: the stash's purse when coin moved (every member reads it), else the first
  // thing given, else none.
  wrote: (_input, on: ChangeTarget | null): ChangeTarget | null => on,
  run: async (db, _user, input): Promise<CommandResult<ChangeTarget | null>> => {
    if (input.sharers.length === 0) return failed(NOBODY_SHARES);
    const { data, error } = await db.rpc('divide_stash', {
      campaign: input.stash.campaignId,
      stash: input.stash.locationId as string,
      sharers: [...input.sharers],
      things: input.things.map((t) => ({ line: t.lineId, to: t.to })) as Json,
      seen_coins: input.seenCoins as Json,
    });
    // A purse past its cap in the setting's coin words (purse.give's); any other refusal as usual.
    const refused = purseResult(error, input.names);
    if (!refused.ok) return refused;
    // Coin moved only when some coin is at least one each (the database refused any other coin than seenCoins).
    const coinMoved = Object.values(input.seenCoins).some((n) => n >= input.sharers.length);
    if (coinMoved && typeof data === 'string') return ok({ table: 'purses', id: data });
    const first = input.things[0];
    return ok(first ? { table: 'inventory_lines', id: first.lineId } : null);
  },
});

/**
 * The party's characters who may share (MG-6, "Who shares"): player characters, approved, not archived and not dead, by name, with
 * their hit points (for Down); as public.divide_stash takes them. Null when the read failed.
 */
export async function loadSharerRows(db: Db, campaignId: string): Promise<{ id: string; name: string; hp_current: number | null }[] | null> {
  const { data, error } = await db.from('actors').select('id, name, hp_current').eq('campaign_id', campaignId).eq('kind', 'pc').eq('approval', 'approved').neq('status', 'archived').neq('status', 'dead').order('name');
  return error || !data ? null : data;
}
