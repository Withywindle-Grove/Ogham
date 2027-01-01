// Coins that a character stores at a town's money changer (#2268; docs/specs/town.md, TWN10, "Stored", "Deposit" and
// "Withdraw"; L9; twn-42, twn-49, twn-68, twn-77; the migration …_town_2268_stored_coins.sql). Data and logic only: the
// screens come in a thread of their own.
//   * Each deposit is a row of its own with its own day. It belongs to one character in one town, is in no purse and
//     weighs nothing. The oldest coins leave first.
//   * The fee is due on those of the coins taken out that are not free yet. `storedFee` and `storedGet` are the one rule
//     for it; the database holds the same (private.stored_fee, private.stored_get), and src/testing/storedCoinsCases.ts
//     holds both to one table of cases.
//   * With no fee due the coins move at the player's tap. With one, the player asks: the GM reads the request, may change
//     the fee, and confirms. The coins move then. One request waits at a time for a character in a town.
//   * The database works each sum out again. A sum other than the person read, and more coins than there are, are answers,
//     not faults: no coin moved, and the screen says which one.
//   * All of it is the character's own: their player and the GM read it, nobody else (L9).
import { defineCommand, fromError, isGm, isMember, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { LogEvent, LogSentence } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import { SHORT_CODE, TOO_MUCH_CODE } from '../inventory/purse.ts';
import { coinsOf, coinsWorth, leastOf, PLACES, roundUp, type Worths } from './moneyChanger.ts';
import { undone } from './townInn.ts';
import { inBrackets, isRecord, OTHER_PRICE, sentIn, type Buyer } from './townShopBuy.ts';
import type { Coins } from './townShops.ts';

/** What the pack takes for coins that are not free yet: a share in percent, or an amount, due once each time; null: none. */
export type StoredFee = { share: number } | { coins: Coins } | null;

/** One deposit, with what is still there of it. */
export interface StoredDeposit {
  count: number;
  /** When it was stored, and when the day starts from which it is free, in the clock's seconds; null: never. */
  since: number;
  freeAt: number | null;
  free: boolean;
}
/** Coins that wait for the GM to be taken out. */
export interface StoredRequest {
  id: string;
  coin: string;
  count: number;
  /** The fee and what comes, as they are now; null: the coins there no longer cover it, or no coins make the rest. */
  sum: { fee: Coins; get: Coins } | null;
}
/** What one character has stored in one town: by coin, the oldest deposit first. A coin with none there is left out. */
export interface Stored {
  coins: Record<string, StoredDeposit[]>;
  request: StoredRequest | null;
}
/** The store as a pop-up opens on it. */
export interface CoinStore extends Stored {
  fee: StoredFee;
  worths: Worths;
}
export interface GmStored extends Stored {
  townId: string;
  actorId: string;
}
/** Every store in the campaign, for the GM. `open`: the setting has a stored place now. */
export interface GmCoinStores {
  open: boolean;
  fee: StoredFee;
  worths: Worths;
  held: GmStored[];
}

const worthOf = (worths: Worths, sum: Coins): bigint => Object.entries(sum).reduce((all, [coin, n]) => all + BigInt(worths[coin] ?? 0) * BigInt(n), 0n);

/** The fee on `owing` coins that are not free yet, in coins no dearer than theirs; {} for none. Never more than they are worth. Pure. */
export function storedFee(worths: Worths, coin: string, owing: number, fee: StoredFee): Coins {
  const base = worthOf(worths, { [coin]: owing });
  if (base === 0n || !fee) return {};
  const coins = coinsOf(worths);
  const [leastCoin, least] = leastOf(coins);
  const asked = 'share' in fee ? roundUp(base * BigInt(Math.round(fee.share * PLACES)), BigInt(100 * PLACES) * least) * least : worthOf(worths, fee.coins);
  if ('coins' in fee && asked <= base) return fee.coins;
  const due = asked < base ? asked : base;
  return coinsWorth(coins, due, coin) ?? { [leastCoin]: Number(due / least) };
}
/** What `count` coins come to once this fee is taken out of them. `much`: the fee is more than they are; `rest`: no coins make it. Pure. */
export function storedGet(worths: Worths, coin: string, count: number, fee: Coins): { get: Coins } | { no: 'much' | 'rest' } {
  const left = worthOf(worths, { [coin]: count }) - worthOf(worths, fee);
  if (left < 0n) return { no: 'much' };
  const get = coinsWorth(coinsOf(worths), left, coin);
  return get ? { get } : { no: 'rest' };
}
/** The lines of a withdrawal: the fee ({}: none is due, and the coins move at the tap) and what comes. Pure. */
export function takeOutSum({ worths, fee, coins }: Pick<CoinStore, 'worths' | 'fee' | 'coins'>, coin: string, count: number): { fee: Coins; get: Coins } | { no: 'coins' | 'rest' } {
  let [left, owing] = [count, 0];
  for (const deposit of coins[coin] ?? []) {
    const taken = Math.min(left, deposit.count);
    left -= taken;
    if (!deposit.free) owing += taken;
  }
  if (left > 0) return { no: 'coins' };
  const due = storedFee(worths, coin, owing, fee);
  const said = storedGet(worths, coin, count, due);
  return 'no' in said ? { no: 'rest' } : { fee: due, get: said.get };
}

type Sent = Record<string, unknown>;
const coinsIn = (value: unknown): Coins => (isRecord(value) ? (value as Coins) : {});
const readFee = (value: unknown): StoredFee => (!isRecord(value) ? null : typeof value.share === 'number' ? { share: value.share } : isRecord(value.coins) ? { coins: value.coins as Coins } : null);
const readStored = (sent: Sent): Stored => {
  const { request } = sent;
  return {
    coins: Object.fromEntries(
      Object.entries(coinsIn(sent.coins) as Record<string, unknown>).map(([coin, rows]) => [
        coin,
        (rows as Sent[]).map((row) => ({ count: Number(row.count), since: Number(row.since), freeAt: typeof row.free_at === 'number' ? row.free_at : null, free: row.free === true })),
      ]),
    ),
    request: isRecord(request) ? { id: String(request.id), coin: String(request.coin), count: Number(request.count), sum: isRecord(request.get) ? { fee: coinsIn(request.fee), get: coinsIn(request.get) } : null } : null,
  };
};

/**
 * What the character `who` has stored in the town where they are now. `key`: the money changer's row in the town's names
 * (TownName.key). `store` null: no coins are stored there, and the answer never says why. The whole null: it couldn't be
 * read. `asPlayer`: the GM's view as that character's player.
 */
export async function loadStoredCoins(db: Db, { campaignId, who, key }: { campaignId: string; who: string; key: string }, asPlayer?: string): Promise<{ store: CoinStore | null } | null> {
  const { data, error } = await db.rpc('stored_coins_for_players', { campaign: campaignId, who, entry_key: key, ...(asPlayer ? { as_player: asPlayer } : {}) });
  if (error) return null;
  return { store: isRecord(data) ? { ...readStored(data), fee: readFee(data.fee), worths: coinsIn(data.worths) } : null };
}
/** All that is stored, in every town, with the requests that wait. Null for anyone but the GM. */
export async function loadGmStoredCoins(db: Db, campaignId: string): Promise<GmCoinStores | null> {
  const { data, error } = await db.rpc('stored_coins_for_gm', { campaign: campaignId });
  if (error || !isRecord(data)) return null;
  const held = Array.isArray(data.held) ? (data.held as unknown[]).filter(isRecord) : [];
  return { open: data.open === true, fee: readFee(data.fee), worths: coinsIn(data.worths), held: held.map((row) => ({ ...readStored(row), townId: String(row.town_id), actorId: String(row.actor_id) })) };
}

/** A number of one coin, at the money changer behind `key` in the town where the character is. */
export interface CoinsToStore {
  who: Buyer;
  key: string;
  coin: string;
  count: number;
}
/** The same with the fee that the person read (`takeOutSum`). */
export interface CoinsToAsk extends CoinsToStore {
  seen: Coins;
}
/** A request that waits: its campaign, and the character's player. */
export interface StoredRequestRef {
  id: string;
  campaignId: string;
  ownerUserId: string | null;
}
export type StoreOutcome =
  /** `id`: the row that the toast's Undo is on. */
  | { done: true; id: string }
  /** Another fee than the person read, or one where they read none: the sum now. */
  | { done: false; why: 'fee'; fee: Coins; get: Coins; message: string }
  /** `has`: how many of that coin there are, in the purse for a deposit, else in the store. */
  | { done: false; why: 'coins'; has: number; message: string }
  /** The purse can't hold that many of a coin. */
  | { done: false; why: 'full'; message: string };

const answer = ({ data, error }: { data: string | null; error: { code?: string; message: string; details?: string } | null }): CommandResult<StoreOutcome> => {
  if (!error) return ok({ done: true, id: String(data) });
  const { code, message } = error;
  const told = sentIn(error.details);
  if (code === OTHER_PRICE) return ok({ done: false, why: 'fee', fee: coinsIn(told.fee), get: coinsIn(told.get), message });
  if (code === SHORT_CODE) return ok({ done: false, why: 'coins', has: Number(told.has ?? 0), message });
  if (code === TOO_MUCH_CODE) return ok({ done: false, why: 'full', message });
  return fromError(error);
};
const wrote = <T extends 'town_deposits' | 'purses' | 'town_coin_asks'>(table: T) => (_input: unknown, said: StoreOutcome) => (said.done ? { table, id: said.id } : null);
const own = (user: CurrentUser, { campaignId, ownerUserId }: { campaignId: string; ownerUserId: string | null }) => isGm(user, campaignId) || (isMember(user, campaignId) && ownerUserId === user.id);
const sent = ({ who, key, coin, count }: CoinsToStore) => ({ campaign: who.campaignId, actor: who.id, entry_key: key, coin, how_many: count });

/** What the database wrote of it on its lines: whose, which coins, and the fee. */
const storedIn = (events: readonly LogEvent[]): Sent => {
  for (const { reason } of events) {
    const { stored } = sentIn(reason);
    if (isRecord(stored)) return stored;
  }
  return {};
};
const says = (words: (coins: string, whose: string) => string): LogSentence => ({ events }, { by, names, named }) => {
  const { who, coin, count, fee } = storedIn(events);
  const coins = typeof coin === 'string' ? (names.coinAmount?.(coin, Number(count)) ?? `${Number(count)} ${coin}`) : 'coins';
  return by(`${words(coins, named(names.characters, who, 'a character'))}${inBrackets(coinsIn(fee), names).replace('(', '(fee ')}`);
};

/** Coins go from the purse into the store. */
export const storeCoins = defineCommand({
  name: 'shop.storeCoins',
  // "You stored 40 herons for Wren."
  describe: says((coins, whose) => `stored ${coins} for ${whose}`),
  describeUndo: undone('shop.storeCoins', 'undid storing coins'),
  undo: ['making'],
  log: 'simple',
  target: ({ who }: CoinsToStore) => who,
  allowed: own,
  wrote: wrote('town_deposits'),
  run: async (db, _user, input) => answer(await db.rpc('store_coins_in_town', sent(input))),
});
/** Coins that are free come out of the store, at the tap (twn-77). While a fee is due it answers with the fee. */
export const takeCoins = defineCommand({
  name: 'shop.takeCoins',
  // "You took 40 herons out of the store for Wren."
  describe: says((coins, whose) => `took ${coins} out of the store for ${whose}`),
  describeUndo: undone('shop.takeCoins', 'undid taking coins out of the store'),
  undo: [],
  log: 'simple',
  target: ({ who }: CoinsToStore) => who,
  allowed: own,
  wrote: wrote('purses'),
  run: async (db, _user, input) => answer(await db.rpc('take_stored_coins', sent(input))),
});
/** A request to take out coins while a fee is due: it waits for the GM (twn-49). */
export const askCoins = defineCommand({
  name: 'shop.askCoins',
  // "You asked to take 40 herons out of the store for Wren (fee 4 herons)."
  describe: says((coins, whose) => `asked to take ${coins} out of the store for ${whose}`),
  log: 'simple',
  target: ({ who }: CoinsToAsk) => who,
  allowed: own,
  wrote: wrote('town_coin_asks'),
  run: async (db, _user, input) => answer(await db.rpc('ask_stored_coins', { ...sent(input), seen_fee: input.seen })),
});
/** The request is taken back, or turned down by the GM. No coin moved. */
export const cancelCoins = defineCommand({
  name: 'shop.cancelCoins',
  // "You cancelled taking 40 herons out of the store for Wren."
  describe: says((coins, whose) => `cancelled taking ${coins} out of the store for ${whose}`),
  describeUndo: undone('shop.cancelCoins', 'undid cancelling a request for stored coins'),
  undo: [],
  log: 'simple',
  target: ({ request }: { request: StoredRequestRef }) => request,
  allowed: own,
  wrote: ({ request }) => ({ table: 'town_coin_asks' as const, id: request.id }),
  run: async (db, _user, { request }): Promise<CommandResult<null>> => {
    const { error } = await db.rpc('cancel_stored_coins', { ask: request.id });
    return error ? fromError(error) : ok(null);
  },
});
/**
 * The GM confirms a request: the coins move now (twn-68). `seen`: the fee that the app worked out, as the GM read it;
 * `fee`: the one to take, {} for none, never more than the coins taken out.
 */
export const giveCoins = defineCommand({
  name: 'shop.giveCoins',
  // "You confirmed 40 herons out of the store for Wren (fee 4 herons)."
  describe: says((coins, whose) => `confirmed ${coins} out of the store for ${whose}`),
  describeUndo: undone('shop.giveCoins', 'undid confirming stored coins'),
  undo: [],
  log: 'simple',
  target: ({ request }: { request: StoredRequestRef; seen: Coins; fee: Coins }) => request,
  allowed: (user: CurrentUser, request: StoredRequestRef) => isGm(user, request.campaignId),
  wrote: wrote('town_coin_asks'),
  run: async (db, _user, { request, seen, fee }) => answer(await db.rpc('give_stored_coins', { ask: request.id, seen_fee: seen, fee })),
});

export const STORED_COIN_COMMANDS = [storeCoins, takeCoins, askCoins, cancelCoins, giveCoins] as const;
