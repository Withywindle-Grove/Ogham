// How many times something was taken back on each level of a campaign (#1925): what the GM's device paints a players'
// picture "as of" (`map.sendView`, `map.setView` in dungeonMaps.ts).
import type { Db } from '../../core/supabase.ts';

/** How many times something was taken back on each level's grid; a grid not in it, never (#1925). */
export type TakeBacks = ReadonlyMap<string, number>;

/**
 * The campaign's take-backs, for the GM's device alone: read before anything a players' picture is painted from, never
 * after or beside it, and sent back with the picture ("as of"): the database refuses a picture painted before a
 * take-back (#1925, hard rule 5). Null when it couldn't be read: nothing painted then is sent (`sendLevelView`).
 */
export async function loadTakeBacks(db: Db, campaignId: string): Promise<TakeBacks | null> {
  const { data, error } = await db.rpc('level_take_backs', { campaign: campaignId });
  if (error || !Array.isArray(data)) return null;
  return new Map(data.map((row) => [String(row.grid_id), Number(row.take_backs)]));
}

/** One grid's take-backs in that read: the "as of" of a picture of it. */
export const takeBacksOf = (read: TakeBacks, gridId: string): number => read.get(gridId) ?? 0;
/** Whether something was taken back on one of these grids between two reads. */
export const tookBackBetween = (was: TakeBacks, now: TakeBacks, gridIds: readonly string[]): boolean => gridIds.some((id) => takeBacksOf(was, id) !== takeBacksOf(now, id));
/** `takeBacksOf` of a read that may have failed: null then. */
export const asOfGrid = (read: TakeBacks | null, gridId: string): number | null => (read ? takeBacksOf(read, gridId) : null);
