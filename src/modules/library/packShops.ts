// A pack's shops (dec-3, town row W9; the lead's rulings sh-1, sh-2, 2026-11-15). The importer keeps each shop as the pack
// wrote it (a `shop` entry); this is the ONE place a stock line's item is read as an item id. A line names an item of its
// own pack by `itemId`, and one of another pack as `<pack>:<item id>` (its `itemRef`; 07 §6); the app keys things by the
// bare item id (the library entry's `pack_entry_id`, as public.shop_stock and shop_stock_in do), so the prefix is dropped
// here and nowhere else. Each line's own price and availability are passed through as written.
// A merchant's town fields (#2242; docs/specs/town.md, TWN1; 07 §6) are read here too: its `trades` (what it sells, and
// the makes it sells it in), what it `buys`, its service lines, and any price of a town. Nothing is worked out here: the
// database does the sum of a price (TWN7).
import { priceText, priceWords, type Denomination } from '../inventory/coinWords.ts';
import { plainTrimmed as text } from './linkMarks.ts';

/** One line of a shop's stock, its item as the bare id. */
export interface ShopStockLine {
  itemId: string;
  price: unknown;
  availability: unknown;
}

/** The bare item id of a stock line's `itemRef`: everything after the first ':', or the whole ref when it has none. */
export function stockItemId(ref: string): string {
  const at = ref.indexOf(':');
  return (at < 0 ? ref : ref.slice(at + 1)).trim();
}

/** The item a stock line names: the field that names it, its bare id, and the pack its `itemRef` names (none: its own). */
export interface StockItem {
  field: 'itemRef' | 'itemId';
  id: string;
  pack?: string;
}

/** A stock line's item: its `itemRef`, else its `itemId` (#2063); null when neither names one. */
export function stockItemOf(line: unknown): StockItem | null {
  if (!line || typeof line !== 'object') return null;
  const { itemRef, itemId } = line as Record<string, unknown>;
  const ref = typeof itemRef === 'string' ? itemRef.trim() : '';
  const named = stockItemId(ref);
  if (named) return { field: 'itemRef', id: named, ...(ref.includes(':') ? { pack: ref.slice(0, ref.indexOf(':')).trim() } : {}) };
  const own = typeof itemId === 'string' ? itemId.trim() : '';
  return own ? { field: 'itemId', id: own } : null;
}

/** A shop entry's stock, in the pack's order; a line that names no item is left out. */
export function shopStockLines(data: Record<string, unknown>): ShopStockLine[] {
  const stock = Array.isArray(data.stock) ? data.stock : [];
  return stock.flatMap((line) => {
    const item = stockItemOf(line);
    return item ? [{ itemId: item.id, price: line.price, availability: line.availability }] : [];
  });
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const records = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter(isRecord) : []);
const whole = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;
/** A list of words, each trimmed and once, the blank ones left out; null when it is no list. */
const wordList = (v: unknown): string[] | null => (Array.isArray(v) ? [...new Set(v.map(text).filter(Boolean))] : null);
/** A list of items by their bare ids; null when it is no list. */
const itemList = (v: unknown): string[] | null => wordList(v)?.map(stockItemId).filter(Boolean) ?? null;
/** An entry's own id, else its name in small letters, so a line with no id still has one that holds. */
const idOf = (entry: Record<string, unknown>): string => text(entry.id) || text(entry.name).toLowerCase();

/** A price in a town: coins of the setting, or words that the GM has to answer (the row shows Ask). */
export type TownPrice = { coins: Record<string, number> } | { ask: string };

/** The setting's coins as a price is read by: their keys alone, or the coins whole, whose names an Ask then says (#571). */
export type TownCoins = ReadonlySet<string> | readonly Denomination[];

/** Coins as words: in the setting's names where they are given and each amount is whole ("5 herons"), else as the pack wrote them. */
const coinsSaid = (value: unknown, coins: TownCoins): string =>
  (!('has' in coins) && isRecord(value) && Object.values(value).every(whole) && priceWords(coins, value)) || priceText(value);

/**
 * A price as a pack writes it. Coins that the setting names, in whole numbers, are a price, 0 included; anything else is
 * Ask, with what the pack says: words, a coin the setting does not name, or a lower and an upper end (`{ from, to }`).
 */
export function readTownPrice(value: unknown, coins: TownCoins): TownPrice {
  const named = (key: string) => ('has' in coins ? coins.has(key) : coins.some((coin) => coin.key === key));
  if (typeof value === 'string') return { ask: text(value) };
  if (!isRecord(value)) return { ask: '' };
  if ('from' in value || 'to' in value) {
    const [from, to] = [value.from, value.to].map((end) => text(end) || coinsSaid(end, coins));
    return { ask: from && to ? `${from} to ${to}` : from ? `from ${from}` : to ? `up to ${to}` : '' };
  }
  const parts = Object.entries(value);
  return parts.length > 0 && parts.every(([coin, amount]) => named(coin) && whole(amount)) ? { coins: value as Record<string, number> } : { ask: coinsSaid(value, coins) };
}

/** What a service line costs and works on: a merchant's line, or a common service of the setting. */
export interface ServiceTerms {
  /** Its price; null when it gives none and names an item, whose own price it then has. */
  price: TownPrice | null;
  /** The price's unit in words ("a night"); '' when none. */
  per: string;
  /** It works on a thing the player hands over. */
  onItem: boolean;
  /** The item of the setting that holds its price and words, when the line names one. */
  item: StockItem | null;
  /** At an inn (#2269): the line is a room, or food and more; null when it does not say, which reads as food and more. */
  innList: 'lodging' | 'food' | null;
  /** A room's beds; null when the line gives none. */
  sleeps: number | null;
}

/** A service line's terms. */
export function serviceTermsOf(line: Record<string, unknown>, coins: ReadonlySet<string>): ServiceTerms {
  const item = stockItemOf(line);
  return {
    price: line.price === undefined && item ? null : readTownPrice(line.price, coins), per: text(line.per), onItem: line.onItem === true, item,
    innList: (['lodging', 'food'] as const).find((list) => list === text(line.innList)) ?? null,
    sleeps: whole(line.sleeps) && line.sleeps > 0 ? line.sleeps : null,
  };
}

/** One line of a merchant's `services`. `special`: it starts hidden from players, with an eye of its own. */
export interface ShopService extends ServiceTerms {
  id: string;
  name: string;
  note: string;
  special: boolean;
}

/** A merchant's service lines, in the pack's order; one with no name is left out. */
export const shopServices = (data: Record<string, unknown>, coins: ReadonlySet<string>): ShopService[] =>
  records(data.services).flatMap((line) => (text(line.name) ? [{ id: idOf(line), name: text(line.name), note: text(line.note), special: line.special === true, ...serviceTermsOf(line, coins) }] : []));

/** One thing a trade sells. */
export interface TradeGood {
  itemId: string;
  /** The merchant's own price; null: the item's price. */
  price: TownPrice | null;
  /** The line's own availability, over the item's (as a stock line's). */
  availability: unknown;
  /** Usually in stock, or not; null: the pack does not say. */
  inStock: boolean | null;
  note: string;
}

/** A way a trade makes its goods: plain, of another metal, engraved. */
export interface TradeMake {
  id: string;
  name: string;
  note: string;
  /** The condition for things that holds what the make does (07, Damaged items); '' when none. */
  conditionId: string;
  /** What it costs: a share of the item's price in whole percent, or a price of its own; null: the item's price. */
  cost: { factor: number } | TownPrice | null;
  /** The trade's items that come in this make; null: all of them. */
  items: string[] | null;
  /** Usually in stock: all of them, none, or the items named; null: as each of the trade's goods says. */
  inStock: boolean | string[] | null;
}

/** One trade of a merchant: one action tile, one table of goods. */
export interface ShopTrade {
  id: string;
  name: string;
  /** An icon of the app's set, as the pack names it; '' when none. */
  icon: string;
  goods: TradeGood[];
  /** Its makes in the pack's order; with any, each thing is sold in a make, the plain one too. */
  makes: TradeMake[];
  /** The book's line on the time for special work; '' when none. */
  specialWork: string;
}

/** The trade of a merchant that names none. */
const GOODS = { id: 'goods', name: 'Goods', icon: '', makes: [], specialWork: '' };

const goodsOf = (lines: unknown, coins: TownCoins): TradeGood[] =>
  records(lines).flatMap((line) => {
    const item = stockItemOf(line);
    return item ? [{ itemId: item.id, price: line.price === undefined ? null : readTownPrice(line.price, coins), availability: line.availability, inStock: typeof line.inStock === 'boolean' ? line.inStock : null, note: text(line.note) }] : [];
  });

/** A make's cost: its own `price`, else its `factor`; a factor that is no whole percentage is Ask, never the plain price. */
function costOf(make: Record<string, unknown>, coins: TownCoins): TradeMake['cost'] {
  if (make.price !== undefined) return readTownPrice(make.price, coins);
  if (make.factor === undefined) return null;
  return whole(make.factor) ? { factor: make.factor } : { ask: '' };
}

const makesOf = (list: unknown, coins: TownCoins): TradeMake[] =>
  records(list).flatMap((make) =>
    text(make.name)
      ? [{ id: idOf(make), name: text(make.name), note: text(make.note), conditionId: text(make.conditionId), cost: costOf(make, coins), items: itemList(make.items), inStock: typeof make.inStock === 'boolean' ? make.inStock : itemList(make.inStock) }]
      : [],
  );

/** A merchant's trades, in the pack's order; with none, its stock lines as one trade, "Goods" (TWN1). */
export function shopTrades(data: Record<string, unknown>, coins: TownCoins): ShopTrade[] {
  const trades = records(data.trades).flatMap((trade): ShopTrade[] =>
    text(trade.name) ? [{ id: idOf(trade), name: text(trade.name), icon: text(trade.icon), goods: goodsOf(trade.goods, coins), makes: makesOf(trade.makes, coins), specialWork: text(trade.specialWork) }] : [],
  );
  return trades.length > 0 ? trades : [{ ...GOODS, goods: goodsOf(data.stock, coins) }];
}

/** What a merchant buys. */
export interface ShopBuys {
  /** False: it buys nothing. */
  buys: boolean;
  /** The kinds of item (`items[].category`) and the items it buys; both null: anything with a price. */
  kinds: string[] | null;
  items: string[] | null;
  /** The share of the price it pays, in whole percent; null: the setting's own (`settlement.salePrice`). */
  share: number | null;
  /** What the book says of it; '' when nothing. */
  text: string;
}

/** A merchant's `buys`: `false`, `{ kinds?, items?, share?, text? }`, or words alone, which limit nothing. */
export function shopBuys(data: Record<string, unknown>): ShopBuys {
  const { kinds, items, share, text: words } = isRecord(data.buys) ? data.buys : { text: data.buys };
  return { buys: data.buys !== false, kinds: wordList(kinds), items: itemList(items), share: whole(share) ? share : null, text: text(words) };
}
