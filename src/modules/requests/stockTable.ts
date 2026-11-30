// The GM's stock as the book's table (loop 5b piece J, TC10; spec docs/specs/town-rest.md "Piece J"; page 19 frames
// TW8j and TW8k form (B), TW8 and TW3, approved 2026-11-14, ap-13; tn-4 to tn-6, sh-1, sh-2). What the table reads, and
// how it parts its rows; no screen here (src/app/StockTable.tsx draws it). Nothing is written but by the built commands
// stock.set and stock.reset (shopStock.ts), on the same record the GM's ask card flips.
//   * Which shop has a table: a pack's shop (a place in town of kind 'shop', its stock key the place's own key
//     `place:<entry id>`), or a setting's shop that sells (a `buy` service, its stock key the service's id).
//   * A row: the thing's name, its price, its availability cell (the die's chance, "Always" or nothing; never rarity,
//     size or a note: tn-5, tn-6), and its answer in force (the GM's stored answer for the day, else its default).
//   * Form (B): the things to decide today in the table; "Always to be had" and "Not sold in <size>" folded under it,
//     by each thing's default, so a flip never moves a row from under the finger. A short shop's table carries every
//     thing (TW3); so does a fold that would hold one or two things (TW8j's rider).
import type { Db } from '../../core/supabase.ts';
import type { TownPlace, TownRules } from '../expedition/town.ts';
import { shopStockLines, type ShopStockLine } from '../library/packShops.ts';
import { answerInForce, chanceSides, hasChance, isAlways, readAvailability, stockDefault, type StockAnswer, type StockLine } from './shopStock.ts';

/** A shop whose stock the GM keeps: the key its answers are stored under, and a pack's shop's place. */
export interface StockShop {
  stockKey: string;
  /** A pack's shop: the pack and the place its shop entry names (`locationId`); null for a setting's shop. */
  pack: { packId: string; entryId: string } | null;
}

/** The shop a place in town keeps stock for, or null: a pack's shop, or a setting's shop that sells (`buy`). */
export function stockShopOf(place: Pick<TownPlace, 'key' | 'group'>, rules: TownRules | null, packId: string): StockShop | null {
  if (place.key.startsWith('place:')) return place.group === 'shop' && packId ? { stockKey: place.key, pack: { packId, entryId: place.key.slice('place:'.length) } } : null;
  if (!place.key.startsWith('service:')) return null;
  const service = rules?.services.find((s) => `service:${s.id}` === place.key);
  return service?.kind === 'buy' ? { stockKey: service.id, pack: null } : null;
}

/** One thing a shop sells, as the table reads it before the day's answers. */
export interface StockThing {
  /** The item's pack id (the stock record's key). */
  itemId: string;
  name: string;
  /** The price in words ('' when none). */
  price: string;
  /** Its availability as the pack writes it (the shop's line winning, sh-2). */
  availability: unknown;
}

/** A row of the table: the thing, its availability cell, its default and its answer in force today. */
export interface StockRow extends StockThing {
  /** "Always", the chance as the pack writes it ("3-in-6"), or '' (an empty cell). */
  cell: string;
  byDefault: StockAnswer;
  answer: StockAnswer;
}

/**
 * A thing's Availability cell (tn-5, tn-6): "Always" for a chance of always, or for a thing sold by size in a town of a
 * listed size with no chance; the chance as written ("3-in-6") where it names a die; else nothing. A thing in a town of
 * unknown size, or of a size not listed, an availability in words, a rarity or a note alone: nothing.
 */
export function availabilityCell(availability: unknown, townSize: string | null): string {
  if (typeof availability === 'string') return '';
  const a = readAvailability(availability);
  if (!a) return '';
  if (a.where.length > 0) {
    const size = (townSize ?? '').trim().toLowerCase();
    if (!size || !a.where.some((w) => w.toLowerCase() === size)) return '';
    if (!a.chance) return 'Always';
  }
  if (isAlways(a.chance)) return 'Always';
  return chanceSides(a.chance) !== null ? a.chance : '';
}

/** The rows, in the list's order: each thing's cell, default and answer in force for the day (`lines`, live rows). */
export function stockRows(things: readonly StockThing[], townSize: string | null, lines: readonly StockLine[]): StockRow[] {
  const stored = new Map(lines.map((l) => [l.itemId, l.answer]));
  return things.map((t) => {
    const byDefault = stockDefault(t.availability, townSize);
    return { ...t, cell: availabilityCell(t.availability, townSize), byDefault, answer: answerInForce(stored.get(t.itemId), byDefault) };
  });
}

/** More things than this and the shop is long: a find field over the table, and its folds (story 61, TW8). */
export const SHORT_SHOP = 12;
/** A fold holds at least this many things; fewer stay in the table (TW8j: a fold for one or two costs more than it saves). */
export const FOLD_AT_LEAST = 3;

/** The table and its two folds as form (B) parts them, for a find (`query`, '' for none). */
export interface StockForm {
  table: StockRow[];
  always: StockRow[];
  notSold: StockRow[];
  /** A long shop: the find field is drawn. */
  long: boolean;
}

export function stockForm(rows: readonly StockRow[], query: string): StockForm {
  const long = rows.length > SHORT_SHOP;
  const words = query.trim().toLowerCase();
  // A find lists every match in the table, folds and all.
  if (words) return { table: rows.filter((r) => r.name.toLowerCase().includes(words)), always: [], notSold: [], long };
  if (!long) return { table: [...rows], always: [], notSold: [], long };
  const always = rows.filter((r) => r.byDefault === 'in');
  const notSold = rows.filter((r) => r.byDefault === 'out');
  const foldAlways = always.length >= FOLD_AT_LEAST;
  const foldNot = notSold.length >= FOLD_AT_LEAST;
  const table = rows.filter((r) => (r.byDefault === 'in' ? !foldAlways : r.byDefault === 'out' ? !foldNot : true));
  return { table, always: foldAlways ? always : [], notSold: foldNot ? notSold : [], long };
}

/** A fold's quiet line (TW8): "50 things, all on: Bandages, Candles, Chalk, Dry rations…"; one the GM flipped is counted. */
export function foldNote(rows: readonly StockRow[], usual: 'in' | 'out'): string {
  const on = rows.filter((r) => r.answer === 'in').length;
  const count = `${rows.length} ${rows.length === 1 ? 'thing' : 'things'}`;
  const state = usual === 'in' ? (on === rows.length ? 'all on' : `${on} on`) : on === 0 ? 'all off' : `${on} on`;
  const names = rows.slice(0, 4).map((r) => r.name).join(', ');
  return `${count}, ${state}: ${names}${rows.length > 4 ? '…' : ''}`;
}

/** The second fold's words: "Not sold in a small town"; "Not sold here" when the town's size isn't known. */
export function notSoldLabel(townSize: string | null): string {
  const size = (townSize ?? '').trim();
  if (!size) return 'Not sold here';
  return `Not sold in ${/^[aeiou]/i.test(size) ? 'an' : 'a'} ${size.toLowerCase()}`;
}

/** What Reset puts back on "?": every thing with a chance (hasChance), by its item id. */
export const resetIds = (rows: readonly StockRow[]): string[] => rows.filter((r) => hasChance(r.availability)).map((r) => r.itemId);

/** A pack's shop as the table reads it: the shop's name (the title bar) and its stock lines, in the pack's order. */
export interface PackShopStock {
  name: string;
  lines: ShopStockLine[];
}

/**
 * The pack's shop for a place (the `shop` entries whose `locationId` is it; sh-1), its lines in the pack's order; with
 * two, both shops' lines, the first's name. An empty list when the pack names none; null when it couldn't be read.
 */
export async function loadPackShopStock(db: Db, packId: string, entryId: string): Promise<PackShopStock | null> {
  const { data, error } = await db.from('library_entries').select('name, data').eq('pack_id', packId).eq('kind', 'shop');
  if (error) return null;
  const shops = (data ?? []).flatMap((row) => {
    // A library entry's data is free JSON: read as unknown and checked field by field.
    const r = row as { name?: unknown; data?: unknown };
    const d = r.data && typeof r.data === 'object' && !Array.isArray(r.data) ? (r.data as Record<string, unknown>) : null;
    return d && typeof d.locationId === 'string' && d.locationId.trim() === entryId ? [{ name: typeof r.name === 'string' ? r.name : '', data: d }] : [];
  });
  return { name: shops[0]?.name ?? '', lines: shops.flatMap((s) => shopStockLines(s.data)) };
}
