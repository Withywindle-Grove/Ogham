// The world of a service that a player asks for (#2680; townServiceAsks.scenario.ts, townServiceAsksHidden.scenario.ts,
// townServiceAsksUndo.scenario.ts): the town of leftItems.ts at noon of the third day, Wren (Player A's) in the Quill House
// with 2 crowns and 5 herons. Three more lines of the scribe have no one price: one works on an item, one sells a thing that
// players know by its look, and one is hidden. Every name is invented.
import type { Coins } from '../../modules/inventory/purse.ts';
import { leaveItem, type LeaveOutcome } from '../../modules/requests/townLeftItems.ts';
import type { ShopAskRef } from '../../modules/requests/townOrders.ts';
import { answerServiceAsk, askForService, dropServiceAsk, loadGmServiceAsks, type GmServiceAsk, type ServiceAsk, type ServiceAskNotice } from '../../modules/requests/townServiceAsks.ts';
import { payForService, type ServiceOutcome } from '../../modules/requests/townServices.ts';
import { buyInShop, type PurchaseOutcome } from '../../modules/requests/townShopBuy.ts';
import { serviceRowId } from '../../modules/expedition/bookRowShows.ts';
import { readSceneForGm } from '../../modules/expedition/sceneForGm.ts';
import { readSceneForPlayers } from '../../modules/expedition/sceneForPlayers.ts';
import { buyerOf, refusal, type Buying } from './buying.ts';
import { allOf as leftReads, atTheMender } from './leftItems.ts';
import { refTo } from './orders.ts';
import { partsOf, readText, type ScenarioContext, type Who } from './scenario.ts';
import type { CharacterHandle } from './sceneBuilder.ts';
import { QUILL, servicesFor, update } from './services.ts';

const line = (id: string) => serviceRowId('scribe', id);
/** Lines with no one price. `MAP` has two ends, 2 and 9 herons; `GILD` works on an item; `GLASS` sells one. */
export const [MAP, READING, GILD, GLASS, OATH] = [line('map-copy'), line('reading'), line('gild'), line('old-glass'), line('blood-oath')];
/** It has a price. */
export const LETTER = line('letter');
export const OATH_WORDS = ['Blood oath', 'blood-oath', 'Ask in the cellar'];
export const GM_NAMES = 'Your GM names the price of this. You paid nothing.';
export const CLOSED = 'That was closed already. You paid nothing.';

export async function toAsk(ctx: ScenarioContext, coins: Coins = { crown: 2, heron: 5 }): Promise<Buying> {
  const m = await atTheMender(ctx, coins);
  await update(ctx, m, {
    more: [
      { id: 'gild', name: 'A page gilded', itemId: 'ink', price: 'By the leaf', onItem: true },
      { id: 'old-glass', name: 'An old glass', itemId: 'far-lens', price: { from: { heron: 3 }, to: { heron: 8 } } },
      { id: 'blood-oath', name: 'Blood oath', itemId: 'seal', price: 'Ask in the cellar', special: true },
    ],
  });
  return m;
}

type Of = { who?: Who; character?: CharacterHandle; key?: string };
/** Wren's player asks for a line, or in words. */
export const askLine = (ctx: ScenarioContext, m: Buying, ref: string, { who = 'playerA', character = m.h.wren, key = QUILL.key }: Of = {}): Promise<string> =>
  ctx.as(who, askForService, { buyer: buyerOf(character), key, ref });
export const askWords = (ctx: ScenarioContext, m: Buying, words: string, { who = 'playerA', character = m.h.wren, key = QUILL.key }: Of = {}): Promise<string> =>
  ctx.as(who, askForService, { buyer: buyerOf(character), key, words });
export const answer = async (ctx: ScenarioContext, m: Buying, id: string, price: Coins | null): Promise<null> => ctx.as('gm', answerServiceAsk, { ask: await refTo(ctx, m, id), price });
/** Asked, and answered with that price. */
export async function offered(ctx: ScenarioContext, m: Buying, ref: string, price: Coins): Promise<string> {
  const id = await askLine(ctx, m, ref);
  await answer(ctx, m, id, price);
  return id;
}
export const drop = async (ctx: ScenarioContext, who: Who, m: Buying, id: string, ask?: ShopAskRef): Promise<null> => ctx.as(who, dropServiceAsk, { ask: ask ?? (await refTo(ctx, m, id)) });

export const payAsk = (ctx: ScenarioContext, who: Who, m: Buying, ask: string, price: Coins): Promise<ServiceOutcome> => ctx.as(who, payForService, { ask, buyer: buyerOf(m.h.wren), price });
export const buyAsk = (ctx: ScenarioContext, who: Who, m: Buying, serviceAsk: string, price: Coins): Promise<PurchaseOutcome> => ctx.as(who, buyInShop, { serviceAsk, buyer: buyerOf(m.h.wren), price });
export const leaveFor = (ctx: ScenarioContext, who: Who, m: Buying, ask: string, item: string, price: Coins, version?: number): Promise<LeaveOutcome> =>
  ctx.as(who, leaveItem, { ask, buyer: buyerOf(m.h.wren), price, line: { id: item, ...(version === undefined ? {} : { version }) } });
/** Why nothing was paid, in the database's words; null when it went through. */
export const notPaid = async (run: Promise<ServiceOutcome | PurchaseOutcome | LeaveOutcome>): Promise<string | null> => {
  let said: string | null = null;
  const failed = await refusal(run.then((done) => (said = done.bought ? null : done.message)));
  return failed ?? said;
};

/** The asks for a service on a player's Scene, and those that come with the services of the place. */
export const sceneAsks = (ctx: ScenarioContext, m: Buying, who: Who = 'playerA'): Promise<ServiceAsk[]> =>
  ctx.read(who, async (db) => {
    const scene = await readSceneForPlayers(db, m.h.campaign.id);
    if (!scene || scene === 'refused') throw new Error(`The Scene could not be read (${ctx.side})`);
    return scene.value.town.services;
  });
export const asksHere = async (ctx: ScenarioContext, m: Buying, at = QUILL): Promise<ServiceAsk[] | null> => (await servicesFor(ctx, m, { at }))?.asks ?? null;
export const gmAsks = (ctx: ScenarioContext, m: Buying, who: Who = 'gm'): Promise<GmServiceAsk[] | null> => ctx.read(who, (db) => loadGmServiceAsks(db, m.h.campaign.id));
export const gmNotices = (ctx: ScenarioContext, m: Buying): Promise<ServiceAskNotice[]> =>
  ctx.read('gm', async (db) => {
    const scene = await readSceneForGm(db, m.h.campaign.id);
    if (!scene || scene === 'refused') throw new Error(`The GM's Scene could not be read (${ctx.side})`);
    return scene.value.card.serviceAsks;
  });

/** Everything a person's device can ask for, with the services that each character reads and the GM's list of the asks. Without
 *  Wren's own pack, which every player at the table may open. */
export const allOf = async (ctx: ScenarioContext, who: Who, m: Buying): Promise<string[]> => {
  const withoutPack = (read: string) =>
    JSON.stringify(JSON.parse(read, (_key, value: unknown) => (Array.isArray(value) ? value.filter((v) => !((v?.actor_id === m.h.wren.id || v?.actorId === m.h.wren.id) && ('how_got' in v || 'howGot' in v))) : value)));
  const [left, more] = await Promise.all([
    leftReads(ctx, who, m),
    ctx.read(who, async (db) => {
      const campaign = m.h.campaign.id;
      const services = await Promise.all([m.h.wren, m.h.ash].map(async (c) => (await db.rpc('town_services_for_players', { campaign, who: c.id, entry_key: QUILL.key })).data));
      return readText([services, (await db.rpc('service_asks_for_gm', { campaign })).data]);
    }),
  ]);
  return [...left, more].map(withoutPack);
};
/** What a person reads now that they did not read before. */
export const newTo = async (ctx: ScenarioContext, who: Who, m: Buying, before: Set<string>): Promise<string[]> => (await allOf(ctx, who, m)).flatMap(partsOf).filter((part) => !before.has(part));
