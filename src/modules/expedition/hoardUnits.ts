// Part of a stack, and Destroy at a place (M5 of the Scene build, #1659; docs/specs/scene-build.md, SB9), and a gift to
// someone outside the party (#1732; supabase/migrations/20261223100000_give_1732_outside_the_party.sql). A send says how
// many units of each row it takes, of how many (`RowUnits`), and the database refuses one that asks for more than is left
// (supabase/migrations/20261223030000_m5_1659_part_of_a_stack.sql). What is left is read from the GM's log and the units
// destroyed or given away, never stored (`goneUnits` in findSend.ts, `leftOf` here). Data and logic only: the sheets come
// with their own tickets.
import { defineCommand, failed, fromError, isGm, isMember, ok, type CommandResult } from '../../core/commands.ts';
import type { Json } from '../../core/database.types.ts';
import type { Db } from '../../core/supabase.ts';
import { destroyTreasureSentence, giveOutsideSentence } from './findLog.ts';

/** Units of one row: how many, of how many the row has in all; for a coin row, one count for each coin (`coin`, its key). */
export interface RowUnits {
  key: string;
  coin?: string;
  qty: number;
  of: number;
}

/** A row in a send: its units, or its key alone for all of it (every send before M5; a coin row that holds no coin). */
export type SentRow = string | RowUnits;

/** What one count is known by: the row, and for coin which coin. */
export const unitKey = (units: Pick<RowUnits, 'key' | 'coin'>): string => (units.coin === undefined ? units.key : `${units.key}:${units.coin}`);

/** How many of a row's units to send. `leftOf` is one: all that is left. */
export type Take = (units: RowUnits) => number;
export const ALL: Take = (units) => units.of;

/** A row's units as a send takes them, never more than it has; null for none. */
export function taken(units: RowUnits, take: Take): RowUnits | null {
  const qty = Math.min(take(units), units.of);
  return qty >= 1 ? { ...units, qty } : null;
}

/** What went from a place: units by `unitKey`, and the rows that went whole, uncounted, by key. */
export interface GoneUnits {
  units: ReadonlyMap<string, number>;
  whole: ReadonlySet<string>;
}

/** How many of a row's units are still there; none once it went whole. Never below 0 (a pack update may lower a count). */
export const leftOf = (gone: GoneUnits): Take => (units) => (gone.whole.has(units.key) ? 0 : Math.max(0, units.of - (gone.units.get(unitKey(units)) ?? 0)));

/** Units destroyed at a place, or given from it to someone outside the party (`coin`: which coin), as stored
 * (public.place_units_gone): the GM's alone to read. */
export interface DestroyedUnits {
  placeId: string;
  key: string;
  coin?: string;
  qty: number;
}

/** The campaign's units destroyed or given outside the party, those undone left out. Null if they couldn't be read. A player reads none. */
export async function loadDestroyed(db: Db, campaignId: string): Promise<DestroyedUnits[] | null> {
  const { data, error } = await db.from('place_units_gone').select('place_id, row_key, coin, qty').eq('campaign_id', campaignId).eq('undone', false);
  return error ? null : data.map((row) => ({ placeId: row.place_id, key: row.row_key, ...(row.coin === null ? {} : { coin: row.coin }), qty: row.qty }));
}

/** The most letters the database takes for a thing's words. */
const WORDS_MAX = 200;

/** A thing's words as the database takes them: the book's own can be longer (#2075). */
export const wordsThatFit = (words: string): string => words.trim().slice(0, WORDS_MAX).trim();

export interface DestroyTreasureInput {
  campaignId: string;
  placeId: string;
  /** The thing's row and how many of it (`qty`). Never coin. */
  units: RowUnits;
  /** The thing's words, for the GM's log. */
  name: string;
}

/** find.destroy: the GM marks units of a thing found at a place as gone (a burnt letter). A carried item is removed as built. */
export const destroyTreasure = defineCommand({
  name: 'find.destroy',
  describe: destroyTreasureSentence,
  undo: ['making'],
  target: (input: DestroyTreasureInput) => ({ campaignId: input.campaignId }),
  allowed: (user, target: { campaignId: string }) => isMember(user, target.campaignId) && isGm(user, target.campaignId),
  wrote: (_input, made: { id: string }) => ({ table: 'place_units_gone', id: made.id }),
  run: async (db, _user, { campaignId, placeId, units, name }): Promise<CommandResult<{ id: string }>> => {
    if (units.coin !== undefined) return failed('Only a thing found here can be destroyed.');
    const { data, error } = await db.rpc('destroy_treasure', {
      campaign: campaignId,
      the_place: placeId,
      the_key: units.key,
      how_many: units.qty,
      of_all: units.of,
      thing_name: wordsThatFit(name),
    });
    return error ? fromError(error) : ok({ id: data.id });
  },
});

export interface GiveOutsideInput {
  campaignId: string;
  placeId: string;
  /** Who has it now: any name, at most 100 characters. Only the GM ever reads it. */
  to: string;
  /** What goes, of one treasure: a thing's units (a stack may span rows of the hoard), or each coin of a coin row. */
  units: readonly RowUnits[];
  /** The treasure's words, for the GM's log. */
  name: string;
}

/** find.giveOutside: the GM gives treasure from a place to someone outside the party (#1732): it leaves the place, and
 * the app tracks it no further. A carried item goes by inventory.giveAway, as built. Answers its first row's id, for Undo. */
export const giveOutside = defineCommand({
  name: 'find.giveOutside',
  describe: giveOutsideSentence,
  undo: ['making'],
  target: (input: GiveOutsideInput) => ({ campaignId: input.campaignId }),
  allowed: (user, target: { campaignId: string }) => isMember(user, target.campaignId) && isGm(user, target.campaignId),
  wrote: (_input, made: { id: string }) => ({ table: 'place_units_gone', id: made.id }),
  run: async (db, _user, { campaignId, placeId, to, units, name }): Promise<CommandResult<{ id: string }>> => {
    const { data, error } = await db.rpc('give_treasure_outside', {
      campaign: campaignId,
      the_place: placeId,
      to_whom: to,
      units: units as unknown as Json,
      thing_name: wordsThatFit(name),
    });
    return error ? fromError(error) : ok({ id: data.id });
  },
});
