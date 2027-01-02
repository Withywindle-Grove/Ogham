// A character sells a thing at a shop of a town, or asks what the shop gives for it (#2263; docs/specs/town.md, TWN8; L6 to
// L8; the migration …_town_2263_sell.sql). Data and logic only: the pop-ups come in a thread of their own.
//   * The shop's read lists each thing that the character carries, with what 1, 2, 3 … of it bring, or with an Ask. Why it is
//     an Ask is never said: a thing with hidden facts is one of them, and its row is as any other's.
//   * A sale takes the thing and gives the coins in one step, or changes nothing. The database works the sum out again; another
//     one than the seller read, and a thing that is gone, are answers, not faults.
//   * An Ask goes to the GM, who names a price for all of it or says Not available, and can answer again until the player has.
//     The player takes the price (a sale as any other, by `ask`), or keeps the thing. The Undo of the sale opens the ask again.
//   * All of it is the character's own: another player reads nothing of it, and no change tells them that there is one.
import { defineCommand, fromError, isGm, isMember, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { LogNames, LogSentence } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import { SHOP_SELL } from './townRequestKinds.ts';
import { undone } from './townInn.ts';
import { askedIn, type ShopAskRef } from './townOrders.ts';
import { inBrackets, isRecord, notBought, soldIn, type Buyer } from './townShopBuy.ts';
import type { Coins } from './townShops.ts';

type Sent = Record<string, unknown>;
const records = (value: unknown): Sent[] => (Array.isArray(value) ? value.filter(isRecord) : []);
const text = (value: unknown): string => (typeof value === 'string' ? value : '');
const coins = (value: unknown): Coins | null => (isRecord(value) ? (value as Coins) : null);

/** A thing that the character carries, as the shop's Sell lists it. */
export interface SaleRow {
  lineId: string;
  name: string;
  /** How many they have. */
  count: number;
  /** What 1, 2, 3 … of it bring, up to 99; null in it: less than the setting's least coin. Null as a whole: an Ask. */
  prices: (Coins | null)[] | null;
}
/** What `count` of it bring; null: an Ask, or nothing (`bringsNothing`). */
export const salePrice = (row: Pick<SaleRow, 'prices'>, count: number): Coins | null => row.prices?.[count - 1] ?? null;
/** So few of it come to less than the setting's least coin: neither a sale nor an Ask. */
export const bringsNothing = (row: Pick<SaleRow, 'prices'>, count: number): boolean => row.prices !== null && salePrice(row, count) === null;

export type SaleAskState = 'waiting' | 'offer' | 'notAvailable';
interface SaleAskBase {
  id: string;
  /** What a step on it must name, so that nobody leaves an offer that they did not read. */
  version: number;
  actorId: string;
  lineId: string;
  /** What players call the thing. */
  name: string;
  count: number;
  state: SaleAskState;
  /** For all of it. Null until there is an offer. */
  price: Coins | null;
}
/** An ask to sell, as its player reads it. */
export interface SaleAsk extends SaleAskBase {
  /** The shop's row in the town's names. Null: the shop is closed to players since. */
  at: { key: string; shop: string } | null;
  /** The character stands where they can sell it. */
  here: boolean;
}
export interface GmSaleAsk extends SaleAskBase {
  at: { key: string; shop: string };
  townId: string;
  /** What the thing is, when players know it by its face alone; else null. */
  trueName: string | null;
  /** The shop's share of the thing's own price, for all of it, whatever made it an Ask; null: there is no such sum. */
  usualPrice: Coins | null;
}
export interface ShopSale {
  rows: SaleRow[];
  /** The character's open asks at this shop, the first asked first. */
  asks: SaleAsk[];
}

const readBase = (row: Sent): SaleAskBase => ({
  id: text(row.id), version: Number(row.version), actorId: text(row.actor_id), lineId: text(row.line), name: text(row.name), count: Number(row.count),
  state: row.state === 'offer' || row.state === 'notAvailable' ? row.state : 'waiting', price: coins(row.price),
});
const readAt = (row: Sent) => ({ key: text(row.key), shop: text(row.shop) });
/** The asks as private.shop_sales_read sends them. Pure. */
export const readSaleAsks = (sent: unknown): SaleAsk[] => records(sent).map((row) => ({ ...readBase(row), at: typeof row.key === 'string' ? readAt(row) : null, here: row.here === true }));
/** The asks to sell among those of the Scene's town, which sends both kinds (private.town_part_orders). Pure. */
export const saleAsksIn = (orders: readonly Sent[]): SaleAsk[] => readSaleAsks(orders.filter((row) => row.sale === true));

/** What the shop at `key` gives for what the reader's own character `who` carries. `shop` null: no such shop is open to them; null: it couldn't be read. */
export async function loadShopSale(db: Db, { campaignId, who, key, asPlayer }: { campaignId: string; who: string; key: string; asPlayer?: string }): Promise<{ shop: ShopSale | null } | null> {
  const { data, error } = await db.rpc('shop_sale_for_players', { campaign: campaignId, who, entry_key: key, ...(asPlayer ? { as_player: asPlayer } : {}) });
  if (error) return null;
  if (!isRecord(data)) return { shop: null };
  const rows = records(data.rows).map((row) => ({ lineId: text(row.line), name: text(row.name), count: Number(row.count), prices: Array.isArray(row.prices) ? row.prices.map(coins) : null }));
  return { shop: { rows, asks: readSaleAsks(data.asks) } };
}

/** Every open ask to sell, in every town, for the GM. Null for anyone else, or when it couldn't be read. */
export async function loadGmSaleAsks(db: Db, campaignId: string): Promise<GmSaleAsk[] | null> {
  const { data, error } = await db.rpc('shop_sales_for_gm', { campaign: campaignId });
  if (error || data === null) return null;
  return records(data).map((row) => ({ ...readBase(row), at: readAt(row), townId: text(row.town_id), trueName: typeof row.true_name === 'string' ? row.true_name : null, usualPrice: coins(row.usual) }));
}

/** An ask to sell as the GM's Scene has it among its requests: enough for a notice. */
export interface SaleAskNotice {
  id: string;
  actorId: string;
  name: string;
  count: number;
  shop: string;
}
/** Those that wait for the GM, the first asked first, out of the requests of a Scene as sent. Pure. */
export const waitingSaleAsks = (requests: readonly Sent[]): SaleAskNotice[] =>
  requests
    .filter((r) => r.kind === SHOP_SELL && r.status === 'waiting')
    .map(({ id, actor_id, prompt }) => {
      const said = isRecord(prompt) ? prompt : {};
      return { id: text(id), actorId: text(actor_id), name: text(said.name), count: Number(said.count), shop: text(said.shop) };
    })
    .reverse();

/** A thing sold at the shop's own price: `price` is for all `count` of it, as the seller read it. */
export interface Sale {
  seller: Buyer;
  /** The key of the shop, or of the place, in the town's names (`TownName.key`). */
  key: string;
  lineId: string;
  /** 1 to 99. */
  count: number;
  price: Coins;
}
/** A thing sold at the price that the GM named: `ask` is the ask's id. */
export interface OfferedSale {
  seller: Buyer;
  ask: string;
  price: Coins;
}
export type SaleOutcome =
  | { sold: true; purseId: string }
  /** `price`: what the shop gives for so many now; null: the GM names it now. */
  | { sold: false; why: 'price'; price: Coins | null; message: string }
  /** The thing is not there now, or not as it was offered. */
  | { sold: false; why: 'gone'; message: string };

const whose = (names: LogNames, named: Parameters<LogSentence>[1]['named'], who: unknown) => named(names.characters, who, 'a character');
const ownOrGm = (user: CurrentUser, { campaignId, ownerUserId }: { campaignId: string; ownerUserId: string | null }) => isGm(user, campaignId) || (isMember(user, campaignId) && ownerUserId === user.id);

export const sellInShop = defineCommand({
  name: 'shop.sell',
  // "You sold Tarred twine ×2 for Wren (2 herons)."
  describe: ({ events }, { by, names, named, counted }) => {
    const said = soldIn(events);
    return by(`sold ${said ? counted(said.name, said.count) : 'an item'} for ${whose(names, named, said?.who)}${inBrackets(said?.sum ?? {}, names)}`);
  },
  describeUndo: undone('shop.sell', 'undid selling an item'),
  // Its Undo takes the coins back and puts the thing back, in one step, while the purse is as the sale left it.
  undo: ['deletion'],
  log: 'simple',
  target: ({ seller }: Sale | OfferedSale) => seller,
  allowed: ownOrGm,
  wrote: (_input, done: SaleOutcome) => (done.sold ? { table: 'purses' as const, id: done.purseId } : null),
  run: async (db, _user, asked): Promise<CommandResult<SaleOutcome>> => {
    const { data, error } =
      'ask' in asked
        ? await db.rpc('sell_shop_offer', { ask: asked.ask, seen_price: asked.price })
        : await db.rpc('sell_in_town_shop', { campaign: asked.seller.campaignId, actor: asked.seller.id, entry_key: asked.key, line: asked.lineId, how_many: asked.count, seen_price: asked.price });
    if (!error) return ok({ sold: true, purseId: data });
    const why = notBought(error);
    if (why?.why === 'price') return ok({ sold: false, why: 'price', price: why.price, message: why.message });
    return why?.why === 'stock' ? ok({ sold: false, why: 'gone', message: why.message }) : fromError(error);
  },
});

/** A thing that a player asks the shop about. */
export type SaleAsking = Pick<Sale, 'seller' | 'key' | 'lineId' | 'count'>;
export const askSale = defineCommand({
  name: 'shop.askSale',
  // "You asked a shop to buy Bent hook from Wren."
  describe: ({ events }, { by, names, named, counted }) => {
    const { who, name, count } = askedIn(events);
    return by(`asked a shop to buy ${counted(name, count)} from ${whose(names, named, who)}`);
  },
  describeUndo: undone('shop.askSale', 'undid asking a shop to buy an item'),
  undo: ['making'],
  log: 'simple',
  target: ({ seller }: SaleAsking) => seller,
  allowed: (user: CurrentUser, seller: Buyer) => isMember(user, seller.campaignId) && seller.ownerUserId === user.id,
  wrote: (_input, id: string) => ({ table: 'requests' as const, id }),
  run: async (db, _user, { seller, key, lineId, count }): Promise<CommandResult<string>> => {
    const { data, error } = await db.rpc('ask_town_shop_to_buy', { campaign: seller.campaignId, actor: seller.id, entry_key: key, line: lineId, how_many: count });
    return error ? fromError(error) : ok(data);
  },
});

/** The GM's answer: a price for all of it, or null for Not available. */
export const answerSale = defineCommand({
  name: 'shop.answerSale',
  // "You offered to buy Bent hook from Wren (5 heron)."
  describe: ({ events }, { by, names, named, counted }) => {
    const { who, name, count, sum } = askedIn(events);
    const seller = whose(names, named, who);
    return by(sum ? `offered to buy ${counted(name, count)} from ${seller}${inBrackets(sum, names)}` : `told ${seller} that the shop does not buy ${counted(name, count)}`);
  },
  describeUndo: undone('shop.answerSale', 'undid an answer from a shop'),
  undo: [],
  log: 'simple',
  target: ({ ask }: { ask: ShopAskRef; price: Coins | null }) => ask,
  allowed: (user: CurrentUser, ask: ShopAskRef) => isGm(user, ask.campaignId),
  wrote: ({ ask }: { ask: ShopAskRef; price: Coins | null }) => ({ table: 'requests' as const, id: ask.id }),
  run: async (db, _user, { ask, price }: { ask: ShopAskRef; price: Coins | null }): Promise<CommandResult<null>> => {
    const { error } = await db.rpc('answer_shop_sale', { ask: ask.id, price, seen_version: ask.version });
    return error ? fromError(error) : ok(null);
  },
});

/** Keeps the thing: takes back an ask that waits, or leaves an offer or Not available. */
export const dropSale = defineCommand({
  name: 'shop.dropSale',
  // "You took back the ask to sell Bent hook for Wren."
  describe: ({ events }, { by, names, named, counted }) => {
    const { who, name, count, step } = askedIn(events);
    return by(`${step === 'takeBack' ? 'took back the ask to sell' : "left a shop's answer for"} ${counted(name, count)} for ${whose(names, named, who)}`);
  },
  describeUndo: undone('shop.dropSale', 'undid letting go of a sale at a shop'),
  undo: [],
  log: 'simple',
  target: ({ ask }: { ask: ShopAskRef }) => ask,
  allowed: ownOrGm,
  wrote: ({ ask }: { ask: ShopAskRef }) => ({ table: 'requests' as const, id: ask.id }),
  run: async (db, _user, { ask }: { ask: ShopAskRef }): Promise<CommandResult<null>> => {
    const { error } = await db.rpc('drop_shop_sale', { ask: ask.id, seen_version: ask.version });
    return error ? fromError(error) : ok(null);
  },
});

export const SHOP_SELL_COMMANDS = [sellInShop, askSale, answerSale, dropSale] as const;
