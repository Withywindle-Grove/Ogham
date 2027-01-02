// The world of a money changer in a town (#2266; townChange.scenario.ts, townChangeHidden.scenario.ts): the expedition ended
// in a market town of a setting with one money changer. Wren (Player A's) has some coin, Ash (Player B's) none. Every name
// is invented.
import type { TownPlaceRef } from '../../modules/expedition/town.ts';
import { addCoin, type Coins } from '../../modules/inventory/purse.ts';
import { changeCoins, changeSum, loadMoneyChanger, setChangeFee, type ChangeOutcome, type CoinsToChange } from '../../modules/requests/moneyChanger.ts';
import { commonShop, type TownShopRef } from '../../modules/requests/townShops.ts';
import { CURRENCY } from '../townPriceCases.ts';
import { buyerOf, carrierOf, refusal } from './buying.ts';
import { endTrip } from './inTown.ts';
import type { CharacterHandle, Row } from './sceneBuilder.ts';
import { newestLine, type ScenarioContext, type Who } from './scenario.ts';
import { inTheMarket, type Market } from './stiltMarket.ts';

export const CHANGER: TownPlaceRef = { key: commonShop('heron-scales'), name: 'The Heron Scales', group: 'other' };
/** The setting's service, and a place to store coins. */
export const SCALES: Row = { id: 'heron-scales', name: CHANGER.name, kind: 'change' };
export const VAULT: Row = { id: 'reed-vault', name: 'The reed vault', kind: 'bank' };

export interface Changing extends Market {
  scales: TownShopRef;
}
export interface Setting {
  /** `betweenAdventures.coinChanging`; left out, the pack says nothing. */
  coinChanging?: boolean;
  storedPlaces?: readonly Row[];
  /** The money changer as the pack has it. */
  service?: Row;
  coins?: Coins;
  /** The pack's other parts. */
  more?: Row;
}
/** Everyone in town, Wren with these coins. */
export async function changing(ctx: ScenarioContext, { service = SCALES, coins = { bit: 1234, heron: 5 }, ...setting }: Setting = { coinChanging: true }): Promise<Changing> {
  const rules = {
    id: 'fen-rules', name: 'Fen rules', currency: CURRENCY, settlement: { services: [service] },
    ...('coinChanging' in setting ? { betweenAdventures: { coinChanging: setting.coinChanging } } : {}),
    ...(setting.storedPlaces ? { downtime: { storedPlaces: setting.storedPlaces } } : {}),
  };
  const m = await inTheMarket(ctx, { more: { ...setting.more, rulesSets: [rules] } });
  await endTrip(ctx, m);
  if (Object.keys(coins).length > 0) await ctx.as('gm', addCoin, { to: carrierOf(m.h.wren), coins });
  return { ...m, scales: { campaignId: m.h.campaign.id, townId: m.market.id, shop: CHANGER.key } };
}

/** The money changer as a character's player reads it; null for none. */
export const readChanger = (ctx: ScenarioContext, who: Who, m: Changing, character: CharacterHandle = m.h.wren, asPlayer?: Who) =>
  ctx.read(who, async (db) => {
    const read = await loadMoneyChanger(db, { campaignId: m.h.campaign.id, who: character.id, key: CHANGER.key }, asPlayer ? ctx.who(asPlayer).userId : undefined);
    if (!read) throw new Error(`The money changer could not be read (${ctx.side})`);
    return read.changer;
  });
/** Wren's change with the sum that Player A's screen would show now. */
export async function asked(ctx: ScenarioContext, m: Changing, count: number, from: string, into: string): Promise<CoinsToChange> {
  const changer = await readChanger(ctx, 'playerA', m);
  if (!changer) throw new Error(`No money changer (${ctx.side})`);
  const sum = changeSum(changer.worths, from, count, into, changer.fee);
  return { who: buyerOf(m.h.wren), key: CHANGER.key, from, count, into, seen: 'no' in sum ? { fee: {}, get: {} } : sum };
}
export const change = (ctx: ScenarioContext, who: Who, input: CoinsToChange): Promise<ChangeOutcome> => ctx.as(who, changeCoins, input);
/** A change that must succeed. */
export async function changed(ctx: ScenarioContext, who: Who, input: CoinsToChange): Promise<void> {
  const done = await change(ctx, who, input);
  if (!done.changed) throw new Error(`Not changed (${ctx.side}): ${done.message}`);
}
export const fee = (ctx: ScenarioContext, m: Changing, percent: number | null) => ctx.as('gm', setChangeFee, { ...m.scales, fee: percent });

/** Undo of the newest change of Wren's coins, as the log offers it: null, or why not. */
export async function undoChange(ctx: ScenarioContext, who: Who, m: Changing): Promise<string | null> {
  const campaignId = m.h.campaign.id;
  const id = String((await ctx.stored('purses', { actor_id: m.h.wren.id }))[0]!.id);
  return refusal(ctx.undo(who, { campaignId, eventId: await newestLine(ctx, { campaignId, table: 'purses', id }, 'shop.changeCoins') }));
}
