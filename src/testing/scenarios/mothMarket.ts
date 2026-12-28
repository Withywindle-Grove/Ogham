// The towns of the shop scenarios (#2257; townShops.scenario.ts) and of the database's own tests
// (supabase/tests/town-2257-prices-and-stock.test.ts): a market town, a hamlet and a town whose size nobody wrote, one
// general shop of the setting in all three, and one merchant in the market town. Invented names and coins.
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson, type ReadPack } from '../../modules/library/packFile.ts';
import { commonShop, loadTownShop, merchantShop, type TownShop, type TownShopRef, type TownShopRow } from '../../modules/requests/townShops.ts';
import { CURRENCY, TOWN_PRICE_CASES } from '../townPriceCases.ts';
import type { ScenarioContext, Who } from './scenario.ts';
import type { CampaignHandle, Row } from './sceneBuilder.ts';

/** What the market does to prices, in the book's words. */
export const MARKET_RULE = 'Boats cost double at the market, and no beast is sold.';

const thing = (id: string, name: string, extra: Row = {}): Row => ({ id, name, category: 'gear', value: { heron: 5 }, ...extra });
const ITEMS: Row[] = [
  // The general shop's, by where they are sold.
  thing('twine', 'Tarred twine'),
  thing('lamp', 'Lantern', { availability: { where: ['Hamlet', 'Market'] } }),
  thing('silk', 'Marsh silk', { availability: { where: ['City'] } }),
  thing('salt', 'Salt block', { availability: { chance: 'always' } }),
  thing('pearl', 'River pearl', { availability: { where: ['Market'], chance: '2-in-6' } }),
  thing('sluice', 'Sluice gate', { availability: 'only by the canals' }),
  thing('skiff', 'Reed skiff', { category: 'boats' }),
  thing('goat', 'Marsh goat', { category: 'beasts' }),
  thing('heron-kite', 'Heron kite', { category: 'toys' }),
  thing('eel-kite', 'Eel kite', { category: 'toys' }),
  // Never in a common shop: magic, the pack's own no, and an inn's list.
  thing('ring', 'Ring of the stilled heron', { category: 'magic-ring' }),
  thing('relic', 'Chapel relic', { forSale: false }),
  thing('bunk', 'A bunk by the door', { establishment: 'common', innList: 'lodging' }),
  thing('eel-pie', 'Eel pie', { establishment: 'poor', innList: 'food' }),
  // Its price would say what it is, so it is an Ask.
  thing('lens', 'Lens of far fens', { startsUnidentified: true, appearsAs: 'Cloudy lens' }),
  // The merchant's.
  thing('knife', 'Gutting knife', { category: 'blades' }),
  thing('spear', 'Eel spear', { category: 'blades' }),
  thing('pick', 'Reed pick', { availability: { where: ['City'] } }),
];

const MERCHANT: Row = {
  id: 'marl',
  name: 'Marl the smith',
  locationId: 'smithy',
  buys: { share: 40, text: 'Old iron only' },
  trades: [
    {
      id: 'blades',
      name: 'Blades',
      icon: 'sword',
      specialWork: 'A week for special work',
      goods: [{ itemId: 'knife', inStock: true, note: 'Bone grip' }, { itemId: 'spear', inStock: false }, { itemId: 'missing-thing' }],
      makes: [
        { id: 'plain', name: 'Plain' },
        { id: 'silvered', name: 'Silvered', factor: 300, conditionId: 'silvered', note: 'Cuts what iron does not', inStock: ['spear'] },
        { id: 'blessed', name: 'Blessed 7k', price: { crown: 9 }, items: ['knife'], inStock: false },
      ],
    },
    { id: 'tools', name: 'Tools', goods: [{ itemId: 'pick' }, { itemId: 'twine', inStock: true, price: { bit: 8 } }, { itemId: 'goat', inStock: true }, { itemId: 'skiff' }, { itemId: 'pearl' }] },
  ],
};

/** The town of the cases with this rule on prices: "" for none. */
const ruleKey = (town: unknown) => (town === undefined ? '' : JSON.stringify(town));
const CASE_RULES = [...new Set(TOWN_PRICE_CASES.map((c) => ruleKey(c.town)))];

export function mothPack(): ReadPack {
  const settlement = (id: string, name: string, prices?: unknown): Row => ({ id, name, type: 'settlement', settlement: prices === undefined ? {} : { prices } });
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 4,
      meta: { id: 'moth-market', name: 'Moth market', version: '1.0.0' },
      rulesSets: [
        {
          id: 'moth-rules',
          name: 'Moth rules',
          currency: CURRENCY,
          settlement: {
            salePrice: { default: 50, byService: { stall: 30 } },
            services: [{ id: 'general', name: 'General goods', kind: 'buy' }, { id: 'stall', name: 'The stall', kind: 'buy' }, { id: 'ferry', name: 'The ferry', kind: 'info' }, { id: 'night', name: 'Night goods', kind: 'buy', option: 'night-market' }],
          },
        },
      ],
      options: [{ id: 'night-market', name: 'Night market', default: 'off', choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }] }],
      items: [...ITEMS, ...TOWN_PRICE_CASES.map((c, at): Row => ({ id: `case-${at}`, name: `Case ${at}`, category: c.kind ?? 'case', forSale: false, ...(c.item === undefined ? {} : { value: c.item }) }))],
      locations: [
        settlement('market', 'Moth Market', { text: MARKET_RULE, factors: { boats: 200 }, notSold: ['beasts'], onlySold: { toys: ['heron-kite'] } }),
        { id: 'smithy', name: 'The cold smithy', type: 'location', parentId: 'market' },
        settlement('hamlet', 'Fen End'),
        settlement('nowhere', 'Nowhere'),
        ...CASE_RULES.map((rule, at) => settlement(`rule-${at}`, `Rule ${at}`, rule ? JSON.parse(rule) : undefined)),
      ],
      shops: [
        MERCHANT,
        ...CASE_RULES.map((rule, town) => ({
          id: `shop-${town}`,
          name: `Shop ${town}`,
          locationId: `rule-${town}`,
          trades: TOWN_PRICE_CASES.flatMap((c, at) => (ruleKey(c.town) === rule ? [{ id: `case-${at}`, name: `Case ${at}`, goods: [{ itemId: `case-${at}`, ...c.line }], ...(c.make ? { makes: [{ id: 'make', name: 'Make', ...c.make }] } : {}) }] : [])),
        })),
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

export interface MothMarket {
  campaign: CampaignHandle;
  packId: string;
  /** The three towns, each with the general shop; and the market's merchant. */
  market: TownShopRef;
  hamlet: TownShopRef;
  nowhere: TownShopRef;
  marl: TownShopRef;
}

/** A campaign with the pack, and its three towns made from it. */
export async function atTheMarket(ctx: ScenarioContext): Promise<MothMarket> {
  const campaign = await ctx.build.campaign();
  const packId = await ctx.as('gm', importPack, { pack: mothPack() });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  const town = async (entry: string, name: string, size?: string) =>
    (await ctx.build.place(campaign, { name, pack_id: packId, pack_entry_id: entry, safety: 'safe', settlement: size ? { size } : null })).id;
  const at = (townId: string, shop = commonShop('general')): TownShopRef => ({ campaignId: campaign.id, townId, shop });
  const market = at(await town('market', 'Moth Market', 'Market'));
  return { campaign, packId, market, hamlet: at(await town('hamlet', 'Fen End', 'Hamlet')), nowhere: at(await town('nowhere', 'Nowhere')), marl: { ...market, shop: merchantShop('marl') } };
}

/** The shop of each case, in the order of the table: its town made, and the shop as the GM reads it. */
export async function casePrices(ctx: ScenarioContext, m: MothMarket): Promise<(TownShopRow | undefined)[]> {
  const shops: TownShop[] = [];
  for (const at of CASE_RULES.keys()) {
    const town = await ctx.build.place(m.campaign, { name: `Rule ${at}`, pack_id: m.packId, pack_entry_id: `rule-${at}`, safety: 'safe' });
    shops.push((await readShop(ctx, 'gm', { campaignId: m.campaign.id, townId: town.id, shop: merchantShop(`shop-${at}`) }))!);
  }
  return TOWN_PRICE_CASES.map((c, at) => shops[CASE_RULES.indexOf(ruleKey(c.town))]!.trades.find((t) => t.id === `case-${at}`)?.rows[0]);
}

export async function readShop(ctx: ScenarioContext, who: Who, ref: TownShopRef): Promise<TownShop | null> {
  const read = await ctx.read(who, (db) => loadTownShop(db, ref));
  if (!read) throw new Error(`The shop could not be read (${ctx.side})`);
  return read.shop;
}
/** One row of a shop, by its trade, make and item. */
export const rowOf = (shop: TownShop | null, trade: string, itemId: string, make = ''): TownShopRow | undefined => shop?.trades.find((t) => t.id === trade)?.rows.find((r) => r.itemId === itemId && r.make === make);
