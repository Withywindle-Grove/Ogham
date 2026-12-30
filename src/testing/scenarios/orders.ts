// The world of a thing asked for at a shop of a town (#2261; townOrders.scenario.ts, townOrdersHidden.scenario.ts,
// townOrdersUndo.scenario.ts): the market town of buying.ts at noon of the third day. Wren (Player A's) stands at the
// smith's, whose second knife (in the trade "finds") is out of stock. Every name is invented.
import { reassignCharacter } from '../../modules/characters/commands.ts';
import { readSceneForGm } from '../../modules/expedition/sceneForGm.ts';
import { readSceneForPlayers } from '../../modules/expedition/sceneForPlayers.ts';
import { loadInventory } from '../../modules/inventory/inventory.ts';
import type { Coins } from '../../modules/inventory/purse.ts';
import {
  answerShopAsk, askInShop, dropShopAsk, loadGmShopAsks, orderShopAsk, type GmShopAsk, type ShopAnswer, type ShopAsk, type ShopAsking, type ShopAskNotice, type ShopAskRef,
} from '../../modules/requests/townOrders.ts';
import { buyInShop, type PurchaseOutcome } from '../../modules/requests/townShopBuy.ts';
import { loadOpenShop, setShopStock } from '../../modules/requests/townShops.ts';
import { buyerOf, buying, coinsOf, packOf, refusal, rowAt, STALL, type Buying } from './buying.ts';
import { DAY, NOON } from './dawns.ts';
import { everything } from './heron.ts';
import { time } from './leftItems.ts';
import type { CharacterHandle } from './sceneBuilder.ts';
import { logRead, newestLine, readText, type ScenarioContext, type Who } from './scenario.ts';
import { everyRead, SMITHY } from './stiltMarket.ts';

export { time };
export const FORGE = SMITHY.key;
export const KNIFE = 'Gutting knife';
/** The start of a day, `n` days after the third. */
export const morning = (n: number) => (2 + n) * DAY;

export async function atTheForge(ctx: ScenarioContext, coins: Coins = { crown: 2, heron: 5 }): Promise<Buying> {
  const m = await buying(ctx, coins);
  await time(ctx, m, NOON);
  return m;
}
/** The smith's lens, or a thing of the general shop, is out of stock from now on. */
export const outOfStock = (ctx: ScenarioContext, m: Buying, itemId: string, at: { shop: 'smith' | 'stall'; trade: string; make?: string }): Promise<unknown> =>
  ctx.as('gm', setShopStock, { ...m[at.shop], trade: at.trade, make: at.make ?? '', itemId, inStock: false });

/** What Wren's player asks for, by its name as they read it; the smith's second knife, unless said otherwise. */
export async function askingFor(ctx: ScenarioContext, m: Buying, name = KNIFE, { key = FORGE, make = '', count = 2 } = {}): Promise<ShopAsking> {
  const { trade, row } = await rowAt(ctx, m, name, { key, make });
  return { buyer: buyerOf(m.h.wren), key, trade, make: row.make, ref: row.ref, count };
}
export const ask = async (ctx: ScenarioContext, m: Buying, name = KNIFE, where: { key?: string; make?: string; count?: number } = {}): Promise<string> => ctx.as('playerA', askInShop, await askingFor(ctx, m, name, where));

/** What Wren's player asks the smith for in their own words (#2262); another shop or character, if said. */
export const askWords = (ctx: ScenarioContext, m: Buying, words: string, { key = FORGE, character = m.h.wren, who = 'playerA' as Who } = {}): Promise<string> =>
  ctx.as(who, askInShop, { buyer: buyerOf(character), key, words });

/** The ask as it is kept now, as a step on it names it. */
export async function refTo(ctx: ScenarioContext, m: Buying, id: string, owner: CharacterHandle = m.h.wren): Promise<ShopAskRef> {
  return { id, campaignId: m.h.campaign.id, ownerUserId: owner.ownerId, version: Number((await ctx.stored('requests', { id }))[0]!.version) };
}
export const answer = async (ctx: ScenarioContext, m: Buying, id: string, given: ShopAnswer): Promise<null> => ctx.as('gm', answerShopAsk, { ask: await refTo(ctx, m, id), answer: given });
export const order = async (ctx: ScenarioContext, who: Who, m: Buying, id: string): Promise<null> => ctx.as(who, orderShopAsk, { ask: await refTo(ctx, m, id) });
export const drop = async (ctx: ScenarioContext, who: Who, m: Buying, id: string): Promise<null> => ctx.as(who, dropShopAsk, { ask: await refTo(ctx, m, id) });
export const buyAsked = (ctx: ScenarioContext, who: Who, m: Buying, id: string, price: Coins): Promise<PurchaseOutcome> => ctx.as(who, buyInShop, { ask: id, buyer: buyerOf(m.h.wren), price });
/** A purchase that must go through: the id of its line. */
export async function boughtAsk(ctx: ScenarioContext, who: Who, m: Buying, id: string, price: Coins): Promise<string> {
  const done = await buyAsked(ctx, who, m, id, price);
  if (!done.bought) throw new Error(`Not bought (${ctx.side}): ${done.message}`);
  return done.lineId;
}
/** Why a purchase did not go through, in the database's words; null when it did. */
export const buyRefused = async (ctx: ScenarioContext, who: Who, m: Buying, id: string, price: Coins): Promise<string | null> => {
  let said: string | null = null;
  const failed = await refusal(buyAsked(ctx, who, m, id, price).then((done) => (said = done.bought ? null : done.message)));
  return failed ?? said;
};
/** An order that is made: what is asked, offered at that price and in so many days, and ordered. */
export async function ordered(ctx: ScenarioContext, m: Buying, price: Coins, days: number, name = KNIFE, where: { key?: string; make?: string; count?: number } = {}): Promise<string> {
  const id = await ask(ctx, m, name, where);
  await answer(ctx, m, id, { price, days });
  await order(ctx, 'playerA', m, id);
  return id;
}

/** The asks on a player's Scene. */
export const asksOf = (ctx: ScenarioContext, m: Buying, who: Who = 'playerA'): Promise<ShopAsk[]> =>
  ctx.read(who, async (db) => {
    const scene = await readSceneForPlayers(db, m.h.campaign.id);
    if (!scene || scene === 'refused') throw new Error(`The Scene could not be read (${ctx.side})`);
    return scene.value.town.orders;
  });
/** The asks of Wren that come with a shop's own read; null when the shop is not there to read. */
export const asksAt = (ctx: ScenarioContext, m: Buying, key = FORGE, who: Who = 'playerA'): Promise<ShopAsk[] | null> =>
  ctx.read(who, async (db) => (await loadOpenShop(db, { campaignId: m.h.campaign.id, who: m.h.wren.id, key }))?.shop?.orders ?? null);
export const gmAsks = (ctx: ScenarioContext, m: Buying, who: Who = 'gm'): Promise<GmShopAsk[] | null> => ctx.read(who, (db) => loadGmShopAsks(db, m.h.campaign.id));
export const gmNotices = (ctx: ScenarioContext, m: Buying): Promise<ShopAskNotice[]> =>
  ctx.read('gm', async (db) => {
    const scene = await readSceneForGm(db, m.h.campaign.id);
    if (!scene || scene === 'refused') throw new Error(`The GM's Scene could not be read (${ctx.side})`);
    return scene.value.card.shopAsks;
  });

/** Wren's coins and pack. */
export const now = async (ctx: ScenarioContext, m: Buying): Promise<unknown[]> => [await coinsOf(ctx, m.h.wren), await packOf(ctx, m.h.wren)];
/** Undo of the newest change of that kind on the ask, as the log offers it: null, or why not. */
export const undo = async (ctx: ScenarioContext, who: Who, m: Buying, id: string, type: string): Promise<string | null> => {
  const campaignId = m.h.campaign.id;
  return refusal(ctx.undo(who, { campaignId, eventId: await newestLine(ctx, { campaignId, table: 'requests', id }, type) }));
};
export const giveTo = (ctx: ScenarioContext, m: Buying, who: 'playerA' | 'playerB'): Promise<unknown> =>
  ctx.as('gm', reassignCharacter, {
    character: { id: m.h.wren.id, campaignId: m.h.campaign.id, ownerType: 'user', ownerUserId: ctx.who(who === 'playerA' ? 'playerB' : 'playerA').userId, approval: 'approved', archived: false },
    to: { userId: ctx.who(who).userId, role: 'player' },
  });

/** Every pack at the table, as a person's own page and the table behind it give them: every player may open each one. */
export const packsRead = (ctx: ScenarioContext, who: Who, m: Buying): Promise<string> =>
  ctx.read(who, async (db) => {
    const campaign = m.h.campaign.id;
    const [page, { data, error }] = [await loadInventory(db, campaign), await db.from('inventory_lines').select('*').eq('campaign_id', campaign)];
    if (!page || error) throw new Error(`The packs could not be read (${ctx.side}): ${error?.message ?? 'the page'}`);
    return readText([page, data]);
  });

/** The number of a read counts every change on the stand-in: the real one is held by supabase/tests/town-2261-orders.test.ts.
 *  Wren's pack is left out: every player at the table may open it. */
const withoutPack = (read: string, m: Buying): string =>
  JSON.stringify(JSON.parse(read, (key, value: unknown) => (['tick', 'rest_at', 'place_at', 'seq'].includes(key) ? undefined : Array.isArray(value) ? value.filter((v) => !(v?.actor_id === m.h.wren.id && 'how_got' in v)) : value)));
/** Everything a person's device can ask for: the Scene, the town, the log's lines, the tables, the shops and the asks. */
export const allOf = async (ctx: ScenarioContext, who: Who, m: Buying): Promise<string[]> => Promise.all([
  everything(ctx, who, m.h).then((read) => withoutPack(read.all, m)),
  everyRead(ctx, who, m).then((read) => withoutPack(read, m)),
  logRead(ctx, who, m.h.campaign.id).then((read) => readText(read.events)),
  ctx.read(who, async (db) => {
    const campaign = m.h.campaign.id;
    const tables = await Promise.all((['events', 'purses', 'requests', 'messages'] as const).map(async (table) => (await db.from(table as 'events').select('*').eq('campaign_id', campaign)).data));
    const shops = await Promise.all([m.h.wren, m.h.ash].flatMap((c) => [STALL.key, FORGE].map(async (key) => (await db.rpc('town_shop_for_players', { campaign, who: c.id, entry_key: key })).data)));
    return readText([tables, shops, (await db.rpc('shop_asks_for_gm', { campaign })).data]);
  }),
]);
