// Coin and things in words that a person carries (07 AS-T4, G-290; EB1, #2073): a `holds` line in the hoard's shape, read as
// one row. The things that name an item of the packs, and every row's states and words, are `personHolds.ts`. Pure.
import { plainLinks, plainTrimmed } from '../library/linkMarks.ts';
import { heldKey } from './findSend.ts';
import { treasureValueOf } from './hoard.ts';
import { heldMagicOf } from './magicOnSheet.ts';
import type { HeldThing } from './personHolds.ts';

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
export const whole = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0;
/** A coin map's whole amounts, by key; null when it gives none. */
function amountsOf(value: unknown): Record<string, number> | null {
  if (!isObject(value)) return null;
  const out = Object.fromEntries(Object.entries(value).filter(([, n]) => whole(n)));
  return Object.keys(out).length > 0 ? (out as Record<string, number>) : null;
}

/**
 * Coin or a lump she carries (07 AS-T4, G-290; EB1): a held line in the hoard's shape, with no `itemId` or `itemRef`.
 * Coin when it gives `coins`; else a lump, a thing by its words, when it gives a `value` or words. Never counted missing.
 */
export interface HeldTreasure {
  kind: 'coin' | 'lump';
  /**
   * Its held key in the log (`heldKey`): the person's id and `lineId`, so a send (EB4) can name it as a thing's key does.
   * Stable while the pack's lines keep their order; never a row id.
   */
  key: string;
  /** Its id from the pack: its place in her `holds` list, counted from 1 ("holds-3"). */
  lineId: string;
  /** The line's words, trimmed, link marks read as their words; '' when none. */
  text: string;
  /** The book's note; null when none. */
  note: string | null;
  /** Coin: its whole amounts by coin key, as written (hard rule 8; an amount that isn't whole is left out). Null for a lump. */
  coins: Record<string, number> | null;
  /** What it is worth (`value`), the GM's alone (pg-1): whole amounts by coin key; null when none. */
  worth: Record<string, number> | null;
  /** A lump: how many, when it is more than one (the line's `qty`, a whole number). */
  qty?: number;
  /** A lump: the single pieces a send carries, when that isn't its `qty` (the line's `units`). */
  pieces?: number;
  /** A lump: 'each' when `worth` is each one's; left out for the lot's. */
  valuedAs?: 'each';
  /** A lump: its magic item's truth (`HeldThing.magic`), the GM's alone; left out when the line gives none. */
  magic?: HeldThing['magic'];
}

/** A held line's id from the pack (EB1): its place in her `holds` list, counted from 1. */
export const heldLineId = (index: number): string => `holds-${index + 1}`;

/** How many a held line says (`qty`, a whole number of 1 or more, else 1), and the single pieces of it when that differs (KG-6): its `units`, else `qty` times the item's `bundle`. */
export function countsOf(line: Record<string, unknown>, bundle = 1): { qty: number; pieces?: number } {
  const qty = whole(line.qty) && line.qty >= 1 ? line.qty : 1;
  const pieces = whole(line.units) && line.units >= 1 ? line.units : qty * bundle;
  return { qty, ...(pieces !== qty ? { pieces } : {}) };
}

/**
 * A held line as coin or a lump (07 AS-T4; EB1), or null when it is neither: a line naming an item (`itemId`, `itemRef`),
 * or one with no `coins`, no `value` and no `text` of its own. A magic thing needs its `text`: its real name, its note and
 * its worth are the GM's, and a send names it by its words (hard rule 5; #2073). `index` is its place in her list;
 * `personId` her id.
 */
export function heldTreasureOf(line: unknown, index: number, personId: string): HeldTreasure | null {
  if (!isObject(line) || text(line.itemId) || text(line.itemRef)) return null;
  const words = plainLinks(text(line.text));
  const hasCoins = isObject(line.coins);
  if (!hasCoins && !words && (!isObject(line.value) || line.magicItem !== undefined)) return null;
  const lineId = heldLineId(index);
  const key = heldKey(personId, lineId);
  if (!key) return null;
  const read = { key, lineId, text: words, note: plainTrimmed(line.note) || null, worth: amountsOf(line.value) };
  if (hasCoins) return { ...read, kind: 'coin', coins: amountsOf(line.coins) ?? {} };
  const { qty, pieces } = countsOf(line);
  const magic = heldMagicOf(line);
  return {
    ...read,
    kind: 'lump',
    coins: null,
    ...(qty > 1 ? { qty } : {}),
    ...(pieces !== undefined ? { pieces } : {}),
    ...(treasureValueOf(line) === 'each' ? { valuedAs: 'each' } : {}),
    ...(magic ? { magic } : {}),
  };
}
