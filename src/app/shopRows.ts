// What the pop-up of a town's shop draws of a shop as its player reads it (#2259; TownShopPopUp.tsx), and its words. Pure.
import type { Character } from '../modules/messages/messages.ts';
import type { Whereabouts } from '../modules/expedition/townWhere.ts';
import type { Denomination } from '../modules/inventory/coinWords.ts';
import { readTownPrice } from '../modules/library/packShops.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { entryByRef } from '../modules/library/stack.ts';
import type { NotBought } from '../modules/requests/townShopBuy.ts';
import type { OpenShop, OpenShopRow } from '../modules/requests/townShops.ts';

/** What a tap in a town says with no connection, where it does not pay (`SHOP_WORDS.offline`). */
export const OFFLINE_AGAIN = 'You’re offline. Try again when you’re back.';

export const SHOP_WORDS = {
  shop: 'Shop',
  reading: 'Reading the shop',
  unread: 'Couldn’t read this shop. Check your connection and try again.',
  unreadOffline: 'Couldn’t read this shop. You’re offline, and it needs a connection.',
  none: 'Nothing for sale today.',
  table: 'For sale today',
  makes: 'How it is made',
  inStock: 'In stock',
  notInStock: 'Not in stock',
  offline: 'You’re offline. Pay when you’re back.',
  bought: (name: string, count: number) => `Bought ${name}${count > 1 ? ` ×${count}` : ''}`,
  missing: (coins: string) => (coins ? `You need ${coins} more.` : 'You have too little coin.'),
} as const;

/** One row of the shop: what the read says, and what the setting holds of the thing for this reader. */
export interface ShopRow extends OpenShopRow {
  /** Its own key on the screen. */
  id: string;
  trade: string;
  /** The price in the book's words, where the shop takes the book's own and that is no sum of coins; '' otherwise. */
  bookPrice: string;
  /** The item's fields as this reader has them; null for a thing known by its face alone. */
  item: { name: string; data: Record<string, unknown>; packId?: string } | null;
  /** What its make does, a name and its words; null for a trade with none. */
  makeLine: { label: string; value: string } | null;
}

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** A make's name and what it does: its condition's words, else its own. */
export function makeLineOf(make: { name: string; note: string; conditionId: string } | undefined, setting: CampaignSetting | null): ShopRow['makeLine'] {
  if (!make) return null;
  const does = make.conditionId ? entryByRef(setting?.all ?? [], 'condition', make.conditionId) : undefined;
  return { label: make.name, value: text(does?.data.notes) || make.note };
}

/** `bookPrices`: a common shop, whose prices are the items' own (a merchant may have its own words, which are not sent). */
export function shopRows(shop: OpenShop | null, setting: CampaignSetting | null, coins: readonly Denomination[], bookPrices: boolean): ShopRow[] {
  const keys = new Set(coins.map((coin) => coin.key));
  return (shop?.trades ?? []).flatMap((trade) =>
    trade.rows.map((row) => {
      const item = row.ref && setting ? (entryByRef(setting.items, 'item', row.ref) ?? null) : null;
      const make = trade.makes.find((m) => m.id === row.make);
      const own = row.price === null && bookPrices && !shop?.rule && item ? readTownPrice(item.data.value, keys) : null;
      return {
        ...row,
        id: JSON.stringify([trade.id, row.make, row.ref]),
        trade: trade.id,
        bookPrice: own && 'ask' in own ? own.ask : '',
        item,
        makeLine: makeLineOf(make, setting),
      };
    }),
  );
}

/** The shop with the row as a refused purchase says it is now. */
export function rowAfter(shop: OpenShop, { trade, make, ref }: Pick<ShopRow, 'trade' | 'make' | 'ref'>, answer: NotBought): OpenShop {
  if (answer.why === 'coins') return shop;
  const now = answer.why === 'price' ? { price: answer.price } : { inStock: false };
  return { ...shop, trades: shop.trades.map((t) => (t.id === trade ? { ...t, rows: t.rows.map((r) => (r.make === make && r.ref === ref ? { ...r, ...now } : r)) } : t)) };
}

/** "Briar is here.", "Briar and Ash are here."; '' when nobody else is. */
export function whoIsHere(where: ReadonlyMap<string, Whereabouts>, townId: string, key: string, characters: readonly Pick<Character, 'id' | 'name'>[], reader: string | null): string {
  const names = characters.flatMap(({ id, name }) => {
    const at = where.get(id);
    return id !== reader && at?.townId === townId && at.at?.key === key ? [name] : [];
  });
  if (names.length < 2) return names[0] ? `${names[0]} is here.` : '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} are here.`;
}
