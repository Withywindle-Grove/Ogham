// The stand-in's copy of a town's shop (#2257; …_town_2257_prices_and_stock.sql). It reads the pack through the app's own
// readers, so the one table of cases (src/testing/townPriceCases.ts) holds the readers and the database to one answer.
// Held to the database by townShops.scenario.ts and townShopPlayers.scenario.ts (src/testing/scenarios/). The copies, checked by the function-lineage check:
// mirrors: private.town_price from 20270102000100_town_2257_prices_and_stock.sql
// mirrors: private.town_items from 20270102001610_town_2669_unidentified_weapons.sql
// mirrors: private.common_shop from 20270102000100_town_2257_prices_and_stock.sql
// mirrors: private.setting_sale_share from 20270102000100_town_2257_prices_and_stock.sql
// mirrors: private.town_shop from 20270102001610_town_2669_unidentified_weapons.sql
// mirrors: public.town_shop_for_gm from 20270102000100_town_2257_prices_and_stock.sql
// mirrors: private.town_seller from 20270102000480_town_2259_buy.sql
// mirrors: public.town_shop_for_players from 20270102001100_town_2261_orders.sql
// mirrors: public.set_in_town_shop from 20270102000530_town_2266_money_changer.sql
// mirrors: public.add_to_town_shop from 20270102000100_town_2257_prices_and_stock.sql
import { innRowOf, stackedList, townPricesOf } from '../../modules/expedition/townFields.ts';
import { denominationsOf } from '../../modules/inventory/coinWords.ts';
import { specText } from '../../modules/library/optionGate.ts';
import { plainTrimmed as text } from '../../modules/library/linkMarks.ts';
import { readTownPrice, shopBuys, shopTrades, type TownPrice, type TradeMake } from '../../modules/library/packShops.ts';
import { stockDefault } from '../../modules/requests/shopStock.ts';
import { saleShare } from '../../modules/requests/townRequests.ts';
import { entryInPlay, settledKeyOn } from './entriesInPlay.ts';
import { isObject } from './inventory.ts';

type Row = Record<string, unknown>;
type Tables = Record<string, Row[]>;
type Result = { data: unknown; error: { message: string; code?: string } | null };

/** What the stand-in gives the functions below. */
export interface TownShopParts<Tag> {
  newId(): string;
  isGm(campaign: unknown): boolean;
  isRetired(campaign: unknown): boolean;
  /** What every write in a retired campaign answers. */
  retired: Result;
  /** The row that this same request made (private.made_by_request). */
  madeBefore(tag: Tag): unknown;
  repeated(tag: Tag, id: unknown): boolean;
  change(row: Row, patch: Row, tag: Tag): void;
  logMade(row: Row, tag: Tag): void;
  me(): string | null;
  /** private.campaign_rules_sets, the top one last. */
  rulesSets(campaign: unknown): Row[];
  /** The item's version that wins in the campaign. */
  winningItem(campaign: unknown, item: string): Row | undefined;
  whole(entry: Row): Row;
  forSale(whole: Row): boolean;
  /** The price players may read; undefined for none, or one the pack keeps for the GM. */
  readablePrice(campaign: unknown, whole: Row): unknown;
  /** What players call a thing whose name they may not read, its face; null where they may (private.is_masked, private.face_name). */
  faceOf(campaign: unknown, whole: Row): string | null;
  /** private.group_read_as, for one of this reader's own characters in play: undefined for any other. */
  readerOf(campaign: unknown, who: unknown, asPlayer: unknown): string | undefined;
  /** private.town_where, and private.town_names_to. */
  whereOf(campaign: unknown, actor: unknown): { town: Row; spot: string | null } | null;
  namesTo(town: Row, reader: unknown): Row[];
  /** private.shop_asks_read (./townOrders.ts), of one character at one shop. */
  ordersAt(campaign: unknown, reader: unknown, who: unknown, key: string): Row[];
  secretCondition(campaign: unknown, id: string): boolean;
  plainText(words: string): string;
  /** private.location_now and private.place_chain. */
  entryNow(pack: unknown, entryId: unknown): Row | undefined;
  chain(pack: unknown, entryId: unknown): Row[];
  /** private.money_changer (./moneyChanger.ts). */
  changerOf(town: Row, key: unknown): { changing: boolean; fee_from_pack: boolean } | null;
}

/** private.town_price, on what the readers read: null is an Ask. */
export function townPrice(price: TownPrice, cost: TradeMake['cost'], townFactor: number, worths: ReadonlyMap<string, number>): Row | null {
  const asked = cost && !('factor' in cost) ? cost : price;
  const factor = cost && 'factor' in cost ? cost.factor : 100;
  if ('ask' in asked) return null;
  if (factor === 100 && townFactor === 100) return { ...asked.coins };
  const worth = (coin: string) => worths.get(coin)!;
  const named = Object.keys(asked.coins);
  const paid = named.filter((coin) => asked.coins[coin]! > 0);
  const top = Math.max(...(paid.length > 0 ? paid : named).map(worth));
  const total = named.reduce((sum, coin) => sum + asked.coins[coin]! * worth(coin), 0);
  const cheapestFirst = [...worths].sort(([a, x], [b, y]) => x - y || (a < b ? -1 : 1));
  const [leastCoin, leastWorth] = cheapestFirst[0]!;
  const due = Math.ceil((total * factor * townFactor) / 10000 / leastWorth) * leastWorth;
  if (due === 0) return { [named.filter((coin) => worth(coin) === top).sort()[0]!]: 0 };
  let owed = due;
  const said: Row = {};
  for (const [coin, each] of [...worths].filter(([, w]) => w <= top).sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1))) {
    if (owed < each) continue;
    said[coin] = Math.floor(owed / each);
    owed %= each;
  }
  return owed === 0 ? said : { [leastCoin]: due / leastWorth };
}

/** private.is_coin_map. */
const isCoinMap = (value: unknown): value is Row =>
  isObject(value) && Object.keys(value).length <= 30 && Object.entries(value).every(([key, n]) => key.length >= 1 && key.length <= 40 && key === key.trim() && Number.isInteger(n) && Number(n) >= 0 && Number(n) <= 999_999_999);
const firstOf = <T extends { id: string }>(list: readonly T[]): T[] => list.filter((one, at) => list.findIndex((other) => other.id === one.id) === at);

/** What a purchase asks of the shops (./payment.ts). */
export interface TownShops {
  /** private.town_shop, private.town_seller and private.campaign_coin_worths. */
  shopIn(campaign: unknown, town: unknown, shop: unknown, only: string | null): Row | null;
  sellerOf(town: Row, key: string): string | undefined;
  worthsOf(campaign: unknown): Map<string, number>;
  /** private.town_items, one item of any kind of list; `whole`: the entry with its hidden half. */
  itemIn(campaign: unknown, id: string): { id: string; name: string; price: unknown; face: string | null; whole: Row } | undefined;
}

export function townShops<Tag>(tables: Tables, parts: TownShopParts<Tag>): TownShops & { rpcs: Record<string, (args: Row, tag: Tag) => Result> } {
  const denied: Result = { data: null, error: { message: "You don't have permission to do that.", code: '42501' } };
  const raised = (message: string): Result => ({ data: null, error: { message, code: 'P0001' } });
  const answer = (row: Row | undefined): Result => ({ data: row ? structuredClone(row) : null, error: null });
  const marks = () => tables.town_shop_marks!;
  const worthsOf = (campaign: unknown) => new Map(denominationsOf(parts.rulesSets(campaign)).map((coin) => [coin.key, coin.valueInBase!] as const));

  /** private.town_items, one item; undefined when the campaign has none of it in play. */
  const itemIn = (campaign: unknown, id: string) => {
    const entry = parts.winningItem(campaign, id);
    if (!entry || !entryInPlay(tables, campaign, entry)) return undefined;
    const whole = parts.whole(entry);
    return { id, name: text(whole.name) || id, category: text(whole.category), price: parts.readablePrice(campaign, whole), availability: whole.availability, forSale: parts.forSale(whole), atInn: innRowOf(whole) !== null, face: parts.faceOf(campaign, whole), entry: entry.id, whole };
  };

  /** private.common_shop. */
  const commonShop = (campaign: unknown, id: string): Row | undefined => {
    const found = stackedList(parts.rulesSets(campaign), 'settlement', 'services').find((s) => text(s.id) === id);
    if (!found || found.kind !== 'buy' || !text(found.name)) return undefined;
    const spec = specText(found.option);
    return !spec || settledKeyOn(tables, campaign, spec) === true ? found : undefined;
  };

  /** private.town_shop. */
  const shopIn = (campaign: unknown, townId: unknown, shop: unknown, only: string | null): Row | null => {
    const town = tables.places!.find((p) => p.id === townId && p.campaign_id === campaign && !p.undone && (p.settlement || p.safety));
    if (!town || typeof shop !== 'string') return null;
    const size = isObject(town.settlement) && typeof town.settlement.size === 'string' ? town.settlement.size : null;
    const here = town.pack_id ? parts.entryNow(town.pack_id, town.pack_entry_id) : undefined;
    const rule = here ? townPricesOf(parts.whole(here)) : null;
    const sets = parts.rulesSets(campaign);
    const worths = worthsOf(campaign);
    const coins = new Set(worths.keys());

    const common = shop.startsWith('service:') ? commonShop(campaign, shop.slice(8)) : undefined;
    const seller = shop.startsWith('shop:') && tables.campaign_packs!.some((cp) => cp.campaign_id === campaign && cp.pack_id === town.pack_id)
      ? tables.library_entries!.filter((e) => e.pack_id === town.pack_id && e.kind === 'shop' && e.pack_entry_id === shop.slice(5) && !e.removed).map(parts.whole).find((s) => !!here && parts.chain(town.pack_id, text(s.locationId)).includes(here))
      : undefined;
    if (!common && !seller) return null;
    const rate = common && Number.isInteger(common.rate) && Number(common.rate) >= 0 ? Number(common.rate) : null;
    const usualShare = common ? saleShare(sets, text(common.id), rate) : (shopBuys(seller!).share ?? saleShare(sets, null, null));
    const mine = marks().filter((m) => m.campaign_id === campaign && m.town_id === town.id && m.shop === shop && !m.undone && m.value !== null);
    const set = (what: string, trade = '', make = '', item = '') => mine.find((m) => m.what === what && m.trade === trade && m.make === make && m.item === item)?.value;

    const goods = () => [...new Set(tables.library_entries!.filter((e) => e.kind === 'item' && !e.removed).map((e) => String(e.pack_entry_id)))]
      .flatMap((id) => (only !== null && id !== only ? [] : (itemIn(campaign, id) ?? [])))
      .filter((i) => i.forSale && !i.atInn)
      .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()) || (a.id < b.id ? -1 : 1))
      .map((i) => ({ itemId: i.id, price: null, availability: undefined, inStock: null, note: '' }));
    const trades = firstOf(common ? [{ id: 'goods', name: 'Goods', icon: '', makes: [], specialWork: '', goods: goods() }] : shopTrades(seller!, coins));
    return {
      shop,
      name: text((common ?? seller!).name),
      rule: rule?.text ?? '',
      buys: set('buys') ?? (seller ? shopBuys(seller).buys : true),
      share: set('share') ?? usualShare,
      share_usual: usualShare,
      trades: trades.map((trade) => {
        const makes = firstOf(trade.makes);
        const rowOf = (itemId: string, make: TradeMake | undefined, line: (typeof trade.goods)[number] | null, added: unknown): Row[] => {
          if (only !== null && itemId !== only) return [];
          const made = isObject(added) ? added : null;
          const item = itemIn(campaign, itemId);
          if (!item && !made) return [];
          const category = item?.category ?? '';
          const price = made
            ? townPrice(readTownPrice((isObject(made.details) ? made.details.madeValue : undefined) ?? made.madeValue, coins), null, 100, worths)
            : townPrice(line?.price ?? readTownPrice(item!.price, coins), make?.cost ?? null, rule ? (rule.factors[category] ?? rule.factor) : 100, worths);
          const availability = line?.availability ?? item?.availability;
          const word = make?.inStock ?? null;
          const said = Array.isArray(word) ? word.includes(itemId) : (word ?? line?.inStock ?? null);
          const bySize = stockDefault(availability, size);
          const refused = !!rule && (rule.notSold.includes(category) || (rule.onlySold[category] ? !rule.onlySold[category].includes(itemId) : false));
          const sold = !!added || (!refused && (said !== null || bySize !== 'out'));
          const usual = !!added || (!refused && (said ?? bySize === 'in'));
          const at = make?.id ?? '';
          const own = { price: set('price', trade.id, at, itemId), stock: set('stock', trade.id, at, itemId) };
          return [{
            item: itemId, name: (made ? text(made.name) : '') || item!.name, make: at, note: line?.note ?? '',
            price: own.price ?? price, price_usual: price, price_set: own.price !== undefined,
            in_stock: own.stock ?? usual, stock_usual: usual, stock_set: own.stock !== undefined,
            sold, availability: availability ?? null, added: !!added, made,
            face: made ? parts.faceOf(campaign, { ...made, ...(isObject(made.details) ? made.details : {}) }) : item!.face,
            ref: !made && item!.face !== null ? `entry:${String(item!.entry)}` : itemId,
          }];
        };
        const rows = (makes.length > 0 ? makes : [undefined]).flatMap((make) => {
          const lines = trade.goods.filter((g) => !make?.items || make.items.includes(g.itemId)).flatMap((g) => rowOf(g.itemId, make, g, null));
          const added = mine.filter((m) => m.what === 'added' && m.trade === trade.id && m.make === (make?.id ?? '')).flatMap((m) => rowOf(String(m.item), make, null, m.value));
          const all = [...lines, ...added];
          return all.filter((row, at) => all.findIndex((other) => other.item === row.item) === at);
        });
        return {
          id: trade.id, name: trade.name, icon: trade.icon, special_work: trade.specialWork,
          makes: makes.map((m) => ({ id: m.id, name: m.name, note: m.note, condition_id: m.conditionId, shown: set('shown', trade.id, m.id) === true })),
          rows,
        };
      }),
    };
  };
  const tradeOf = (shop: Row, id: unknown) => (shop.trades as Row[]).find((t) => t.id === id);
  const has = (trade: Row | undefined, list: 'makes' | 'rows', key: string, value: unknown) => ((trade?.[list] ?? []) as Row[]).some((x) => x[key] === value);

  /** private.town_seller. */
  const sellerOf = (town: Row, key: string): string | undefined =>
    key.startsWith('service:')
      ? key
      : tables.library_entries!
          .filter((e) => e.pack_id === town.pack_id && e.kind === 'shop' && !e.removed && key === `place:${String(parts.entryNow(e.pack_id, text(parts.whole(e).locationId))?.pack_entry_id)}`)
          .map((e) => `shop:${String(e.pack_entry_id)}`)
          .sort()[0];

  /** public.town_shop_for_players, of a shop that the town's names have open. */
  const readByPlayers = (campaign: unknown, town: Row, key: string, called: string): Row | null => {
    const common = key.startsWith('service:');
    const shop = shopIn(campaign, town.id, sellerOf(town, key), null);
    if (!shop) return null;
    const plain = (words: unknown) => parts.plainText(String(words));
    return {
      name: called, rule: plain(shop.rule), buys: shop.buys,
      trades: (shop.trades as Row[]).flatMap((trade) => {
        const open = (trade.makes as Row[]).filter((make) => make.shown);
        const rows = (trade.rows as Row[])
          .filter((row) => row.make === '' || open.some((make) => make.id === row.make))
          .map((row) => ({ ref: String(row.ref), name: plain(row.face ?? row.name), make: row.make, note: row.face === null ? plain(row.note) : '', price: row.face === null || row.made === null ? row.price : null, in_stock: row.in_stock }));
        if (common) rows.sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()) || (a.ref < b.ref ? -1 : 1));
        const makes = open.map((make) => ({ id: make.id, name: plain(make.name), note: plain(make.note), condition_id: parts.secretCondition(campaign, String(make.condition_id)) ? '' : make.condition_id }));
        return rows.length === 0 ? [] : [{ id: trade.id, name: plain(trade.name), icon: trade.icon, special_work: plain(trade.special_work), makes, rows }];
      }),
    };
  };

  const insert = (values: Row, tag: Tag): Result => {
    const at = new Date().toISOString();
    const row: Row = { id: parts.newId(), trade: '', make: '', item: '', ...values, undone: false, created_by: parts.me(), created_at: at, updated_at: at };
    marks().push(row);
    parts.logMade(row, tag);
    return answer(row);
  };

  const rpcs: Record<string, (args: Row, tag: Tag) => Result> = {
    town_shop_for_gm: ({ campaign, town, shop }) => ({ data: parts.isGm(campaign) ? shopIn(campaign, town, shop, null) : null, error: null }),

    town_shop_for_players: ({ campaign, who, entry_key, as_player }) => {
      const reader = parts.readerOf(campaign, who, as_player);
      const town = reader === undefined ? undefined : parts.whereOf(campaign, who)?.town;
      const open = town && parts.namesTo(town, reader).find((name) => name.entry_key === entry_key && name.listed && name.shop);
      const shop = open ? readByPlayers(campaign, town, String(entry_key), String(open.name)) : null;
      return { data: shop && { ...shop, orders: parts.ordersAt(campaign, reader, who, String(entry_key)) }, error: null };
    },

    set_in_town_shop: ({ campaign, town, shop, what, value, trade = '', make = '', item = '' }, tag) => {
      if (!parts.isGm(campaign)) return denied;
      const before = parts.madeBefore(tag);
      if (before) return answer(marks().find((m) => m.id === before && m.campaign_id === campaign));
      if (!['stock', 'price', 'shown', 'buys', 'share', 'fee'].includes(String(what))) return raised("That can't be set in a shop.");
      if (what === 'fee') {
        const at = tables.places!.find((p) => p.id === town && p.campaign_id === campaign && !p.undone);
        const changer = at ? parts.changerOf(at, shop) : null;
        if (!changer?.changing) return raised('Nobody changes coins there.');
        if (changer.fee_from_pack) return raised("The setting names this fee, so it can't be changed.");
        if (value !== null && !(Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 100)) return raised('A fee is a whole number, 0 to 100.');
      }
      const here = what === 'fee' ? {} : shopIn(campaign, town, shop, String(item));
      if (!here) return raised("That shop isn't in this town.");
      if (what === 'shown' && !has(tradeOf(here, trade), 'makes', 'id', make)) return raised("That make isn't sold here.");
      if ((what === 'stock' || what === 'price') && !has(tradeOf(here, trade), 'rows', 'make', make)) return raised("That item isn't in this shop.");
      if (value !== null) {
        const keys = worthsOf(campaign);
        if (what === 'price' && !(isCoinMap(value) && Object.keys(value).length > 0 && Object.keys(value).every((coin) => keys.has(coin)))) return raised("A price is a whole number of the setting's coins, 0 or more.");
        if (what === 'share' && !(Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 100)) return raised('A share is a whole number, 0 to 100.');
        if (['stock', 'shown', 'buys'].includes(String(what)) && typeof value !== 'boolean') return raised('That is on or off.');
      }
      if (parts.isRetired(campaign)) return parts.retired;
      const kept = marks().find((m) => m.campaign_id === campaign && m.town_id === town && m.shop === shop && m.trade === trade && m.make === make && m.item === item && m.what === what && !m.undone);
      if (!kept) return value === null ? answer(undefined) : insert({ campaign_id: campaign, town_id: town, shop, trade, make, item, what, value }, tag);
      if (JSON.stringify(kept.value) !== JSON.stringify(value) && !parts.repeated(tag, kept.id)) parts.change(kept, { value, updated_at: new Date().toISOString() }, tag);
      return answer(kept);
    },

    add_to_town_shop: ({ campaign, town, shop, trade, make = '', item = null, made = null }, tag) => {
      if (!parts.isGm(campaign)) return denied;
      const before = parts.madeBefore(tag);
      if (before) return answer(marks().find((m) => m.id === before && m.campaign_id === campaign));
      if (made !== null && !(isObject(made) && typeof made.name === 'string' && made.name.trim().length >= 1 && made.name.trim().length <= 200)) return raised('The item needs a name.');
      if (JSON.stringify(made).length > 20000) return raised('That item is too long.');
      const id = made === null ? String(item ?? '') : `made:${crypto.randomUUID()}`;
      const here = shopIn(campaign, town, shop, id);
      if (!here) return raised("That shop isn't in this town.");
      const into = tradeOf(here, trade);
      if (!into || ((into.makes as Row[]).length === 0 ? make !== '' : !has(into, 'makes', 'id', make))) return raised("That make isn't sold here.");
      if (made === null && !itemIn(campaign, id)) return raised("That item isn't in this campaign.");
      if (has(into, 'rows', 'make', make)) return raised('This shop has that item already.');
      if (parts.isRetired(campaign)) return parts.retired;
      return insert({ campaign_id: campaign, town_id: town, shop, trade, make, item: id, what: 'added', value: made ?? true }, tag);
    },
  };
  return { rpcs, shopIn, sellerOf, worthsOf, itemIn };
}
