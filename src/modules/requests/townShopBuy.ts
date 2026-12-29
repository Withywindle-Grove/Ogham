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

export interface Purchase {
  buyer: Buyer;
  /** The shop's key in the town's names (`TownName.key`). */
  key: string;
  /** The row, as the buyer reads it (OpenShopTrade.id, OpenShopRow.make and ref). */
  trade: string;
  make: string;
  ref: string;
  /** 1 to 99. */
  count: number;
  /** The price of one, as the buyer read it. A row with no price has Ask in place of Buy. */
  price: Coins;
  /** Where it lands, as Add item puts it: in a container, or ready to use. */
  containerLineId?: string | null;
  equipped?: boolean;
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

/** What was bought, as the purchase wrote it on its lines (a price of 0 on a joined stack leaves none). */
const kept = (events: readonly LogEvent[]): { who: unknown; count: number; name: string; sum: Coins } | null => {
  for (const { reason } of events) {
    const { bought } = sentIn(reason);
    if (isRecord(bought) && typeof bought.name === 'string') return { who: bought.who, count: Number(bought.count), name: bought.name, sum: isRecord(bought.sum) ? (bought.sum as Coins) : {} };
  }
  return null;
};
/** The count that a purchase, or its Undo, moved on its line, and the line's item. */
const moved = (events: readonly LogEvent[]) => {
  const line = events.find((e) => e.targetTable === 'inventory_lines');
  return { line, row: line?.before?.name ? line.before : (line?.after ?? {}), count: Math.abs(Number(line?.after?.qty ?? 0) - Number(line?.before?.qty ?? 0)) };
};

/** "You bought Tarred twine ×2 for Wren (12 herons)." */
export const buySentence: LogSentence = ({ events }, { by, names, named, item, counted }) => {
  const said = kept(events);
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
  target: ({ buyer }: Purchase) => buyer,
  allowed: (user: CurrentUser, buyer: Buyer) => isGm(user, buyer.campaignId) || (isMember(user, buyer.campaignId) && buyer.ownerUserId === user.id),
  wrote: (_input, done: PurchaseOutcome) => (done.bought ? { table: 'inventory_lines' as const, id: done.lineId } : null),
  run: async (db, _user, { buyer, key, trade, make, ref, count, price, containerLineId, equipped }): Promise<CommandResult<PurchaseOutcome>> => {
    const { data, error } = await db.rpc('buy_in_town_shop', {
      campaign: buyer.campaignId, actor: buyer.id, entry_key: key, trade, make, ref, how_many: count, seen_price: price,
      ...(containerLineId ? { container: containerLineId } : {}), ...(equipped ? { equipped } : {}),
    });
    if (!error) return ok({ bought: true, lineId: data });
    const why = notBought(error);
    return why ? ok(why) : fromError(error);
  },
});
