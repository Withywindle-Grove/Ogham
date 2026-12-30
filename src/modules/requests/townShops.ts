// A shop in a town: its prices and its stock (#2257; docs/specs/town.md, TWN7; twn-20, twn-25, twn-27;
// supabase/migrations/20270102000100_town_2257_prices_and_stock.sql). Data and logic only: the screens come with their
// own tickets. A player reads a shop that is open to them by loadOpenShop, never by the GM's read (L6, L14).
//   * The database works every price and every stock answer out (private.town_shop); a device only shows what it is sent.
//   * What the GM sets stands until it is cleared: an item's price and stock, a make's eye, whether the shop buys used
//     items and the share it pays, an item added. The day does not matter: the old stock of the day (shopStock.ts) is
//     another record, and nothing of it is read.
//   * Every line is the GM's alone, and each command has its Undo.
import { defineCommand, fromError, isGm, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { Json } from '../../core/database.types.ts';
import type { LogSentence } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import { readShopAsks, type ShopAsk } from './townOrders.ts';

export type Coins = Record<string, number>;

/** One shop of one town: a merchant of the town's pack, or a common shop of the setting (a `buy` service). */
export interface TownShopRef {
  campaignId: string;
  /** The settlement's places row. */
  townId: string;
  /** `merchantShop(id)` or `commonShop(id)`. */
  shop: string;
}
export const merchantShop = (entryId: string): string => `shop:${entryId}`;
export const commonShop = (serviceId: string): string => `service:${serviceId}`;

/** A way a trade makes its goods, as the GM reads it. */
export interface TownShopMake {
  id: string;
  name: string;
  note: string;
  /** The condition for things that holds what the make does; '' when none. */
  conditionId: string;
  /** The GM opened its eye. A make starts closed. */
  shown: boolean;
}

/** One thing at a price: an item in a make ('' in a trade with none). */
export interface TownShopRow {
  itemId: string;
  name: string;
  make: string;
  note: string;
  /** The price in force; null is an Ask: the GM names it. */
  price: Coins | null;
  /** The pack's, with the make and the town's rule; null when that is an Ask. */
  usualPrice: Coins | null;
  /** The GM set the price. */
  priceSet: boolean;
  inStock: boolean;
  usualStock: boolean;
  /** The GM set the stock. */
  stockSet: boolean;
  /** False: the town's rule or its size keeps the thing away (Not sold). */
  sold: boolean;
  /** The availability as the pack writes it, for the row's words. */
  availability: unknown;
  /** The GM added it. */
  added: boolean;
  /** The item as the GM wrote it; null for one of the campaign's. */
  made: Record<string, unknown> | null;
}

export interface TownShopTrade {
  id: string;
  name: string;
  icon: string;
  specialWork: string;
  makes: TownShopMake[];
  rows: TownShopRow[];
}

export interface TownShop {
  name: string;
  /** The town's own rule on prices, in the book's words; '' when none. */
  rule: string;
  /** It buys used items. */
  buys: boolean;
  /** The share of the price it pays, in whole percent; null when nothing says. */
  share: number | null;
  usualShare: number | null;
  trades: TownShopTrade[];
}

type Sent = Record<string, unknown>;
const isRecord = (value: unknown): value is Sent => typeof value === 'object' && value !== null && !Array.isArray(value);
const records = (value: unknown): Sent[] => (Array.isArray(value) ? value.filter(isRecord) : []);
const text = (value: unknown): string => (typeof value === 'string' ? value : '');
const number = (value: unknown): number | null => (typeof value === 'number' ? value : null);
const coins = (value: unknown): Coins | null => (isRecord(value) ? (value as Coins) : null);

/** A shop as public.town_shop_for_gm sends it; null for none. Pure. */
export function readTownShop(sent: unknown): TownShop | null {
  if (!isRecord(sent)) return null;
  return {
    name: text(sent.name),
    rule: text(sent.rule),
    buys: sent.buys === true,
    share: number(sent.share),
    usualShare: number(sent.share_usual),
    trades: records(sent.trades).map((trade) => ({
      id: text(trade.id),
      name: text(trade.name),
      icon: text(trade.icon),
      specialWork: text(trade.special_work),
      makes: records(trade.makes).map((make) => ({ id: text(make.id), name: text(make.name), note: text(make.note), conditionId: text(make.condition_id), shown: make.shown === true })),
      rows: records(trade.rows).map((row) => ({
        itemId: text(row.item),
        name: text(row.name),
        make: text(row.make),
        note: text(row.note),
        price: coins(row.price),
        usualPrice: coins(row.price_usual),
        priceSet: row.price_set === true,
        inStock: row.in_stock === true,
        usualStock: row.stock_usual === true,
        stockSet: row.stock_set === true,
        sold: row.sold === true,
        availability: row.availability ?? null,
        added: row.added === true,
        made: isRecord(row.made) ? row.made : null,
      })),
    })),
  };
}

/** A shop as its GM reads it. `shop` null: the town has no such shop. The whole null: it couldn't be read. */
export async function loadTownShop(db: Db, { campaignId, townId, shop }: TownShopRef): Promise<{ shop: TownShop | null } | null> {
  const { data, error } = await db.rpc('town_shop_for_gm', { campaign: campaignId, town: townId, shop });
  return error ? null : { shop: readTownShop(data) };
}

/** One thing at a price, as a player reads it. */
export interface OpenShopRow {
  /** How the row is named back to the database. For a thing that players know by its face it tells nothing. */
  ref: string;
  name: string;
  make: string;
  note: string;
  /** Null is an Ask. */
  price: Coins | null;
  inStock: boolean;
}

export interface OpenShopTrade {
  id: string;
  name: string;
  icon: string;
  specialWork: string;
  /** The open ones alone. */
  makes: Omit<TownShopMake, 'shown'>[];
  rows: OpenShopRow[];
}

/** A shop as a player reads it: what is open, and never that anything is not. */
export interface OpenShop {
  /** The name of the place, or of the common shop, as the town's lists have it. */
  name: string;
  rule: string;
  buys: boolean;
  trades: OpenShopTrade[];
  /** What the character asked for, was offered or ordered here (#2261). */
  orders: ShopAsk[];
}

/** A shop as public.town_shop_for_players sends it; null for none. Pure. */
export function readOpenShop(sent: unknown): OpenShop | null {
  if (!isRecord(sent)) return null;
  return {
    name: text(sent.name),
    rule: text(sent.rule),
    buys: sent.buys === true,
    trades: records(sent.trades).map((trade) => ({
      id: text(trade.id),
      name: text(trade.name),
      icon: text(trade.icon),
      specialWork: text(trade.special_work),
      makes: records(trade.makes).map((make) => ({ id: text(make.id), name: text(make.name), note: text(make.note), conditionId: text(make.condition_id) })),
      rows: records(trade.rows).map((row) => ({ ref: text(row.ref), name: text(row.name), make: text(row.make), note: text(row.note), price: coins(row.price), inStock: row.in_stock === true })),
    })),
    orders: readShopAsks(sent.orders),
  };
}

/**
 * A shop that is open to the character `who` in the town they are in, as their player reads it. `key`: its row in the
 * town's names (TownName.key). `shop` null: there is nothing to read, and the answer never says why. The whole null: it couldn't be read. `asPlayer`:
 * the GM's view as that character's player.
 */
export async function loadOpenShop(db: Db, { campaignId, who, key }: { campaignId: string; who: string; key: string }, asPlayer?: string): Promise<{ shop: OpenShop | null } | null> {
  const { data, error } = await db.rpc('town_shop_for_players', { campaign: campaignId, who, entry_key: key, ...(asPlayer ? { as_player: asPlayer } : {}) });
  return error ? null : { shop: readOpenShop(data) };
}

const gmOnly = (user: CurrentUser, target: { campaignId: string }) => isGm(user, target.campaignId);
const target = (input: TownShopRef) => ({ campaignId: input.campaignId });
/** The mark's row, which the toast's Undo is on; null when nothing was set and nothing had to be cleared. */
const markOf = (data: unknown): string | null => (isRecord(data) && typeof data.id === 'string' ? data.id : null);
const wrote = (_input: unknown, id: string | null) => (id ? { table: 'town_shop_marks' as const, id } : null);

/** What a line's change left: undefined when the line holds no value. */
const leftBy: (entry: Parameters<LogSentence>[0]) => unknown = (entry) => entry.main.after?.value;

type Asked = { what: 'stock' | 'price' | 'shown' | 'buys' | 'share' | 'fee'; value: Json; trade?: string; make?: string; item?: string };
export async function setInTownShop(db: Db, input: TownShopRef, { what, value, ...where }: Asked): Promise<CommandResult<string | null>> {
  const { data, error } = await db.rpc('set_in_town_shop', { campaign: input.campaignId, town: input.townId, shop: input.shop, what, value, ...where });
  return error ? fromError(error) : ok(markOf(data));
}

/** One row of a shop: an item in a trade, in a make ('' in a trade with none). */
export interface TownShopRowRef extends TownShopRef {
  trade: string;
  make: string;
  itemId: string;
}
const rowIn = ({ trade, make, itemId }: TownShopRowRef) => ({ trade, make, item: itemId });

/** The stock switch of one row; null puts the usual stock back. */
export const setShopStock = defineCommand({
  name: 'shop.setStock',
  describe: (entry, { by }) => by(leftBy(entry) === true ? 'put an item in stock at a shop' : leftBy(entry) === false ? 'took an item out of stock at a shop' : 'put an item back to its usual stock at a shop'),
  undo: ['making'],
  log: 'simple',
  target,
  allowed: gmOnly,
  wrote,
  run: (db, _user, input: TownShopRowRef & { inStock: boolean | null }) => setInTownShop(db, input, { what: 'stock', value: input.inStock, ...rowIn(input) }),
});

/** The GM's own price for one row, in whole coins of the setting; null clears it. */
export const setShopPrice = defineCommand({
  name: 'shop.setPrice',
  describe: (entry, { by }) => by(leftBy(entry) ? 'set a price at a shop' : 'put a price at a shop back to the usual one'),
  undo: ['making'],
  log: 'simple',
  target,
  allowed: gmOnly,
  wrote,
  run: (db, _user, input: TownShopRowRef & { price: Coins | null }) => setInTownShop(db, input, { what: 'price', value: input.price, ...rowIn(input) }),
});

/** A make's eye: open, players at the counter read the make and its things; closed, they never learn of it. */
export const showShopMake = defineCommand({
  name: 'shop.showMake',
  describe: (entry, { by }) => by(leftBy(entry) === true ? 'showed players a make at a shop' : 'hid a make at a shop from players'),
  undo: ['making'],
  log: 'verbose',
  target,
  allowed: gmOnly,
  wrote,
  run: (db, _user, input: TownShopRef & { trade: string; make: string; shown: boolean }) => setInTownShop(db, input, { what: 'shown', value: input.shown, trade: input.trade, make: input.make }),
});

/** What a shop does with used items: the switch, or the share of the price it pays (whole percent; null clears it). */
export type ShopBuying = { buys: boolean } | { share: number | null };
export const setShopBuying = defineCommand({
  name: 'shop.setBuying',
  describe: (entry, { by }) => {
    const left = leftBy(entry);
    if (typeof left === 'boolean') return by(left ? 'let a shop buy used items' : 'stopped a shop buying used items');
    return by(typeof left === 'number' ? `set the share a shop pays for used items to ${left}%` : 'put the share a shop pays for used items back to the usual one');
  },
  undo: ['making'],
  log: 'simple',
  target,
  allowed: gmOnly,
  wrote,
  run: (db, _user, input: TownShopRef & { set: ShopBuying }) => setInTownShop(db, input, 'buys' in input.set ? { what: 'buys', value: input.set.buys } : { what: 'share', value: input.set.share }),
});

/** An item more in a trade, in stock from now on: one of the campaign's by its id, or one the GM writes (makeItem.ts). */
export type ShopAddition = { itemId: string } | { made: { name: string } & Record<string, unknown> };
export const addShopItem = defineCommand({
  name: 'shop.addItem',
  describe: (entry, { by }) => {
    const left = leftBy(entry);
    return by(`added ${isRecord(left) && text(left.name) ? text(left.name) : 'an item'} to a shop`);
  },
  undo: ['making'],
  log: 'simple',
  target,
  allowed: gmOnly,
  wrote,
  run: async (db, _user, input: TownShopRef & { trade: string; make: string; add: ShopAddition }): Promise<CommandResult<string | null>> => {
    const added = 'made' in input.add ? { made: input.add.made as Json } : { item: input.add.itemId };
    const { data, error } = await db.rpc('add_to_town_shop', { campaign: input.campaignId, town: input.townId, shop: input.shop, trade: input.trade, make: input.make, ...added });
    return error ? fromError(error) : ok(markOf(data));
  },
});

export const TOWN_SHOP_COMMANDS = [setShopStock, setShopPrice, showShopMake, setShopBuying, addShopItem] as const;
