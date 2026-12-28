// What the GM sets in a town's shop, with the row each command answers (#2257; answeredRows.ts). Every name is invented
// (hard rule 2).
import { addShopItem, commonShop, setShopBuying, setShopPrice, setShopStock, showShopMake, merchantShop, type TownShopRef } from '../../modules/requests/townShops.ts';
import { rowCase, type RowCase, type RowWorld } from '../answeredRows.ts';

/** A town with a general shop, and Marl's forge in it: a knife in a plain make. */
function town(w: RowWorld, shop = merchantShop('marl')): TownShopRef {
  const t = w.fake.tables;
  const entry = (kind: string, id: string, data: Record<string, unknown>) => t.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-forge', kind, pack_entry_id: id, name: id, data: { id, name: id, ...data } });
  t.packs.push({ id: 'pack-forge', owner_user_id: w.gm.id, campaign_id: null, name: 'The forge', version: '0.1', kind: 'setting', format_version: 4, source: '', notes: '', updated_at: '2026-12-28T12:00:00Z', extra_meta: {} });
  t.campaign_packs.push({ id: 'link-forge', campaign_id: w.campaignId, pack_id: 'pack-forge', pack_name: 'The forge', option_choices: {}, overrides: {}, priority: 1 });
  entry('rulesSet', 'rules', { currency: [{ key: 'heron', valueInBase: 1 }], settlement: { services: [{ id: 'general', name: 'General goods', kind: 'buy' }] } });
  for (const id of ['knife', 'rope']) entry('item', id, { category: 'gear', value: { heron: 5 } });
  entry('location', 'market', { type: 'settlement' });
  entry('shop', 'marl', { locationId: 'market', trades: [{ id: 'blades', name: 'Blades', goods: [{ itemId: 'knife' }], makes: [{ id: 'plain', name: 'Plain' }] }] });
  t.places.push({ id: 'place-market', campaign_id: w.campaignId, name: 'Moth Market', pack_id: 'pack-forge', pack_entry_id: 'market', safety: 'safe', settlement: null, town: {}, undone: false, version: 1 });
  return { campaignId: w.campaignId, townId: 'place-market', shop };
}
const knife = { trade: 'blades', make: 'plain', itemId: 'knife' };

export const TOWN_SHOP_ROW_CASES: RowCase[] = [
  rowCase("the GM puts an item out of stock at a merchant's", setShopStock, 'gm', (w) => ({ ...town(w), ...knife, inStock: false }), { table: 'town_shop_marks' }),
  rowCase('the GM sets a price at the general shop', setShopPrice, 'gm', (w) => ({ ...town(w, commonShop('general')), trade: 'goods', make: '', itemId: 'rope', price: { heron: 2 } }), { table: 'town_shop_marks' }),
  rowCase('the GM opens the eye of a make', showShopMake, 'gm', (w) => ({ ...town(w), trade: 'blades', make: 'plain', shown: true }), { table: 'town_shop_marks' }),
  rowCase('the GM sets the share a shop pays', setShopBuying, 'gm', (w) => ({ ...town(w), set: { share: 40 } }), { table: 'town_shop_marks' }),
  rowCase('the GM adds an item to a shop', addShopItem, 'gm', (w) => ({ ...town(w), trade: 'blades', make: 'plain', add: { itemId: 'rope' } }), { table: 'town_shop_marks' }),
];
