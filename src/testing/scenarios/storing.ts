// The world of coins stored in a town (#2268; townStored.scenario.ts, townStoredHidden.scenario.ts,
// townStoredUndo.scenario.ts): the town of changing.ts at noon of the third day, of a setting whose money changer stores
// coins: a fee of 10% on those stored less than a month ago. Wren (Player A's) has 100 herons, Ash (Player B's) none. Every
// name is invented.
import {
  askCoins, cancelCoins, giveCoins, loadGmStoredCoins, loadStoredCoins, storeCoins, takeCoins, takeOutSum, type CoinStore, type CoinsToStore, type GmCoinStores, type StoredRequestRef, type StoreOutcome,
} from '../../modules/requests/storedCoins.ts';
import type { Coins } from '../../modules/requests/townShops.ts';
import { buyerOf, refusal } from './buying.ts';
import { CHANGER, changing, VAULT, type Changing } from './changing.ts';
import { clockTo, DAY, NOON } from './dawns.ts';
import type { CharacterHandle, Row } from './sceneBuilder.ts';
import { newestLine, type ScenarioContext, type Who } from './scenario.ts';

export const WREN = 'Wren of the Lantern Wardens';
/** Noon, `n` days after the third day, and the start of that day. */
export const noon = (n: number) => NOON + n * DAY;
export const morning = (n: number) => (2 + n) * DAY;

/** A stored place with a fee, and the time past which there is none. */
export const vault = (fee: unknown, freeAfter?: unknown): Row => ({ ...VAULT, fee, ...(freeAfter === undefined ? {} : { freeAfter }) });
export const TENTH = vault({ share: 10, unit: 'percent' }, { amount: 1, unit: 'month' });

export async function storing(ctx: ScenarioContext, place: Row = TENTH, coins: Coins = { heron: 100 }): Promise<Changing> {
  const m = await changing(ctx, { storedPlaces: [place], coins });
  await time(ctx, m, NOON);
  return m;
}
export const time = (ctx: ScenarioContext, m: Changing, to: number): Promise<void> => clockTo(ctx, { ...m, tavern: CHANGER, smith: m.scales, stall: m.scales }, to);

/** The store as a character's player reads it; null for none. */
export const readStore = (ctx: ScenarioContext, m: Changing, { who = 'playerA' as Who, character = m.h.wren as CharacterHandle, asPlayer = undefined as Who | undefined } = {}): Promise<CoinStore | null> =>
  ctx.read(who, async (db) => {
    const read = await loadStoredCoins(db, { campaignId: m.h.campaign.id, who: character.id, key: CHANGER.key }, asPlayer ? ctx.who(asPlayer).userId : undefined);
    if (!read) throw new Error(`The store could not be read (${ctx.side})`);
    return read.store;
  });
export const readStores = (ctx: ScenarioContext, m: Changing, who: Who = 'gm'): Promise<GmCoinStores | null> => ctx.read(who, (db) => loadGmStoredCoins(db, m.h.campaign.id));
/** Wren's store of one coin: each deposit's count, in order. */
export const left = async (ctx: ScenarioContext, m: Changing, coin = 'heron'): Promise<number[]> => ((await readStore(ctx, m))?.coins[coin] ?? []).map((d) => d.count);

export const these = (m: Changing, count: number, coin = 'heron', character: CharacterHandle = m.h.wren): CoinsToStore => ({ who: buyerOf(character), key: CHANGER.key, coin, count });
export const store = (ctx: ScenarioContext, who: Who, input: CoinsToStore): Promise<StoreOutcome> => ctx.as(who, storeCoins, input);
export const take = (ctx: ScenarioContext, who: Who, input: CoinsToStore): Promise<StoreOutcome> => ctx.as(who, takeCoins, input);
/** A request with the fee that Player A's screen would show now, unless another is given. */
export async function ask(ctx: ScenarioContext, who: Who, m: Changing, input: CoinsToStore, seen?: Coins): Promise<StoreOutcome> {
  const said = seen ? { fee: seen } : takeOutSum((await readStore(ctx, m))!, input.coin, input.count);
  return ctx.as(who, askCoins, { ...input, seen: 'fee' in said ? said.fee : {} });
}
/** What must be done: the id of its row. */
export async function done(ctx: ScenarioContext, said: Promise<StoreOutcome>): Promise<string> {
  const outcome = await said;
  if (!outcome.done) throw new Error(`Not done (${ctx.side}): ${outcome.message}`);
  return outcome.id;
}
export const refTo = (m: Changing, id: string): StoredRequestRef => ({ id, campaignId: m.h.campaign.id, ownerUserId: m.h.wren.ownerId });
export const cancel = (ctx: ScenarioContext, who: Who, m: Changing, id: string): Promise<null> => ctx.as(who, cancelCoins, { request: refTo(m, id) });
export const give = (ctx: ScenarioContext, m: Changing, id: string, seen: Coins, fee: Coins = seen): Promise<StoreOutcome> => ctx.as('gm', giveCoins, { request: refTo(m, id), seen, fee });

/** Undo of the newest change of that kind on that row, as the log offers it: null, or why not. */
export const undo = async (ctx: ScenarioContext, who: Who, m: Changing, table: 'town_deposits' | 'town_coin_asks' | 'purses', id: string, type: string): Promise<string | null> => {
  const campaignId = m.h.campaign.id;
  return refusal(ctx.undo(who, { campaignId, eventId: await newestLine(ctx, { campaignId, table, id }, type) }));
};
