// A character buys a thing in a shop of a town (#2259; docs/specs/town.md, TWN7 and TWN8; L7, L8 and L15;
// supabase/migrations/20270102000480_town_2259_buy.sql). Data and logic only: the screen comes in its own thread.
//   * The database works the price and the stock out again and pays with any coins the character has, with change. It
//     takes the coins and puts the thing in the pack in one step, or changes nothing.
//   * A price or a stock that is another than the buyer saw, and too little coin, are answers, not faults: the screen
//     says which one, and reads the shop again.
//   * A purchase is the buyer's and the GM's to read. It changes nothing of the shop.
import { defineCommand, fromError, isGm, isMember, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { LogEvent, LogNames, LogSentence } from '../../core/events.ts';
import type { Coins } from './townShops.ts';

/** The database's codes for the three answers in which nothing was bought. */
export const TOO_LITTLE_COIN = 'GR425';
export const OTHER_PRICE = 'GR426';
export const OUT_OF_STOCK = 'GR427';

/** Who buys: their id, campaign and player. */
export interface Buyer {
  id: string;
  campaignId: string;
  ownerUserId: string | null;
}

/** What any purchase says: who buys, where, how many, the price of one as read, and where the thing lands. */
interface PurchaseBase {
  buyer: Buyer;
  /** The key of the shop, or of the place, in the town's names (`TownName.key`). */
  key: string;
  /** 1 to 99. */
  count: number;
  /** The price of one, as the buyer read it. A row with no price has Ask in place of Buy. */
  price: Coins;
  /** Where it lands, as Add item puts it: in a container, or ready to use. */
  containerLineId?: string | null;
  equipped?: boolean;
}

/** A purchase from a shop's lists. */
export interface Purchase extends PurchaseBase {
  /** The row, as the buyer reads it (OpenShopTrade.id, OpenShopRow.make and ref). */
  trade: string;
  make: string;
  ref: string;
}
/** A purchase of a line of a merchant's services that sells a thing (#2264): `service` is the line's ref (ServiceRow.ref). */
export interface ServicePurchase extends PurchaseBase {
  service: string;
}

/** A purchase of an offer or an order (#2261, townOrders.ts): `ask` is its id, and the price is the agreed one, for all of it. */
export interface AskPurchase extends Pick<PurchaseBase, 'buyer' | 'price' | 'containerLineId' | 'equipped'> {
  ask: string;
}

/** The same for a line of a merchant's services that sells a thing (#2680, townServiceAsks.ts). */
export interface ServiceAskPurchase extends Omit<AskPurchase, 'ask'> {
  serviceAsk: string;
}

export type PurchaseOutcome = { bought: true; lineId: string } | NotBought;
export type NotBought =
  /** `price`: the price of one now; null: the GM names it now. */
  | { bought: false; why: 'price'; price: Coins | null; message: string }
  | { bought: false; why: 'stock'; message: string }
  /** `missing`: what is short, in whole coins of the setting. */
  | { bought: false; why: 'coins'; missing: Coins; message: string };

type Sent = Record<string, unknown>;
export const isRecord = (value: unknown): value is Sent => typeof value === 'object' && value !== null && !Array.isArray(value);
export const sentIn = (words: unknown): Sent => {
  try {
    const read: unknown = typeof words === 'string' ? JSON.parse(words) : null;
    return isRecord(read) ? read : {};
  } catch {
    return {};
  }
};

/** The answer to a purchase in which nothing was bought; null for any other fault. */
export function notBought({ code, message, details }: { code?: string; message: string; details?: string }): NotBought | null {
  const told = sentIn(details);
  if (code === OUT_OF_STOCK) return { bought: false, why: 'stock', message };
  if (code === OTHER_PRICE) return { bought: false, why: 'price', price: isRecord(told.price) ? (told.price as Coins) : null, message };
  if (code === TOO_LITTLE_COIN) return { bought: false, why: 'coins', missing: isRecord(told.missing) ? (told.missing as Coins) : {}, message };
  return null;
}
/** " (4 bit, 2 heron)", or nothing for a sum of 0. */
export const inBrackets = (sum: Coins, names: LogNames): string => {
  const said = Object.entries(sum).filter(([, n]) => Number(n) > 0).sort(([a], [b]) => (a < b ? -1 : 1)).map(([coin, n]) => names.coinAmount?.(coin, Number(n)) ?? `${Number(n)} ${coin}`);
  return said.length > 0 ? ` (${said.join(', ')})` : '';
};

/** What a trade wrote of itself on its lines. */
export interface Said {
  who: unknown;
  count: number;
  name: string;
  sum: Coins;
}
const saidIn = (events: readonly LogEvent[], keys: readonly string[]): Said | null => {
  for (const { reason } of events) {
    const told = sentIn(reason);
    for (const key of keys) {
      const said = told[key];
      if (isRecord(said) && typeof said.name === 'string') return { who: said.who, count: Number(said.count), name: said.name, sum: isRecord(said.sum) ? (said.sum as Coins) : {} };
    }
  }
  return null;
};
/** What was paid for, as private.pay_service wrote it (a price of 0 leaves no line). */
export const paidIn = (events: readonly LogEvent[]): Said | null => saidIn(events, ['paid']);
/** What was sold, as private.do_sale wrote it (#2263). */
export const soldIn = (events: readonly LogEvent[]): Said | null => saidIn(events, ['sold']);
/** The count that a purchase, or its Undo, moved on its line, and the line's item. */
const moved = (events: readonly LogEvent[]) => {
  const line = events.find((e) => e.targetTable === 'inventory_lines');
  return { line, row: line?.before?.name ? line.before : (line?.after ?? {}), count: Math.abs(Number(line?.after?.qty ?? 0) - Number(line?.before?.qty ?? 0)) };
};

/** "You bought Tarred twine ×2 for Wren (12 herons)." */
export const buySentence: LogSentence = ({ events }, { by, names, named, item, counted }) => {
  // A shop's own purchase writes `bought`, a line of a merchant's services `paid`.
  const said = saidIn(events, ['bought', 'paid']);
  const { line, row, count } = moved(events);
  const place = typeof line?.targetId === 'string' ? names.itemPlaces?.get(line.targetId) : undefined;
  const who = named(names.characters, said?.who ?? row.actor_id ?? place?.actor_id, 'a character');
  const what = said ? counted(said.name, said.count) : counted(item(row, line?.targetId), count);
  return by(`bought ${what} for ${who}${inBrackets(said?.sum ?? {}, names)}`);
};

/** "You undid buying Tarred twine ×2." */
const undoneSentence: LogSentence = ({ events }, { by, names, item, counted }) => {
  if (!events.some((e) => names.eventTypes?.get(e.revertsEventId ?? '') === 'shop.buy')) return null;
  const { line, row, count } = moved(events);
  return line ? by(`undid buying ${counted(item(row, line.targetId), count)}`) : null;
};

export const buyInShop = defineCommand({
  name: 'shop.buy',
  describe: buySentence,
  describeUndo: undoneSentence,
  // Its Undo gives the coins back and takes the thing out, in one step, while the thing is as it came.
  undo: ['making'],
  log: 'simple',
  target: ({ buyer }: Purchase | ServicePurchase | AskPurchase | ServiceAskPurchase) => buyer,
  allowed: (user: CurrentUser, buyer: Buyer) => isGm(user, buyer.campaignId) || (isMember(user, buyer.campaignId) && buyer.ownerUserId === user.id),
  wrote: (_input, done: PurchaseOutcome) => (done.bought ? { table: 'inventory_lines' as const, id: done.lineId } : null),
  run: async (db, _user, asked): Promise<CommandResult<PurchaseOutcome>> => {
    const { buyer, price, containerLineId, equipped } = asked;
    const paid = { seen_price: price, ...(containerLineId ? { container: containerLineId } : {}), ...(equipped ? { equipped } : {}) };
    const at = { ...paid, campaign: buyer.campaignId, actor: buyer.id };
    const { data, error } =
      'ask' in asked
        ? await db.rpc('buy_shop_ask', { ...paid, ask: asked.ask })
        : 'serviceAsk' in asked
          ? await db.rpc('buy_service_ask', { ...paid, ask: asked.serviceAsk })
          : 'service' in asked
            ? await db.rpc('buy_service_thing', { ...at, entry_key: asked.key, how_many: asked.count, ref: asked.service })
            : await db.rpc('buy_in_town_shop', { ...at, entry_key: asked.key, how_many: asked.count, trade: asked.trade, make: asked.make, ref: asked.ref });
    if (!error) return ok({ bought: true, lineId: data });
    const why = notBought(error);
    return why ? ok(why) : fromError(error);
  },
});
