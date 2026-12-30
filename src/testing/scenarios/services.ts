// The world of the services in a town (#2264; townServices.scenario.ts, townServicesHidden.scenario.ts,
// townServicesUndo.scenario.ts): the expedition ended in a market town whose prices are three times the book's. Wren (Player
// A's) stands in the Quill House, which offers services, with some coin; Ash (Player B's) on the town's own page. The town
// has a shop with hidden lines alone, an inn, a hall whose only line is hidden, and common services of the setting. Every
// name is invented.
import type { TownPlaceRef } from '../../modules/expedition/town.ts';
import { serviceRowId, showBookRow } from '../../modules/expedition/bookRowShows.ts';
import { addCoin, type Coins } from '../../modules/inventory/purse.ts';
import { updatePack } from '../../modules/library/library.ts';
import { buyInShop, type PurchaseOutcome, type ServicePurchase } from '../../modules/requests/townShopBuy.ts';
import { loadGmServices, loadOpenServices, payForService, type GmServices, type OpenServices, type ServiceOutcome, type ServicePayment, type ServiceRow } from '../../modules/requests/townServices.ts';
import { CURRENCY } from '../townPriceCases.ts';
import { buyerOf, carrierOf, type Buying } from './buying.ts';
import { arrive, atTheHeron, heron, heronPack } from './heron.ts';
import { endTrip, go } from './inTown.ts';
import type { CharacterHandle, Row } from './sceneBuilder.ts';
import type { ScenarioContext, Who } from './scenario.ts';
import { eye, type Market, TOWN } from './stiltMarket.ts';

const ref = (id: string, name: string, group: TownPlaceRef['group'] = 'other'): TownPlaceRef => ({ key: `place:${id}`, name, group });
export const QUILL = ref('quill-house', 'The Quill House');
/** A shop, and no more: its merchant's service lines are both hidden, one with an item and one with none. */
export const NETS = ref('net-stall', 'The Net Stall', 'shop');
export const INN = ref('heron-rest', 'The Heron Rest');
/** It offers services, and its one line is hidden. */
export const HALL = ref('moot-hall', 'The Moot Hall');
/** It offers services, and nobody was told of it. */
export const DEN = ref('owl-den', 'The Owl Den');
const common = (id: string, name: string): TownPlaceRef => ({ key: `service:${id}`, name, group: 'other' });
export const TELLER = common('teller', 'Bone teller');
export const VAULT = common('vault', 'Reed vault');
export const LENDER = common('lender', 'Coin lender');

export const FORGED = serviceRowId('scribe', 'forged-seal');
export const WHISPER = serviceRowId('scribe', 'whisper');
/** Words, ids and prices of what no player reads: the hidden lines, the place that nobody was told of, and a thing's true name. */
export const HIDDEN_LINES = ['Forged seal', 'forged-seal', '551', 'Whispered name', 'whisper', '662', 'Tarred map', 'tarred-map', 'Back room', 'back-room', 'Moot oath', 'moot-oath', '773'];
export const DEN_WORDS = ['Owl Den', 'owl-den', 'Owl feather reading', 'owl-reading', '884'];
export const TRUE_NAME = ['far fens', 'It sees'];

const place = (id: string, name: string, extra: Row): Row => ({ id, name, type: 'location', parentId: 'market', ...extra });
const PLACES: Row[] = [
  { id: 'market', name: TOWN, type: 'location', settlement: { size: 'Village', prices: { text: 'Everything is dear.', factor: 300 } } },
  place('quill-house', QUILL.name, { offers: 'service' }),
  place('net-stall', NETS.name, { offers: 'shop' }),
  place('heron-rest', INN.name, { offers: ['lodging'], quality: 'common' }),
  place('moot-hall', HALL.name, { offers: 'service' }),
  place('owl-den', DEN.name, { offers: 'service' }),
];
const thing = (id: string, name: string, value: Coins, extra: Row = {}): Row => ({ id, name, category: 'gear', value, ...extra });
const ITEMS: Row[] = [
  thing('ink', 'Oak ink', { heron: 1 }, { stack: 10, per: 'pot' }),
  thing('quill', 'Goose quill', { heron: 1 }, { bundle: 6, unitName: 'Goose quill', stack: 20 }),
  thing('far-lens', 'Lens of far fens', { heron: 90 }, { startsUnidentified: true, appearsAs: 'Cloudy lens', description: 'It sees the far fens.' }),
  thing('seal', 'Wax seal', { heron: 2 }),
  thing('linen', 'Clean linen', { heron: 2 }, { category: 'lodging', establishment: 'fancy', innList: 'lodging' }),
  thing('rope', 'Tarred rope', { heron: 2 }),
];
const SCRIBE: Row[] = [
  { id: 'letter', name: 'A letter written', price: { heron: 2 }, per: 'page', note: 'In a fair hand.' },
  { id: 'reading', name: 'A letter read', price: 'Ask the scribe' },
  { id: 'map-copy', name: 'A map copied', price: { from: { heron: 2 }, to: { heron: 9 } } },
  { id: 'advice', name: 'Blotted advice', price: { heron: 0 } },
  { id: 'gossip', name: 'Gossip' },
  { id: 'ink', name: 'A pot of ink', itemId: 'ink' },
  { id: 'quills', name: 'Cut quills', itemId: 'quill', price: { heron: 3 } },
  { id: 'lens', name: 'An odd glass', itemId: 'far-lens', price: { heron: 4 } },
  { id: 'linen', name: 'Linen pressed', itemId: 'linen', price: { heron: 1 } },
  { id: 'supper', name: 'Supper at the desk', itemId: 'seal', innList: 'food', price: { heron: 1 } },
  { id: 'mend', name: 'A page mended', itemId: 'ink', price: { heron: 1 }, onItem: true },
  { id: 'forged-seal', name: 'Forged seal', itemId: 'seal', price: { bit: 551 }, special: true },
  { id: 'whisper', name: 'Whispered name', price: { bit: 662 }, special: true },
];
const shop = (id: string, locationId: string, services: Row[]): Row => ({ id, name: `The keeper of ${id}`, locationId, services });
const NET_LINES: Row[] = [{ id: 'tarred-map', name: 'Tarred map', itemId: 'seal', price: { bit: 773 }, special: true }, { id: 'back-room', name: 'Back room', price: { bit: 773 }, special: true }];
const COMMON: Row[] = [
  { id: 'teller', name: TELLER.name, kind: 'identify', price: { heron: 3 }, per: 'item', note: 'She throws the bones.' },
  { id: 'vault', name: VAULT.name, kind: 'store', fee: { percent: 2 } },
  { id: 'lender', name: LENDER.name, kind: 'loan', itemId: 'ink' },
  { id: 'scales', name: 'The scales', kind: 'change' },
  { id: 'general', name: 'General goods', kind: 'buy' },
];
/** The pack's other parts. `scribe`: the lines of the Quill House; `nets`: those of the shop. */
const parts = ({ scribe = SCRIBE, nets = NET_LINES } = {}): Row => ({
  items: ITEMS,
  shops: [
    shop('scribe', 'quill-house', scribe),
    shop('nets', 'net-stall', nets),
    shop('host', 'heron-rest', [{ id: 'bath', name: 'A hot bath', price: { bit: 5 } }, { id: 'rope', name: 'A rope', itemId: 'rope' }, { id: 'net-mend', name: 'A net mended', price: { heron: 1 }, onItem: true }]),
    shop('clerk', 'moot-hall', [{ id: 'moot-oath', name: 'Moot oath', price: { bit: 773 }, special: true }]),
    shop('owl', 'owl-den', [{ id: 'owl-reading', name: 'Owl feather reading', price: { bit: 884 } }]),
  ],
  rulesSets: [{ id: 'fen-rules', name: 'Fen rules', currency: CURRENCY, betweenAdventures: { coinChanging: true }, settlement: { services: COMMON } }],
});

/** Everyone in town, Wren in the Quill House with these coins; every place but the Owl Den is named to the players. */
export async function atTheScribe(ctx: ScenarioContext, coins: Coins = { crown: 2, heron: 5 }): Promise<Buying> {
  const h = await atTheHeron(ctx, [...heron(), ...PLACES], parts());
  const market = await h.place('market', { settlement: { size: 'Village' } });
  const hut = await h.place('hut');
  await arrive(ctx, market);
  const at = { campaignId: h.campaign.id, townId: market.id, shop: 'shop:scribe' };
  const m: Buying = { h, market, hut, smith: at, stall: at };
  await endTrip(ctx, m);
  for (const open of [QUILL, NETS, INN, HALL]) await eye(ctx, m, open, true);
  if (Object.keys(coins).length > 0) await ctx.as('gm', addCoin, { to: carrierOf(h.wren), coins });
  await go(ctx, 'playerA', m, [h.wren], QUILL);
  return m;
}
/** An Update of the pack in which these lines of the scribe name no item any more, the shop has these lines, the scribe has these lines too, or the scribe's lines and the places of these names are gone. */
export async function update(ctx: ScenarioContext, m: Market, { noItem = [] as string[], nets = NET_LINES, more = [] as Row[], gone = [] as string[] } = {}): Promise<void> {
  const stays = (row: Row) => !gone.includes(String(row.name));
  const scribe = [...SCRIBE, ...more].filter(stays).map((line) => (noItem.includes(String(line.id)) ? Object.fromEntries(Object.entries(line).filter(([key]) => key !== 'itemId')) : line));
  await ctx.as('gm', updatePack, { packId: m.h.packId, ownerUserId: ctx.who('gm').userId, pack: heronPack([...heron(), ...PLACES.filter(stays)], parts({ scribe, nets })) });
}
/** The GM opens the eye of a line of a merchant, at its place. */
export async function openLine(ctx: ScenarioContext, m: Market, at: TownPlaceRef, rowId: string): Promise<unknown> {
  const entry = at.key.slice('place:'.length);
  const [made] = await ctx.stored('places', { campaign_id: m.h.campaign.id, pack_entry_id: entry });
  return ctx.as('gm', showBookRow, { campaignId: m.h.campaign.id, placeId: String((made ?? (await m.h.place(entry))).id), group: 1, rowId });
}

export const servicesFor = (ctx: ScenarioContext, m: Market, { who = 'playerA' as Who, character = m.h.wren, at = QUILL, asPlayer = undefined as Who | undefined } = {}): Promise<OpenServices | null> =>
  ctx.read(who, async (db) => {
    const read = await loadOpenServices(db, { campaignId: m.h.campaign.id, who: character.id, key: at.key }, asPlayer ? ctx.who(asPlayer).userId : undefined);
    if (!read) throw new Error(`The services could not be read (${ctx.side})`);
    return read.services;
  });
export const gmServices = (ctx: ScenarioContext, m: Market, at = QUILL, who: Who = 'gm'): Promise<GmServices | null> =>
  ctx.read(who, async (db) => {
    const read = await loadGmServices(db, { campaignId: m.h.campaign.id, townId: m.market.id, key: at.key });
    if (!read) throw new Error(`The GM's services could not be read (${ctx.side})`);
    return read.services;
  });

/** A line as Player A reads it now, as the ask that its button sends. */
export async function askFor(ctx: ScenarioContext, m: Market, name: string, { at = QUILL, count = 1, buyer = m.h.wren as CharacterHandle } = {}): Promise<ServicePayment> {
  const row: ServiceRow | undefined = (await servicesFor(ctx, m, { at }))?.rows.find((r) => r.name === name);
  if (!row) throw new Error(`${name} is not among the services (${ctx.side})`);
  return { buyer: buyerOf(buyer), key: at.key, ref: row.ref, price: row.price ?? {}, count };
}
export const pay = (ctx: ScenarioContext, who: Who, asked: ServicePayment): Promise<ServiceOutcome> => ctx.as(who, payForService, asked);
/** The same ask, as the button of a line that sells a thing sends it. */
export const buyThing = (ctx: ScenarioContext, who: Who, { ref: service, ...asked }: ServicePayment, where: Pick<ServicePurchase, 'containerLineId' | 'equipped'> = {}): Promise<PurchaseOutcome> =>
  ctx.as(who, buyInShop, { ...asked, service, ...where });
/** A purchase that must succeed: the id of its line. */
export async function boughtThing(ctx: ScenarioContext, who: Who, asked: ServicePayment): Promise<string> {
  const done = await buyThing(ctx, who, asked);
  if (!done.bought) throw new Error(`Not bought (${ctx.side}): ${done.message}`);
  return done.lineId;
}
