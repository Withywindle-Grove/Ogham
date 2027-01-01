// The world of a thing sold at a shop of a town (#2263; townSell.scenario.ts, townSellHidden.scenario.ts,
// townSellUndo.scenario.ts): the market town of buying.ts at noon of the third day, where both shops pay half of a thing's
// price. Wren (Player A's) stands at the smith's with 2 crowns and 5 herons. Every name is invented.
import { addItem, setItemQty } from '../../modules/inventory/inventory.ts';
import type { Coins } from '../../modules/inventory/purse.ts';
import {
  answerSale, askSale, dropSale, loadGmSaleAsks, loadShopSale, salePrice, sellInShop, type GmSaleAsk, type Sale, type SaleAsk, type SaleOutcome, type SaleRow,
} from '../../modules/requests/townSell.ts';
import { setShopBuying } from '../../modules/requests/townShops.ts';
import { readSceneForGm } from '../../modules/expedition/sceneForGm.ts';
import { readSceneForPlayers } from '../../modules/expedition/sceneForPlayers.ts';
import { buyerOf, carrierOf, refusal, STALL, type Buying } from './buying.ts';
import { atTheForge, FORGE, refTo } from './orders.ts';
import type { CharacterHandle } from './sceneBuilder.ts';
import { newestLine, type ScenarioContext, type Who } from './scenario.ts';

export const GM_NAMES = 'Your GM names the price of this. You sold nothing.';

export async function toSell(ctx: ScenarioContext, coins: Coins = { crown: 2, heron: 5 }): Promise<Buying> {
  const m = await atTheForge(ctx, coins);
  for (const shop of ['smith', 'stall'] as const) await ctx.as('gm', setShopBuying, { ...m[shop], set: { share: 50 } });
  return m;
}
/** So many of a thing of the pack in a character's pack, as the GM adds it: the id of its line. */
export async function carries(ctx: ScenarioContext, m: Buying, itemId: string, qty = 1, c: CharacterHandle = m.h.wren): Promise<string> {
  const entry = (await ctx.stored('library_entries', { pack_id: m.h.packId, pack_entry_id: itemId })).find((e) => e.kind === 'item')!;
  const data = entry.data as { category?: string; stack?: number };
  const item = { libraryEntryId: String(entry.id), name: String(entry.name), category: data.category ?? '', weightCoin: null, slots: null, stack: data.stack ?? 1 };
  return (await ctx.as('gm', addItem, { carrier: carrierOf(c), item, qty, howGot: 'found', join: false })).id;
}
export const setQty = (ctx: ScenarioContext, c: CharacterHandle, id: string, qty: number): Promise<unknown> => ctx.as('gm', setItemQty, { line: { id, carrier: carrierOf(c) }, qty });

type At = { key?: string; who?: Who; character?: CharacterHandle };
/** What the shop gives for what a character carries, as their player reads it. */
export async function saleAt(ctx: ScenarioContext, m: Buying, { key = STALL.key, who = 'playerA', character = m.h.wren }: At = {}): Promise<{ rows: SaleRow[]; asks: SaleAsk[] } | null> {
  const read = await ctx.read(who, (db) => loadShopSale(db, { campaignId: m.h.campaign.id, who: character.id, key }));
  if (!read) throw new Error(`The sale could not be read (${ctx.side})`);
  return read.shop;
}
/** What `count` of that line bring there; null: an Ask. */
export async function worthAt(ctx: ScenarioContext, m: Buying, line: string, count = 1, at: At = {}): Promise<Coins | null> {
  const row = (await saleAt(ctx, m, at))!.rows.find((r) => r.lineId === line);
  if (!row) throw new Error(`The thing is not listed (${ctx.side})`);
  return salePrice(row, count);
}
/** The sale of so many of a line of Wren's, at the price that Player A reads now. */
export const saleOf = async (ctx: ScenarioContext, m: Buying, line: string, count = 1, { key = STALL.key }: At = {}): Promise<Sale> => ({
  seller: buyerOf(m.h.wren), key, lineId: line, count, price: (await worthAt(ctx, m, line, count, { key })) ?? {},
});
export const sell = (ctx: ScenarioContext, who: Who, sale: Sale): Promise<SaleOutcome> => ctx.as(who, sellInShop, sale);
/** Why a sale did not go through, in the database's words; null when it did. */
export const sellRefused = async (run: Promise<SaleOutcome>): Promise<string | null> => {
  let said: string | null = null;
  const failed = await refusal(run.then((done) => (said = done.sold ? null : done.message)));
  return failed ?? said;
};
/** A sale that must go through. */
export async function sold(ctx: ScenarioContext, who: Who, sale: Sale): Promise<void> {
  const done = await sell(ctx, who, sale);
  if (!done.sold) throw new Error(`Not sold (${ctx.side}): ${done.message}`);
}

/** Wren's player asks the smith what they give for it. */
export const askToSell = (ctx: ScenarioContext, m: Buying, line: string, count = 1, key = FORGE): Promise<string> => ctx.as('playerA', askSale, { seller: buyerOf(m.h.wren), key, lineId: line, count });
export const name = async (ctx: ScenarioContext, m: Buying, id: string, price: Coins | null): Promise<null> => ctx.as('gm', answerSale, { ask: await refTo(ctx, m, id), price });
/** Asked, and answered with that price. */
export async function offered(ctx: ScenarioContext, m: Buying, line: string, price: Coins, count = 1): Promise<string> {
  const id = await askToSell(ctx, m, line, count);
  await name(ctx, m, id, price);
  return id;
}
export const takeOffer = (ctx: ScenarioContext, who: Who, m: Buying, ask: string, price: Coins): Promise<SaleOutcome> => ctx.as(who, sellInShop, { ask, seller: buyerOf(m.h.wren), price });
export const keep = async (ctx: ScenarioContext, who: Who, m: Buying, id: string): Promise<null> => ctx.as(who, dropSale, { ask: await refTo(ctx, m, id) });

/** The asks to sell on a player's Scene. */
export const saleAsksOf = (ctx: ScenarioContext, m: Buying, who: Who = 'playerA'): Promise<SaleAsk[]> =>
  ctx.read(who, async (db) => {
    const scene = await readSceneForPlayers(db, m.h.campaign.id);
    if (!scene || scene === 'refused') throw new Error(`The Scene could not be read (${ctx.side})`);
    return scene.value.town.sales;
  });
export const gmSaleAsks = (ctx: ScenarioContext, m: Buying, who: Who = 'gm'): Promise<GmSaleAsk[] | null> => ctx.read(who, (db) => loadGmSaleAsks(db, m.h.campaign.id));
export const gmSaleNotices = (ctx: ScenarioContext, m: Buying) =>
  ctx.read('gm', async (db) => {
    const scene = await readSceneForGm(db, m.h.campaign.id);
    if (!scene || scene === 'refused') throw new Error(`The GM's Scene could not be read (${ctx.side})`);
    return scene.value.card.saleAsks;
  });

/** Undo of the newest sale, from the line of the thing: null, or why not. */
export const undoSale = async (ctx: ScenarioContext, who: Who, m: Buying, line: string): Promise<string | null> => {
  const campaignId = m.h.campaign.id;
  return refusal(ctx.undo(who, { campaignId, eventId: await newestLine(ctx, { campaignId, table: 'inventory_lines', id: line }, 'shop.sell') }));
};
