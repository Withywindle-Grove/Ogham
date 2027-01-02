// The world of a purchase in a town's shop (#2259; townBuy.scenario.ts, townBuyHidden.scenario.ts, townBuyUndo.scenario.ts
// and supabase/tests/town-2259-buy.test.ts): the expedition ended in a market town with one general shop and one smith.
// Wren (Player A's) stands at the smith's with some coin, Ash (Player B's) on the town's own page. Every name is invented.
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { describeEntry, groupEntries, loadLog, loadLogNames } from '../../core/events.ts';
import type { TownPlaceRef } from '../../modules/expedition/town.ts';
import { addCoin, type Coins } from '../../modules/inventory/purse.ts';
import type { CarrierRef } from '../../modules/inventory/inventory.ts';
import { updatePack } from '../../modules/library/library.ts';
import { buyInShop, type Purchase, type PurchaseOutcome } from '../../modules/requests/townShopBuy.ts';
import { commonShop, loadOpenShop, merchantShop, showShopMake, type OpenShopRow, type TownShopRef } from '../../modules/requests/townShops.ts';
import { CURRENCY } from '../townPriceCases.ts';
import { arrive, atTheHeron, heron, heronPack } from './heron.ts';
import { endTrip, go } from './inTown.ts';
import type { CharacterHandle, Row } from './sceneBuilder.ts';
import { newestLine, type ScenarioContext, type Who } from './scenario.ts';
import { eye, SMITHY, TOWN, type Market } from './stiltMarket.ts';

export const STALL: TownPlaceRef = { key: commonShop('general'), name: 'General goods', group: 'shop' };
/** What the unidentified thing is, and the name of the condition that the pack keeps for the GM. */
export const LENS_WORDS = ['Lens of far fens', 'It sees the far fens', 'Rook-claimed'];
/** A true name longer than the 120 letters that a line of a trade holds. */
export const LONG_NAME = `Horn of the ${'low and lonely '.repeat(9)}marsh`;

const thing = (id: string, name: string, value: unknown, extra: Row = {}): Row => ({ id, name, category: 'gear', availability: { chance: 'always' }, ...(value === undefined ? {} : { value }), ...extra });
const ITEMS: Row[] = [
  thing('twine', 'Tarred twine', { heron: 2 }, { stack: 10 }),
  thing('torches', 'Reed torches (6)', { heron: 1, bit: 2 }, { bundle: 6, unitName: 'Reed torch', stack: 3 }),
  thing('leaf', 'Pressed leaf', { heron: 0 }, { stack: 20 }),
  thing('feather', 'Heron feather', { heron: 0 }),
  thing('sack', 'Eelskin sack', { heron: 1 }, { capacityCoins: 100 }),
  thing('knife', 'Gutting knife', { heron: 4 }),
  thing('far-lens', 'Lens of far fens', { heron: 90 }, { startsUnidentified: true, stack: 3, appearsAs: 'Cloudy lens', description: 'It sees the far fens.' }),
  thing('long-horn', LONG_NAME, { heron: 9 }, { startsUnidentified: true, appearsAs: 'Dented horn' }),
  thing('skiff', 'Reed skiff', { from: { heron: 2 }, to: { heron: 9 } }),
  thing('mending', 'Net mending', 'by the job'),
  thing('pearl', 'River pearl', { crown: 3 }, { gmOnly: ['value'] }),
];
const SMITH: Row = {
  id: 'marl',
  name: 'Marl the smith',
  locationId: 'reed-smithy',
  trades: [
    {
      id: 'blades',
      name: 'Blades',
      goods: [{ itemId: 'knife', inStock: true }],
      makes: [
        { id: 'plain', name: 'Plain' },
        { id: 'bright', name: 'Bright', factor: 300, conditionId: 'bright' },
        { id: 'claimed', name: 'Claimed', conditionId: 'rook-claimed' },
        { id: 'odd', name: 'Odd' },
      ],
    },
    { id: 'finds', name: 'Finds', goods: [{ itemId: 'far-lens', inStock: true, price: { heron: 9 } }, { itemId: 'knife', inStock: false }] },
  ],
};

const PLACES: Row[] = [...heron(), { id: 'market', name: TOWN, type: 'location', settlement: { size: 'Village' } }, { id: 'reed-smithy', name: SMITHY.name, type: 'location', parentId: 'market', offers: 'shop' }];
/** The pack's other parts; `gone`: the items of these ids are not in it; `smith`: what else the smith's entry says; `more`: more items. */
const partsWithout = (gone: readonly string[] = [], smith: Row = {}, more: readonly Row[] = []): Row => ({
  items: [...ITEMS.filter((item) => !gone.includes(String(item.id))), ...more],
  conditions: [{ id: 'bright', name: 'Bright', appliesTo: 'item', notes: 'It shines.' }, { id: 'rook-claimed', name: 'Rook-claimed', appliesTo: 'item', appearsAs: 'Uneasy', gmOnly: ['name'] }],
  shops: [{ ...SMITH, ...smith }],
  rulesSets: [{ id: 'fen-rules', name: 'Fen rules', currency: CURRENCY, settlement: { services: [{ id: 'general', name: STALL.name, kind: 'buy' }] } }],
});
/** An Update of the pack in which these items are gone, and the smith's entry says this too. */
export const updateWithout = (ctx: ScenarioContext, m: Market, gone: readonly string[], smith: Row = {}): Promise<unknown> =>
  ctx.as('gm', updatePack, { packId: m.h.packId, ownerUserId: ctx.who('gm').userId, pack: heronPack(PLACES, partsWithout(gone, smith)) });

export interface Buying extends Market {
  smith: TownShopRef;
  stall: TownShopRef;
}

/** Everyone in town, Wren at the smith's with these coins; every make but the odd one is open. `items`: more things of the pack. */
export async function buying(ctx: ScenarioContext, coins: Coins = { crown: 2, heron: 5 }, items: readonly Row[] = []): Promise<Buying> {
  const h = await atTheHeron(ctx, PLACES, partsWithout([], {}, items));
  const market = await h.place('market', { settlement: { size: 'Village' } });
  const hut = await h.place('hut');
  await arrive(ctx, market);
  const at = { campaignId: h.campaign.id, townId: market.id };
  const m: Buying = { h, market, hut, smith: { ...at, shop: merchantShop('marl') }, stall: { ...at, shop: commonShop('general') } };
  await endTrip(ctx, m);
  await eye(ctx, m, SMITHY, true);
  for (const make of ['plain', 'bright', 'claimed']) await ctx.as('gm', showShopMake, { ...m.smith, trade: 'blades', make, shown: true });
  if (Object.keys(coins).length > 0) await ctx.as('gm', addCoin, { to: carrierOf(h.wren), coins });
  await go(ctx, 'playerA', m, [h.wren], SMITHY);
  return m;
}

export const carrierOf = (c: CharacterHandle): CarrierRef => ({ campaignId: c.campaignId, actorId: c.id, locationId: null, ownerUserId: c.ownerId, archived: false });
export const buyerOf = (c: CharacterHandle) => ({ id: c.id, campaignId: c.campaignId, ownerUserId: c.ownerId });

/** One row of a shop as the character's player reads it, by its name and make. */
export async function rowAt(ctx: ScenarioContext, m: Buying, name: string, { key = STALL.key, make = '', who = 'playerA' as Who, character = m.h.wren } = {}): Promise<{ trade: string; row: OpenShopRow }> {
  const shop = await ctx.read(who, async (db) => (await loadOpenShop(db, { campaignId: m.h.campaign.id, who: character.id, key }))?.shop);
  for (const trade of shop?.trades ?? []) for (const row of trade.rows) if (row.name === name && row.make === make) return { trade: trade.id, row };
  throw new Error(`${name} is not in the shop (${ctx.side})`);
}
/** Wren's purchase of a row as Player A reads it now. */
export async function purchase(ctx: ScenarioContext, m: Buying, name: string, count = 1, where: { key?: string; make?: string } = {}): Promise<Purchase> {
  const { trade, row } = await rowAt(ctx, m, name, where);
  return { buyer: buyerOf(m.h.wren), key: where.key ?? STALL.key, trade, make: row.make, ref: row.ref, count, price: row.price ?? {} };
}
export const buy = (ctx: ScenarioContext, who: Who, asked: Purchase): Promise<PurchaseOutcome> => ctx.as(who, buyInShop, asked);
/** A purchase that must succeed: the id of its line. */
export async function bought(ctx: ScenarioContext, who: Who, asked: Purchase): Promise<string> {
  const done = await buy(ctx, who, asked);
  if (!done.bought) throw new Error(`Not bought (${ctx.side}): ${done.message}`);
  return done.lineId;
}
/** The words of a refusal that is no answer of the purchase's own; null when it went through. */
export const refusal = (run: Promise<unknown>): Promise<string | null> => run.then(() => null, (error: Error) => error.message.replace(/^.*?\((stand-in|database)\): (failed, )?/, ''));

export const coinsOf = async (ctx: ScenarioContext, c: CharacterHandle): Promise<Coins> => (await ctx.stored('purses', { actor_id: c.id }))[0]!.coins as Coins;
/** What a character carries: each line's name and count. */
export const packOf = async (ctx: ScenarioContext, c: CharacterHandle): Promise<string[]> => (await ctx.stored('inventory_lines', { actor_id: c.id })).map((l) => `${String(l.name)} ×${Number(l.qty)}`).sort();

/** Undo of the newest purchase on that line, as the log offers it: null, or why not. */
export const undoBuy = async (ctx: ScenarioContext, who: Who, m: Buying, line: string, table = 'inventory_lines'): Promise<string | null> => {
  const campaignId = m.h.campaign.id;
  return refusal(ctx.undo(who, { campaignId, eventId: await newestLine(ctx, { campaignId, table, id: line }, 'shop.buy') }));
};
/** The sentences of a person's log, the newest first, with every level. */
export const sentences = (ctx: ScenarioContext, who: Who, m: Market): Promise<string[]> =>
  ctx.read(who, async (db, user) => {
    const [log, names] = await Promise.all([loadLog(db, m.h.campaign.id, { verbose: true }), loadLogNames(db, m.h.campaign.id, user.id)]);
    const registry = createAppRegistry();
    const eventTypes = new Map(log!.events.map((e) => [e.id, e.type]));
    return groupEntries(log!.events).map((entry) => describeEntry(entry, { ...names!, eventTypes }, registry));
  });
