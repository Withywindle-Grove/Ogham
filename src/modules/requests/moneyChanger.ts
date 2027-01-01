// The money changer of a town (#2266; docs/specs/town.md, TWN10; ts-58, ts-60, twn-50, twn-67; L8, L9 and L15;
// the migration …_town_2266_money_changer.sql). Data and logic only: the screens come in their own thread.
//   * `changeSum` is the one rule for the sum, for the lines "You give", "The fee" and "You get". The database holds the
//     same rule (private.change_sum), and src/testing/changeCoinsCases.ts holds both to one table of cases.
//   * The database works the sum out again. Another fee than the player saw, and more than the purse holds, are answers,
//     not faults: nothing changed, and the screen says which one.
//   * A change of coins is the character's own, its Undo too: their player and the GM read it. The fee's line is the GM's.
import { defineCommand, fromError, isGm, isMember, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { LogEvent, LogSentence, LogWords } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import { SHORT_CODE, TOO_MUCH_CODE } from '../inventory/purse.ts';
import { OTHER_PRICE, type Buyer } from './townShopBuy.ts';
import { setInTownShop, type Coins, type TownShopRef } from './townShops.ts';

/** What each coin is worth in the setting's base coin, by the coin's key. */
export type Worths = Readonly<Record<string, number>>;

/** A change of coins: what goes, the fee ({} for none) and what comes. `give` is worth `fee` and `get` together. */
export interface ChangeSum {
  give: Coins;
  fee: Coins;
  get: Coins;
}
/**
 * Why there is no sum: `coin`, a coin the setting doesn't name, or the same coin twice; `small`, not one of the coin asked
 * for; `rest`, no coins of the setting make the rest.
 */
export type NoChange = 'coin' | 'small' | 'rest';

export type Coin = readonly [key: string, worth: bigint];
const byKey = ([a]: Coin, [b]: Coin) => (a < b ? -1 : 1);
export const roundUp = (n: bigint, by: bigint) => (n + by - 1n) / by;
/** A percentage is read to six places, as the database reads it. */
export const PLACES = 1_000_000;
/** The setting's coins with their worths, and the least of them (the first by its key, where two are worth the same). */
export const coinsOf = (worths: Worths): Coin[] => Object.entries(worths).map(([key, worth]): Coin => [key, BigInt(worth)]);
export const leastOf = (coins: readonly Coin[]): Coin => coins.reduce((a, b) => (b[1] < a[1] || (b[1] === a[1] && byKey(b, a) < 0) ? b : a));

/** Coins worth `owed`, none dearer than `most`, that coin first, then the dearest; null when no coins make it. */
export function coinsWorth(coins: readonly Coin[], owed: bigint, most: string): Coins | null {
  const top = coins.find(([key]) => key === most)![1];
  const said: Coins = {};
  const inOrder = coins.filter(([, worth]) => worth <= top).sort((a, b) => (a[1] === b[1] ? Number(b[0] === most) - Number(a[0] === most) || byKey(a, b) : a[1] > b[1] ? -1 : 1));
  for (const [key, worth] of inOrder) {
    if (owed < worth) continue;
    said[key] = Number(owed / worth);
    owed %= worth;
  }
  return owed === 0n ? said : null;
}

/**
 * What `count` (a whole number, 1 or more) of the coin `from` give in the coin `into`, for a fee of `share` percent. The
 * fee is rounded up to whole smallest coins and comes out of what is given; the rest comes in the next smaller coins. Pure.
 */
export function changeSum(worths: Worths, from: string, count: number, into: string, share: number): ChangeSum | { no: NoChange } {
  const coins = coinsOf(worths);
  const worthOf = (key: string) => coins.find(([coin]) => coin === key)?.[1];
  const [each, wanted] = [worthOf(from), worthOf(into)];
  if (each === undefined || wanted === undefined || from === into) return { no: 'coin' };
  const [leastCoin, least] = leastOf(coins);
  const given = each * BigInt(count);
  const fee = roundUp(given * BigInt(Math.round(share * PLACES)), BigInt(100 * PLACES) * least) * least;
  if (given - fee < wanted) return { no: 'small' };
  const get = coinsWorth(coins, given - fee, into);
  if (!get) return { no: 'rest' };
  return { give: { [from]: count }, fee: coinsWorth(coins, fee, into) ?? { [leastCoin]: Number(fee / least) }, get };
}

type Sent = Record<string, unknown>;
const isRecord = (value: unknown): value is Sent => typeof value === 'object' && value !== null && !Array.isArray(value);
const number = (value: unknown): number => (typeof value === 'number' ? value : 0);
const coins = (value: unknown): Coins => (isRecord(value) ? (value as Coins) : {});
const sentIn = (words: unknown): Sent => {
  try {
    const read: unknown = typeof words === 'string' ? JSON.parse(words) : null;
    return isRecord(read) ? read : {};
  } catch {
    return {};
  }
};

/** The money changer as a pop-up opens on it. */
export interface MoneyChanger {
  /** Its name in the town's lists. */
  name: string;
  /** Coins can be changed here; false: there is only a place to store them. */
  changing: boolean;
  /** The fee in percent; 0: none, and no line for it. */
  fee: number;
  worths: Worths;
}

/**
 * The money changer that the player of the character `who` may know of, in the town the character is in. `key`: its row in
 * the town's names (TownName.key). `changer` null: there is none to read, and the answer never says why. The whole null:
 * it couldn't be read. `asPlayer`: the GM's view as that character's player.
 */
export async function loadMoneyChanger(db: Db, { campaignId, who, key }: { campaignId: string; who: string; key: string }, asPlayer?: string): Promise<{ changer: MoneyChanger | null } | null> {
  const { data, error } = await db.rpc('money_changer_for_players', { campaign: campaignId, who, entry_key: key, ...(asPlayer ? { as_player: asPlayer } : {}) });
  if (error) return null;
  return { changer: isRecord(data) ? { name: String(data.name ?? ''), changing: data.changing === true, fee: number(data.fee), worths: coins(data.worths) } : null };
}

/** The money changer of a town as its GM reads it, its eye open or shut. `shop`: `commonShop(id)`, as for the common shops. */
export interface GmMoneyChanger extends Omit<MoneyChanger, 'name'> {
  /** The pack names the fee, so nobody changes it. */
  feeFromPack: boolean;
}
export async function loadMoneyChangerForGm(db: Db, { campaignId, townId, shop }: TownShopRef): Promise<{ changer: GmMoneyChanger | null } | null> {
  const { data, error } = await db.rpc('money_changer_for_gm', { campaign: campaignId, town: townId, entry_key: shop });
  if (error) return null;
  return { changer: isRecord(data) ? { changing: data.changing === true, fee: number(data.fee), feeFromPack: data.fee_from_pack === true, worths: coins(data.worths) } : null };
}

/** The GM's fee at a town's money changer, a whole percentage from 0 to 100, where the pack names none; null clears it. */
export const setChangeFee = defineCommand({
  name: 'shop.setChangeFee',
  describe: ({ main }, { by }) => by(main.after?.value == null ? 'put the fee to change coins back to none' : `set the fee to change coins to ${number(main.after.value)}%`),
  undo: ['making'],
  log: 'simple',
  target: (input: TownShopRef & { fee: number | null }) => ({ campaignId: input.campaignId }),
  allowed: (user: CurrentUser, { campaignId }) => isGm(user, campaignId),
  wrote: (_input, id: string | null) => (id ? { table: 'town_shop_marks' as const, id } : null),
  run: (db, _user, { fee, ...at }) => setInTownShop(db, at, { what: 'fee', value: fee }),
});

export interface CoinsToChange {
  /** Whose coins: a character, as in a purchase. */
  who: Buyer;
  /** The money changer's key in the town's names. */
  key: string;
  from: string;
  count: number;
  into: string;
  /** The sum that the person read (`changeSum`). */
  seen: Pick<ChangeSum, 'fee' | 'get'>;
}

export type ChangeOutcome =
  /** `purseId`: the character's purse, which the toast's Undo is on. */
  | { changed: true; purseId: string }
  /** `share`: the fee in percent now, with the sum it makes. */
  | { changed: false; why: 'fee'; share: number; fee: Coins; get: Coins; message: string }
  /** `has`: how many of that coin the purse holds. */
  | { changed: false; why: 'coins'; has: number; message: string }
  /** The purse can't hold that many of a coin. */
  | { changed: false; why: 'full'; message: string };

const inWords = (sum: Coins, { names }: Pick<LogWords, 'names'>) =>
  Object.entries(sum).filter(([, n]) => Number(n) > 0).sort(([a], [b]) => (a < b ? -1 : 1)).map(([coin, n]) => names.coinAmount?.(coin, Number(n)) ?? `${Number(n)} ${coin}`).join(', ');
/** The sum, as the change wrote it on its line. */
const kept = (events: readonly LogEvent[]): Sent => {
  for (const { reason } of events) {
    const { changed } = sentIn(reason);
    if (isRecord(changed)) return changed;
  }
  return {};
};

/** "You changed 25 bits into 2 herons, 4 bits for Wren (fee 1 bit)." */
const changeSentence: LogSentence = ({ events }, tools) => {
  const said = kept(events);
  const [give, get, fee] = [said.give, said.get, said.fee].map((sum) => inWords(coins(sum), tools));
  const who = tools.named(tools.names.characters, said.who, 'a character');
  if (!give || !get) return tools.by(`changed coins for ${who}`);
  return tools.by(`changed ${give} into ${get} for ${who}${fee ? ` (fee ${fee})` : ''}`);
};
const undoneSentence: LogSentence = ({ events }, { by, names }) =>
  events.some((e) => names.eventTypes?.get(e.revertsEventId ?? '') === 'shop.changeCoins') ? by('undid changing coins') : null;

export const changeCoins = defineCommand({
  name: 'shop.changeCoins',
  describe: changeSentence,
  describeUndo: undoneSentence,
  log: 'simple',
  target: ({ who }: CoinsToChange) => who,
  allowed: (user: CurrentUser, who: Buyer) => isGm(user, who.campaignId) || (isMember(user, who.campaignId) && who.ownerUserId === user.id),
  wrote: (_input, done: ChangeOutcome) => (done.changed ? { table: 'purses' as const, id: done.purseId } : null),
  run: async (db, _user, { who, key, from, count, into, seen }): Promise<CommandResult<ChangeOutcome>> => {
    const { data, error } = await db.rpc('change_coins_in_town', {
      campaign: who.campaignId, actor: who.id, entry_key: key, coin: from, how_many: count, into_coin: into, seen: { fee: seen.fee, get: seen.get },
    });
    if (!error) return ok({ changed: true, purseId: data });
    const { message } = error;
    const told = sentIn(error.details);
    if (error.code === OTHER_PRICE) return ok({ changed: false, why: 'fee', share: number(told.share), fee: coins(told.fee), get: coins(told.get), message });
    if (error.code === SHORT_CODE) return ok({ changed: false, why: 'coins', has: number(told.has), message });
    if (error.code === TOO_MUCH_CODE) return ok({ changed: false, why: 'full', message });
    return fromError(error);
  },
});

export const MONEY_CHANGER_COMMANDS = [setChangeFee, changeCoins] as const;
