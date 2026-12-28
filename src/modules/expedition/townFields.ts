// What a setting's town fields say, read across the stack (#2241; docs/specs/town.md, TWN1; 07 Settlements and
// Downtime): the stack's lists as the town reads them (the pack on top wins; a rules overlay merges by id), amounts in
// words, a fee as a share, a stored place and a map's key. Pure; split from town.ts, which reads services, lodgings and
// lifestyles through it.

import { plainTrimmed as text } from '../library/linkMarks.ts';
import { optionGate, type Choices } from '../library/optionGate.ts';

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const records = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter(isRecord) : []);

/** A fee as a share of an amount (ts-60): `{ share, unit: "percent" }` in the pack; `share` is the percent. */
export interface ShareFee {
  share: number;
}

/** A fee written `{ share, unit: "percent" }`, its share a number of 0 or more; null for any other shape. */
export function shareFee(value: unknown): ShareFee | null {
  if (!isRecord(value) || value.unit !== 'percent') return null;
  return typeof value.share === 'number' && Number.isFinite(value.share) && value.share >= 0 ? { share: value.share } : null;
}

/** An amount in words: text as written, a number as it is, coins as "1 gp 5 sp". Empty when there's none. */
export function amountWords(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (isRecord(value)) {
    return Object.entries(value)
      .filter(([, n]) => typeof n === 'number' && Number.isFinite(n) && n !== 0)
      .map(([coin, n]) => `${n as number} ${coin}`)
      .join(' ');
  }
  return '';
}

/** A rate and its period: "2 sp a night"; "2 sp" with no period; "5 gp per week" when the period is several words. */
export function rateWords(rate: unknown, per: unknown): string {
  const amount = amountWords(rate);
  const period = text(per);
  if (!amount) return '';
  if (!period) return amount;
  return /^[a-z]+$/i.test(period) ? `${amount} a ${period}` : `${amount} ${period}`;
}

/** An entry's key for merging a list (ov-1): its id, else its name (lodgings and lifestyles are often unnamed by id). */
const keyOf = (entry: Record<string, unknown>): string => text(entry.id) || (text(entry.name) || text(entry.tier)).toLowerCase();

/**
 * One of the town's lists across the stack, lowest rules set first. A rules set with the list replaces what's below
 * (the pack on top wins, as the other readers), except a rules overlay's fragment (`extends` a rules set below it,
 * ov-1's list rule): its entries merge by id, the overlay's copy taking the same id's place, new ids appended.
 */
export function stackedList(rulesSets: readonly Record<string, unknown>[], section: string, list: string): Record<string, unknown>[] {
  let out: Record<string, unknown>[] = [];
  const below = new Set<string>();
  for (const set of rulesSets) {
    const part = set[section];
    if (isRecord(part) && Array.isArray(part[list])) {
      const entries = records(part[list]);
      const base = text(set.extends);
      if (base && below.has(base)) {
        const merged = [...out];
        for (const entry of entries) {
          const key = keyOf(entry);
          const at = key ? merged.findIndex((e) => keyOf(e) === key) : -1;
          if (at >= 0) merged[at] = entry;
          else merged.push(entry);
        }
        out = merged;
      } else out = entries;
    }
    if (text(set.id)) below.add(text(set.id));
  }
  return out;
}

/** A time a pack gives as an amount and a unit: `{ amount: 1, unit: "month" }`. A month is the calendar's own. */
export interface FreeAfter {
  amount: number;
  unit: 'day' | 'week' | 'month';
}

/** A `freeAfter`: a whole number of days, or `{ amount, unit }` with a day, a week or a month ("months" too); else null. */
export function readFreeAfter(value: unknown): FreeAfter | null {
  const { amount, unit } = isRecord(value) ? value : { amount: value, unit: 'day' };
  const known = (['day', 'week', 'month'] as const).find((u) => u === text(unit).toLowerCase().replace(/s$/, ''));
  return known && typeof amount === 'number' && Number.isInteger(amount) && amount >= 0 ? { amount, unit: known } : null;
}

/**
 * A stored place (07 Downtime, dt-46): where a character may leave coins, its `fee` as 07 gives it (an amount, or a
 * share) and `freeAfter`, the time past which there is no fee. Each field is there only when the pack gives it.
 */
export interface StoredPlace {
  name: string;
  kind: string;
  /** The fee as an amount in words ("5 sp", as `amountWords` says it), or as a share. */
  fee?: { amount: string } | ShareFee;
  freeAfter?: FreeAfter;
}

/** The stack's stored places (`downtime.storedPlaces[]`), read as the town's lists are: top pack wins, options applied. */
export function readStoredPlaces(rulesSets: readonly Record<string, unknown>[], choices: Choices = {}): StoredPlace[] {
  return stackedList(rulesSets, 'downtime', 'storedPlaces').flatMap((data): StoredPlace[] => {
    const gated = optionGate({ kind: 'townEntry', data }, choices);
    const { name, kind, fee, freeAfter } = gated.data;
    if (!gated.inPlay || !text(name)) return [];
    const place: StoredPlace = { name: text(name), kind: text(kind) };
    // `freeAfter` stands in the fee or beside it. A share written with no unit (07, dt-46) is a percent too.
    const { freeAfter: inFee, ...sum } = isRecord(fee) ? fee : {};
    const share = shareFee({ unit: 'percent', ...sum });
    const amount = 'share' in sum ? '' : amountWords(isRecord(fee) ? sum : fee);
    if (share) place.fee = share;
    else if (amount) place.fee = { amount };
    const after = readFreeAfter(inFee ?? freeAfter);
    if (place.fee && after) place.freeAfter = after;
    return [place];
  });
}

/** One line of a map's key (ts-46): the mark on the map ("3", "A") and the name it stands for. */
export interface MapKeyLine {
  mark: string;
  name: string;
}

/** A settlement's map's `key[]` (ts-46): each line with a mark and a name, in the pack's order; [] when none. */
export function mapKeyOf(map: unknown): MapKeyLine[] {
  if (!isRecord(map)) return [];
  return records(map.key).flatMap((line) => {
    const mark = typeof line.mark === 'number' && Number.isFinite(line.mark) ? String(line.mark) : text(line.mark);
    const name = text(line.name);
    return mark && name ? [{ mark, name }] : [];
  });
}
