// The stand-in's copy of how a treasure's units are counted (M5 of the Scene build, #1659;
// …_m5_1659_part_of_a_stack.sql; with a gift outside the party, …_give_1732_outside_the_party.sql): what a counted row looks like, and what is left of it. Held to the database by
// src/testing/scenarios/partOfAStack.scenario.ts and giveOutside.scenario.ts. The copies, checked by the function-lineage check:
// mirrors: private.is_row_units from 20261223030000_m5_1659_part_of_a_stack.sql
// mirrors: private.check_units_left from 20261223100000_give_1732_outside_the_party.sql
type Row = Record<string, unknown>;

export interface Asked {
  key: string;
  coin?: string;
  qty: number;
  of: number;
}

const ROW_KEY = /^(\d{1,4}:(thing|coin)|held:[a-z0-9][a-z0-9_.-]{0,79}:[a-z0-9][a-z0-9_.-]{0,79})$/;
export const isRowKey = (value: unknown): value is string => typeof value === 'string' && ROW_KEY.test(value);

/** private.is_row_units: a counted row's shape. */
export function isRowUnits(value: unknown, coinKeys: readonly string[]): value is Asked {
  if (!value || typeof value !== 'object') return false;
  const { key, coin, qty, of } = value as Row;
  if (!isRowKey(key)) return false;
  if (coin === undefined ? /^\d+:coin$/.test(key) : typeof coin !== 'string' || !coinKeys.includes(coin) || /^\d+:thing$/.test(key)) return false;
  const whole = (n: unknown): n is number => Number.isInteger(n) && Number(n) >= 0 && Number(n) <= 999_999_999;
  return whole(qty) && whole(of) && qty >= 1 && qty <= of;
}

const held = (key: unknown) => String(key).startsWith('held:');

/** private.check_units_left: the words of the refusal when too few are left, or null. */
export function unitsRefusal(tables: { events: Row[]; place_units_gone: Row[] }, campaign: unknown, place: unknown, asked: readonly Asked[], wholeRows: readonly string[]): string | null {
  const here = (at: unknown, key: unknown) => at === place || held(key);
  const undone = new Set(tables.events.map((e) => e.reverts_event_id).filter(Boolean));
  const live = tables.events.filter(
    (e) =>
      e.campaign_id === campaign && e.type === 'find.give' && e.audience === 'gm' && e.target_table === 'places' && !e.reverts_event_id &&
      !tables.events.some((s) => s.campaign_id === campaign && s.request_id === e.request_id && undone.has(s.id)),
  );
  const gone: { key: unknown; coin?: unknown; qty: number }[] = tables.place_units_gone
    .filter((g) => g.campaign_id === campaign && !g.undone && here(g.place_id, g.row_key))
    .map((g) => ({ key: g.row_key, coin: g.coin ?? undefined, qty: Number(g.qty) }));
  const whole = new Set<unknown>();
  for (const e of live) {
    const after = (e.after ?? {}) as { units?: Asked[]; rows?: string[] };
    const units = after.units ?? [];
    const keys = after.rows ?? (JSON.parse(String(e.reason)) as { find?: { rows?: string[] } }).find?.rows ?? [];
    for (const u of units) if (here(e.target_id, u.key)) gone.push(u);
    for (const key of keys) if (here(e.target_id, key) && !units.some((u) => u.key === key)) whole.add(key);
  }
  for (const a of asked) {
    const left = whole.has(a.key) ? 0 : Math.max(0, a.of - gone.filter((g) => g.key === a.key && g.coin === a.coin).reduce((sum, g) => sum + g.qty, 0));
    if (a.qty > left) return left === 0 ? 'None left. It was given or destroyed already.' : `Only ${left} left.`;
  }
  return wholeRows.some((key) => gone.some((g) => g.key === key)) ? 'None left. It was given or destroyed already.' : null;
}
