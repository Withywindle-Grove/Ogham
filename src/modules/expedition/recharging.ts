// The item lines that recharge on a timer (M5 step 9 follow-up, the GM's): read for the Scene's schedules and its
// Recharge… card. Moved out of reminderPlay.ts with ST3c (#1203), which turns the same rows from the GM's Scene's slice.
import type { Db } from '../../core/supabase.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Every item line that recharges on a timer, for the GM: its id, name and its own `recharge`. An unidentified line holds
 * none (#2047, hard rule 5), so the database lays the entry's over it here, for the GM alone (public.recharging_lines).
 */
export async function loadRecharging(db: Db, campaignId: string): Promise<RechargeItem[]> {
  const { data, error } = await db.rpc('recharging_lines', { campaign: campaignId });
  if (error || !Array.isArray(data)) return [];
  return rechargeItemsOf(data as Record<string, unknown>[]);
}

/** An item line that recharges on a timer: its id, name and its own `recharge`. */
export interface RechargeItem {
  lineId: string;
  name: string;
  recharge: unknown;
  line: Record<string, unknown>;
}

/** Of these item lines, those that recharge on a timer (`loadRecharging`'s turn; the GM's Scene's slice, ST3c). Pure. */
export function rechargeItemsOf(rows: readonly Record<string, unknown>[]): RechargeItem[] {
  return rows.flatMap((row) => {
    const item = isRecord(row.item_data) ? row.item_data : {};
    return isRecord(item.recharge) ? [{ lineId: String(row.id), name: String(row.name ?? ''), recharge: item.recharge, line: row }] : [];
  });
}
