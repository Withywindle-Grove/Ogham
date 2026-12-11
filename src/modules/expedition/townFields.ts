// What a setting's town fields say, read across the stack (spec town-settlement, SM1, #1140; 07 Settlements and
// Downtime): the stack's lists as the town reads them (the pack on top wins; a rules overlay merges by id), amounts in
// words, and the fields SM1 adds: a fee as a share, a stored place, the `public` mark and a map's key. Pure; split from
// town.ts, which reads services, lodgings and lifestyles through it.

import { optionGate, type Choices } from '../library/optionGate.ts';

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const records = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter(isRecord) : []);

/** A fee as a share of an amount (SM1, ts-60): `{ share, unit: "percent" }` in the pack; `share` is the percent. */
export interface ShareFee {
  share: number;
}

/** A fee written `{ share, unit: "percent" }` (SM1), its share a number of 0 or more; null for any other shape. */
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

/**
 * A stored place (07 Downtime, dt-46; SM1): where a character may leave coins, its `fee` as 07 gives it (an amount, or
 * a share with `freeAfter`, the days past which there is none) and `rulesRef`, the id of a `betweenAdventures.book`
 * item or action that holds its rules (ts-42). Each field is there only when the pack gives it.
 */
export interface StoredPlace {
  name: string;
  kind: string;
  /** The fee as an amount in words ("1 gp a month" as `amountWords` says it), or as a share. */
  fee?: { amount: string } | (ShareFee & { freeAfter?: number });
  rulesRef?: string;
}

/** The stack's stored places (`downtime.storedPlaces[]`), read as the town's lists are: top pack wins, options applied. */
export function readStoredPlaces(rulesSets: readonly Record<string, unknown>[], choices: Choices = {}): StoredPlace[] {
  return stackedList(rulesSets, 'downtime', 'storedPlaces').flatMap((data): StoredPlace[] => {
    const gated = optionGate({ kind: 'townEntry', data }, choices);
    if (!gated.inPlay) return [];
    const p = gated.data;
    const name = text(p.name);
    if (!name) return [];
    const place: StoredPlace = { name, kind: text(p.kind) };
    // A share written with no unit (07, dt-46) is a percent too.
    const share = isRecord(p.fee) && p.fee.unit === undefined ? shareFee({ ...p.fee, unit: 'percent' }) : shareFee(p.fee);
    if (share) {
      const after = isRecord(p.fee) ? p.fee.freeAfter : undefined;
      place.fee = typeof after === 'number' && Number.isInteger(after) && after >= 0 ? { ...share, freeAfter: after } : share;
    } else if (amountWords(p.fee)) place.fee = { amount: amountWords(p.fee) };
    if (text(p.rulesRef)) place.rulesRef = text(p.rulesRef);
    return [place];
  });
}

/** The `public` mark (SM1, ts-15) on a settlement's location, its map or one of its places: only `true` marks it. */
export const isPublic = (entry: unknown): boolean => isRecord(entry) && entry.public === true;

/** One line of a map's key (SM1, ts-46): the mark on the map ("3", "A") and the name it stands for. */
export interface MapKeyLine {
  mark: string;
  name: string;
}

/** A settlement's map's `key[]` (SM1, ts-46): each line with a mark and a name, in the pack's order; [] when none. */
export function mapKeyOf(map: unknown): MapKeyLine[] {
  if (!isRecord(map)) return [];
  return records(map.key).flatMap((line) => {
    const mark = typeof line.mark === 'number' && Number.isFinite(line.mark) ? String(line.mark) : text(line.mark);
    const name = text(line.name);
    return mark && name ? [{ mark, name }] : [];
  });
}
