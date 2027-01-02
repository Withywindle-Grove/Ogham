// A price that is an Ask, in the setting's coin words (#571): a shop's, as the player's shop and the GM's draw it, and a
// service's. Invented names and coins.
import { describe, expect, it } from 'vitest';
import { denominationsOf } from '../modules/inventory/coinWords.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import type { OpenShop, TownShop } from '../modules/requests/townShops.ts';
import { CURRENCY } from '../testing/townPriceCases.ts';
import { gmShopRows, type ShopAt } from './gmShopRows.ts';
import { askShown } from './serviceWords.ts';
import { shopRows } from './shopRows.ts';

const coins = denominationsOf([{ currency: CURRENCY }]);
const all = [{ kind: 'item', packId: 'p1', packEntryId: 'skiff', name: 'Reed skiff', data: { value: { from: { heron: 1200 }, to: { crown: 200 } } } }];
const setting = { items: all, all } as unknown as CampaignSetting;
const row = { name: 'Reed skiff', make: '', note: '', price: null, inStock: true };
const trade = { id: 'goods', name: 'Goods', icon: '', specialWork: '', makes: [] };

describe('a price with two ends in a shop', () => {
  // Purpose (#571): the player's row names the coins as the setting does, with the comma, never by the pack's key.
  it('says the coins’ names to a player', () => {
    const shop: OpenShop = { name: 'Stores', rule: '', buys: false, trades: [{ ...trade, rows: [{ ...row, ref: 'skiff' }] }], orders: [] };
    expect(shopRows(shop, setting, coins, true).map((r) => r.bookPrice)).toEqual(['1,200 herons to 200 crowns']);
  });

  // Purpose (#571): "The book says" on the GM's price form names them too, for the item's own price and for the merchant's.
  it('says them to the GM, also for the merchant’s own price', () => {
    const shop: TownShop = {
      name: 'Marl', rule: '', buys: false, share: null, usualShare: null,
      trades: [{ ...trade, rows: [{ ...row, itemId: 'skiff', usualPrice: null, priceSet: false, usualStock: true, stockSet: false, sold: true, availability: null, added: false, made: null }] }],
    };
    const says = (at: ShopAt | null) => gmShopRows(shop, at, setting, coins).map((r) => r.bookSays);
    expect(says(null)).toEqual(['1,200 herons to 200 crowns']);
    const merchant = { data: { stock: [{ itemId: 'skiff', price: { from: { heron: 3 } } }] } };
    expect(says({ merchant } as unknown as ShopAt)).toEqual(['from 3 herons']);
  });
});

describe('the price of a service that is an Ask', () => {
  // Purpose (#571): coins the setting has are named as it names them, and stay with their number; the book's words, and a coin the setting lacks, stay as written.
  it.each([
    [{ from: { heron: 1200 }, to: { crown: 200 } }, '1,200\u00a0herons to 200\u00a0crowns'], [{ to: { heron: 3 } }, 'up to 3\u00a0herons'], [{ from: 'a song' }, 'from a song'],
    [{ shell: 3 }, '3\u00a0shell'], ['Ask the scribe', 'Ask the scribe'], ['', ''],
  ])('%j reads "%s"', (ask, words) => {
    expect(askShown(coins, ask)).toBe(words);
  });
});
