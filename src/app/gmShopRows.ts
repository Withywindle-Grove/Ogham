// What the GM's pop-up of a town's shop draws (#2260; GmTownShopPopUp.tsx), and its words. Pure.
import { oldIdsByEntry } from '../modules/library/renamedChoices.ts';
import { readTownPrice, shopBuys, shopTrades, type ShopBuys } from '../modules/library/packShops.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { entryByRef, type ResolvedEntry } from '../modules/library/stack.ts';
import { priceWords, type Denomination } from '../modules/inventory/coinWords.ts';
import type { ItemCopy } from '../modules/inventory/inventory.ts';
import type { TownPlaceRef } from '../modules/expedition/town.ts';
import type { GmShopAsk } from '../modules/requests/townOrders.ts';
import { readAvailability } from '../modules/requests/shopStock.ts';
import { merchantShop, type TownShop, type TownShopRow } from '../modules/requests/townShops.ts';
import { makeLineOf, type ShopRow } from './shopRows.ts';

export const GM_SHOP_WORDS = {
  inStock: 'In stock',
  price: 'Price',
  ask: 'Ask',
  free: 'Free',
  buys: 'Buys used items',
  noShare: 'Set',
  add: 'Add an item',
  has: 'In this shop',
  hiddenServices: 'Hidden services',
  offline: ['You’re offline', 'The shop needs a connection. Nothing changed.'],
  noShop: 'This town has no such shop.',
  notSold: 'A town like this doesn’t sell it, unless you put it in stock.',
} as const;

/** The pack's merchant at a place of a town, or a common shop of the setting, as its commands name it. */
export interface ShopAt {
  /** `merchantShop(id)` or `commonShop(id)`. */
  shop: string;
  /** The place's own entry and the merchant's; null for a common shop. */
  place: ResolvedEntry | null;
  merchant: ResolvedEntry | null;
  /** The place as the town's list holds it, for its eye. */
  listed: TownPlaceRef;
  mapNumber: string;
}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/**
 * The shop behind a row of the town's names (`TownName.key`): of two merchants at one place the first by the pack's id, as
 * players read it. Null: the pack has no merchant there.
 */
export function shopAt(shopKey: string, packId: string | null, setting: CampaignSetting | null): ShopAt | null {
  if (shopKey.startsWith('service:')) {
    const services = (setting?.rulesSets ?? []).flatMap((rules) => (rules.settlement as { services?: { id?: unknown; name?: unknown }[] } | undefined)?.services ?? []);
    const name = text(services.findLast((service) => `service:${text(service.id)}` === shopKey)?.name);
    return { shop: shopKey, place: null, merchant: null, listed: { key: shopKey, name, group: 'shop' }, mapNumber: '' };
  }
  const own = (setting?.ownEntries ?? setting?.all ?? []).filter((e) => e.packId === packId && !e.removed);
  const id = shopKey.slice('place:'.length);
  const place = entryByRef(own, 'location', id);
  if (!place) return null;
  const oldIds = oldIdsByEntry(own).get(`location/${place.packEntryId}`) ?? [];
  const merchant = own.filter((e) => e.kind === 'shop' && [place.packEntryId, ...oldIds].includes(text(e.data.locationId))).sort((a, b) => (a.packEntryId < b.packEntryId ? -1 : 1))[0];
  if (!merchant) return null;
  return { shop: merchantShop(merchant.packEntryId), place, merchant, listed: { key: `place:${place.packEntryId}`, name: place.name, group: 'shop', oldKeys: oldIds.map((old) => `place:${old}`) }, mapNumber: text(place.data.key) };
}

/** A row of the shop as the GM reads it, with what the setting holds of the thing. */
export interface GmShopRow extends TownShopRow, Pick<ShopRow, 'item' | 'makeLine'> {
  /** Its own key on the screen. */
  id: string;
  trade: string;
  /** Where the shop has no price of its own (Ask), what the book says of one: "by the job", or a hidden thing's worth. */
  bookSays: string;
  /** The GM's alone (twn-45): the chance, how rare it is, where it is sold. */
  gmLines: { label: string; value: string }[];
}

/** A thing the GM made, as the item pop-up reads an item. */
const madeItem = (made: Record<string, unknown> | ItemCopy): ShopRow['item'] => {
  const { details, ...own } = made as Record<string, unknown>;
  return { name: text(own.name), data: { ...(details as Record<string, unknown> | undefined), ...own } };
};

export function gmShopRows(shop: TownShop | null, at: ShopAt | null, setting: CampaignSetting | null, coins: readonly Denomination[]): GmShopRow[] {
  const keys = new Set(coins.map((coin) => coin.key));
  const ownPrices = new Map(at?.merchant ? shopTrades(at.merchant.data, keys).flatMap((trade) => trade.goods.map((good) => [JSON.stringify([trade.id, good.itemId]), good.price] as const)) : []);
  return (shop?.trades ?? []).flatMap((trade) =>
    trade.rows.map((row) => {
      const item = row.made ? madeItem(row.made) : ((setting && entryByRef(setting.items, 'item', row.itemId)) ?? null);
      const price = row.usualPrice ? null : (ownPrices.get(JSON.stringify([trade.id, row.itemId])) ?? readTownPrice(item?.data.value, keys));
      const said = readAvailability(row.availability);
      return {
        ...row,
        id: JSON.stringify([trade.id, row.make, row.itemId]),
        trade: trade.id,
        item: item && { ...item, data: { ...item.data, availability: row.availability ?? item.data.availability } },
        makeLine: makeLineOf(trade.makes.find((make) => make.id === row.make), setting),
        bookSays: !price ? '' : 'ask' in price ? price.ask : priceWords(coins, price.coins),
        gmLines: [
          ...(said?.chance ? [{ label: 'Chance', value: said.chance.toLowerCase() === 'always' ? 'Always' : said.chance }] : []),
          ...(row.sold ? [] : [{ label: 'This town', value: GM_SHOP_WORDS.notSold }]),
        ],
      };
    }),
  );
}

/** What the book says of the used items this merchant buys: words that the switch and the share cannot hold (twn-58). */
export const buysOf = (at: ShopAt | null): ShopBuys | null => (at?.merchant ? shopBuys(at.merchant.data) : null);

/** An order at this shop, as its row reads. */
export interface OrderRow {
  id: string;
  name: string;
  words: string;
  price: GmShopAsk['price'];
  thing: Pick<ShopRow, 'name' | 'note' | 'item' | 'makeLine'>;
}

/** The orders of one trade and make: "Ordered by Wren, ready day 21". `keys`: the shop's in the town's names, its old ones too; `dayOf`: the day of a time on the clock. */
export function orderRows(asks: readonly GmShopAsk[], where: { townId: string; keys: readonly string[]; trade: string; make: string }, rows: readonly GmShopRow[], names: ReadonlyMap<string, string>, dayOf: ((seconds: number) => number) | null): OrderRow[] {
  return asks
    .filter((ask) => ask.state === 'order' && ask.townId === where.townId && where.keys.includes(ask.at.key) && ask.at.trade === where.trade && (ask.make?.id ?? '') === where.make)
    .map((ask) => {
      const name = ask.trueName ?? ask.name;
      const row = rows.find((r) => r.trade === where.trade && r.make === where.make && r.itemId === ask.itemId);
      const when = ask.ready ? ', ready now' : ask.readyAt !== null && dayOf ? `, ready day ${dayOf(ask.readyAt)}` : '';
      return {
        id: ask.id,
        name: `${name}${ask.count > 1 ? ` ×${ask.count}` : ''}`,
        words: `Ordered by ${names.get(ask.actorId) ?? 'a character'}${when}`,
        price: ask.price,
        thing: { name, note: row?.note ?? '', item: ask.made ? madeItem(ask.made) : (row?.item ?? null), makeLine: row?.makeLine ?? null },
      };
    });
}
