// The stand-in's copy of a thing sold at a shop of a town, or offered to one (#2263; …_town_2263_sell.sql). Held to the
// database by townSell.scenario.ts, townSellHidden.scenario.ts and townSellUndo.scenario.ts (src/testing/scenarios/). The
// copies, checked by the function-lineage check:
// mirrors: private.request_rules_shop_sell from 20270102001230_town_2263_sell.sql
// mirrors: private.sale_shop from 20270102001230_town_2263_sell.sql
// mirrors: private.sale_prices from 20270102001230_town_2263_sell.sql
// mirrors: private.sale_sum from 20270102001230_town_2263_sell.sql
// mirrors: private.do_sale from 20270102001230_town_2263_sell.sql
// mirrors: public.sell_in_town_shop from 20270102001230_town_2263_sell.sql
// mirrors: public.ask_town_shop_to_buy from 20270102001230_town_2263_sell.sql
// mirrors: public.answer_shop_sale from 20270102001230_town_2263_sell.sql
// mirrors: public.sell_shop_offer from 20270102001230_town_2263_sell.sql
// mirrors: public.drop_shop_sale from 20270102001230_town_2263_sell.sql
// mirrors: private.shop_sales_read from 20270102001230_town_2263_sell.sql
// mirrors: public.shop_sale_for_players from 20270102001230_town_2263_sell.sql
// mirrors: public.shop_sales_for_gm from 20270102001230_town_2263_sell.sql
import { readTownPrice, shopBuys } from '../../modules/library/packShops.ts';
import { isObject } from './inventory.ts';
import { townRequestReadable, type OrderParts } from './townOrders.ts';

type Row = Record<string, unknown>;
type Tables = Record<string, Row[]>;
type Coins = Record<string, number>;
type Result = { data: unknown; error: { message: string; code?: string; details?: string } | null };

const no = (message: string, code = 'P0001', details?: string): Result => ({ data: null, error: { message, code, ...(details ? { details } : {}) } });
const denied = no("You don't have permission to do that.", '42501');
const CHANGED = "That's changed since. Undo the later change first.";
const STALE = no("That's changed since. Here's the latest.", 'GR409');
const NOTHING = ' You sold nothing.';
const isSale = (row: Row) => row.kind === 'shopSell';

/** private.request_rules_shop_sell, for what an Undo puts back (`before`) on the row as it is: why not, if so. */
export function saleUndoRefusal(row: Row, before: Row): string | null {
  const back = { ...row, ...before };
  const answered = JSON.stringify(row.answer ?? null) !== JSON.stringify(back.answer ?? null);
  return (!!row.reply && answered) || (!!back.reply && back.status !== 'answered') || (back.reply === 'accept') !== !!back.closed ? CHANGED : null;
}

/** private.sale_sum. */
export function saleSum(price: Coins | null, worths: ReadonlyMap<string, number>, share: number, perUnits: number, count: number): Coins | null {
  if (!price) return null;
  const paid = Object.entries(price).filter(([, n]) => n > 0);
  const total = paid.reduce((sum, [coin, n]) => sum + n * worths.get(coin)!, 0);
  const top = Math.max(...paid.map(([coin]) => worths.get(coin)!));
  const [leastCoin, leastWorth] = [...worths].sort(([a, x], [b, y]) => x - y || (a < b ? -1 : 1))[0] ?? ['', 1];
  const least = Math.floor((total * count * share) / (100 * perUnits * leastWorth));
  if (least < 1) return null;
  let owed = least * leastWorth;
  const said: Coins = {};
  for (const [coin, worth] of [...worths].filter(([, w]) => w <= top).sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1))) {
    if (owed < worth) continue;
    said[coin] = Math.floor(owed / worth);
    owed %= worth;
  }
  return owed === 0 ? said : { [leastCoin]: least };
}

type As = { type: string; reason: string };
export interface SellParts<Tag> extends Pick<OrderParts<Tag>, 'me' | 'isGm' | 'isMember' | 'readerOf' | 'whereOf' | 'namesTo' | 'keyNow' | 'standsAt' | 'groupOf' | 'shops' | 'inns' | 'plainText' | 'untagged' | 'purseOf' | 'allOrNothing'> {
  /** The entry with its hidden half. */
  whole(entry: Row): Row;
  /** private.hidden_facts, of a line as it is. */
  hiddenOn(line: Row): readonly unknown[];
  changedCoins(purse: Row, coins: Coins, sign: 1 | -1): { coins: Row } | { refusal: Result };
  /** A purse, a line or a request changed (`patch` null: a new request), with its line of the log. */
  write(table: 'purses' | 'inventory_lines' | 'requests', row: Row, patch: Row | null, tag: Tag, as: As): void;
  /** A line out of play, with its GM-only row. */
  takeOut(line: Row, tag: Tag, as: As): void;
  madeBefore(table: 'requests' | 'purses', tag: Tag): unknown[];
}
interface Shop {
  town: Row;
  name: string;
  spot: string | null;
  buys: boolean;
  share: number | null;
  kinds: string[] | null;
  items: string[] | null;
}

export function townSell<Tag>(tables: Tables, parts: SellParts<Tag>) {
  /** private.shop_sales, by the request's id. One written straight into the table (a test's setup) brings it along as `shop_sale`. */
  const kept = new Map<unknown, Row>();
  const askedAt = (ask: Row): Row => {
    if (ask.shop_sale) {
      kept.set(ask.id, ask.shop_sale as Row);
      delete ask.shop_sale;
    }
    return kept.get(ask.id)!;
  };
  const now = () => new Date().toISOString();
  const promptOf = (ask: Row) => ask.prompt as { name: string; count: number; line: string };
  const priceOf = (ask: Row) => (ask.answer as { price: Coins | null } | null)?.price ?? null;
  const isOpen = (ask: Row) => !ask.undone && ask.status !== 'withdrawn' && !ask.closed && ask.reply !== 'decline';
  const sameCoins = (a: Coins, b: unknown) => isObject(b) && Object.keys({ ...a, ...b }).every((coin) => a[coin] === b[coin]);

  const saleShop = (campaign: unknown, who: unknown, key: string, reader: unknown, gm: boolean): Shop | null => {
    const where = parts.whereOf(campaign, who);
    if (!where) return null;
    const called = parts.namesTo(where.town, reader).find((n) => n.entry_key === key && n.listed && n.shop);
    if (!called && !gm) return null;
    const seller = parts.shops.sellerOf(where.town, key);
    const whole = parts.shops.shopIn(campaign, where.town.id, seller, '');
    if (!whole) return null;
    const merchant = seller!.startsWith('shop:') ? tables.library_entries!.find((e) => e.pack_id === where.town.pack_id && e.kind === 'shop' && e.pack_entry_id === seller!.slice(5) && !e.removed) : undefined;
    const { kinds, items } = shopBuys(merchant ? parts.whole(merchant) : {});
    return { town: where.town, name: String(called?.name ?? whole.name), spot: where.spot, buys: whole.buys === true, share: (whole.share as number | null) ?? null, kinds, items };
  };
  /** private.sale_shop_here. */
  const shopHere = (campaign: unknown, who: Row, key: string): Shop | { refusal: Result } => {
    const shop = saleShop(campaign, who.id, key, parts.me(), parts.isGm(campaign));
    if (!shop) return { refusal: no("That shop isn't open here.") };
    return !key.startsWith('service:') && shop.spot !== key ? { refusal: no(`${String(who.name)} isn't at that shop.`) } : shop;
  };

  const entryOf = (line: Row) => tables.library_entries!.find((e) => e.kind === 'item' && e.pack_id === line.source_pack_id && e.pack_entry_id === line.source_entry_id);
  const coinsIn = (value: unknown, campaign: unknown): Coins | null => {
    const read = readTownPrice(value, new Set(parts.shops.worthsOf(campaign).keys()));
    return 'coins' in read ? read.coins : null;
  };
  /** private.sale_prices, of one thing. */
  const priceFor = (campaign: unknown, shop: Shop, line: Row): Coins | null => {
    if (!shop.buys || shop.share === null || ((line.conditions as unknown[] | undefined) ?? []).length > 0 || line.identified === false) return null;
    const secret = tables.inventory_line_secrets!.find((s) => s.id === line.id);
    if (parts.hiddenOn(line).length > 0 || [secret?.value, secret?.kept, secret?.charges].some((v) => (v ?? null) !== null)) return null;
    const item = line.source_pack_id && line.source_entry_id ? parts.shops.itemIn(campaign, String(line.source_entry_id)) : undefined;
    const category = String(item?.whole.category ?? line.category ?? '').trim();
    if ((shop.kinds || shop.items) && !shop.kinds?.includes(category) && !shop.items?.includes(String(line.source_entry_id))) return null;
    const made = (line.item_data as Row | undefined)?.madeValue;
    return coinsIn(isObject(made) ? made : item?.price, campaign);
  };
  const sumFor = (campaign: unknown, shop: Shop, line: Row, count: number) => saleSum(priceFor(campaign, shop, line), parts.shops.worthsOf(campaign), shop.share ?? 0, Number(line.per_units ?? 1), count);

  /** private.sale_thing. */
  const thingOf = (campaign: unknown, actor: unknown, id: unknown, count: unknown, ending: string): { line: Row } | { refusal: Result } => {
    if (!Number.isInteger(count) || Number(count) < 1 || Number(count) > 99) return { refusal: no('You can sell 1 to 99 at a time.') };
    const line = tables.inventory_lines!.find((l) => l.id === id && l.campaign_id === campaign && l.actor_id === actor && (l.approval ?? 'approved') === 'approved' && Number(l.qty) >= Number(count));
    return line ? { line } : { refusal: no(`That isn't there any more.${ending}`, 'GR427') };
  };
  /** private.sale_look: a digest, as there, since the seller's player reads it in the ask's row and it may hold a name hidden since. */
  const lookOf = (line: Row) => {
    const said = JSON.stringify([line.name, line.category ?? '', line.item_data ?? {}, line.conditions ?? [], line.identified !== false, line.charges_left ?? null, line.charges_used ?? 0, line.fuel_left_seconds ?? null, line.per_units ?? 1]);
    return [7, 31].map((seed) => [...said].reduce((sum, letter) => (Math.imul(sum, 33) + letter.codePointAt(0)!) >>> 0, seed).toString(16)).join('-');
  };

  /** private.do_sale; the row of the ask closes with it, when there is one. */
  const sell = (who: Row, line: Row, count: number, price: Coins, tag: Tag, ask?: Row): Result => {
    if (tables.inventory_lines!.some((l) => l.container_line_id === line.id)) return no(`There are things in it. Take them out first.${NOTHING}`);
    if (tables.character_lights!.some((c) => c.line_id === line.id && (c.lit_at ?? null) !== null)) return no(`It's lit. Put it out first.${NOTHING}`);
    const type = 'shop.sell';
    const untagged = parts.untagged(tag, type);
    if (untagged) return untagged;
    const as = { type, reason: JSON.stringify({ sold: { who: who.id, count, name: parts.plainText(String(line.name)).slice(0, 120), sum: price } }) };
    const purse = parts.purseOf(who.campaign_id, who.id)!;
    const more = parts.changedCoins(purse, price, 1);
    if ('refusal' in more) return more.refusal;
    parts.write('purses', purse, { coins: more.coins }, tag, as);
    if (Number(line.qty) > count) parts.write('inventory_lines', line, { qty: Number(line.qty) - count }, tag, as);
    else parts.takeOut(line, tag, as);
    if (ask) parts.write('requests', ask, { reply: 'accept', replied_at: now(), closed: 'sold', updated_at: now() }, tag, as);
    return { data: purse.id, error: null };
  };

  const sellHere = ({ campaign, actor, entry_key, line: id, how_many, seen_price }: Row, tag: Tag): Result => {
    const who = parts.inns.guestOf(campaign, actor);
    if (!who) return denied;
    const purse = parts.purseOf(campaign, actor)!;
    const before = parts.madeBefore('purses', tag);
    if (before.includes(purse.id)) return { data: purse.id, error: null };
    if (before.length > 0) return denied;
    const shop = shopHere(campaign, who, String(entry_key));
    if ('refusal' in shop) return shop.refusal;
    const thing = thingOf(campaign, actor, id, how_many, NOTHING);
    if ('refusal' in thing) return thing.refusal;
    const price = sumFor(campaign, shop, thing.line, Number(how_many));
    if (!price) return no(`Your GM names the price of this.${NOTHING}`, 'GR426', '{"price": null}');
    if (!sameCoins(price, seen_price)) return no(`The price is different now.${NOTHING}`, 'GR426', JSON.stringify({ price }));
    return sell(who, thing.line, Number(how_many), price, tag);
  };

  /** private.shop_sale_for. */
  const saleFor = (id: unknown, gmOnly: boolean): Row | undefined =>
    tables.requests!.find((r) => {
      const who = tables.actors!.find((a) => a.id === r.actor_id);
      return r.id === id && isSale(r) && (parts.isGm(r.campaign_id) ||
        (!gmOnly && parts.isMember(r.campaign_id) && !!who && townRequestReadable([who], r, parts.me()) && (who.approval ?? 'approved') === 'approved' && (who.status ?? 'active') === 'active'));
    });
  const said = (ask: Row, step: string) => JSON.stringify({ asked: { who: ask.actor_id, name: promptOf(ask).name, count: promptOf(ask).count, sum: priceOf(ask), days: null, step } });

  const askTo = ({ campaign, actor, entry_key, line: id, how_many }: Row, tag: Tag): Result => {
    const who = parts.inns.guestOf(campaign, actor);
    if (!who || (who.owner_type ?? 'user') !== 'user' || who.owner_user_id !== parts.me()) return denied;
    const before = tables.requests!.find((r) => parts.madeBefore('requests', tag).includes(r.id) && r.campaign_id === campaign && r.actor_id === actor && isSale(r));
    if (before) return { data: before.id, error: null };
    const shop = shopHere(campaign, who, String(entry_key));
    if ('refusal' in shop) return shop.refusal;
    const thing = thingOf(campaign, actor, id, how_many, '');
    if ('refusal' in thing) return thing.refusal;
    if (sumFor(campaign, shop, thing.line, Number(how_many))) return no('The shop has a price for this. You can sell it now.');
    const type = 'shop.askSale';
    const untagged = parts.untagged(tag, type);
    if (untagged) return untagged;
    const when = now();
    const ask: Row = {
      id: crypto.randomUUID(), campaign_id: campaign, expedition_id: null, group_number: parts.groupOf(actor), requester_id: who.owner_user_id, actor_id: actor, kind: 'shopSell', direction: 'playerAsks', text: '', cost_text: '',
      prompt: { name: parts.plainText(String(thing.line.name)).slice(0, 120), count: how_many, line: id }, entry: null, status: 'waiting', answer_kind: 'offer', answer: null, answered_by: null, answered_at: null, reply: null,
      replied_at: null, ready_seconds: null, closed: null, undone: false, version: 1, created_by: parts.me(), created_at: when, updated_at: when,
    };
    kept.set(ask.id, { town_id: shop.town.id, entry_key, shop_name: shop.name });
    parts.write('requests', ask, null, tag, { type, reason: said(ask, 'ask') });
    return { data: ask.id, error: null };
  };

  const answer = ({ ask: id, price: given = null, seen_version = null }: Row, tag: Tag): Result => {
    const ask = saleFor(id, true);
    if (!ask) return denied;
    if (parts.madeBefore('requests', tag).includes(id)) return { data: id, error: null };
    if (ask.reply) return no('The player has answered already.');
    if (!isOpen(ask)) return no('Nobody asks for that any more.');
    if (seen_version !== null && seen_version !== ask.version) return STALE;
    let price: Coins | null = null;
    let look: { look?: string } = {};
    if (given !== null) {
      const worths = parts.shops.worthsOf(ask.campaign_id);
      if (!isObject(given) || Object.entries(given).some(([coin, n]) => !worths.has(coin) || !Number.isInteger(n) || Number(n) < 0 || Number(n) > 999_999_999)) return no('Write the price in whole coins.');
      price = Object.fromEntries(Object.entries(given).filter(([, n]) => Number(n) > 0)) as Coins;
      if (Object.keys(price).length === 0) return no('Write a price of one coin or more, or say Not available.');
      const thing = thingOf(ask.campaign_id, ask.actor_id, promptOf(ask).line, promptOf(ask).count, '');
      if ('refusal' in thing) return thing.refusal;
      look = { look: lookOf(thing.line) };
    }
    const type = 'shop.answerSale';
    const untagged = parts.untagged(tag, type);
    if (untagged) return untagged;
    const answered = { kind: 'shopSell', price, ...look };
    parts.write('requests', ask, { status: 'answered', answer: answered, answered_by: parts.me(), answered_at: now(), updated_at: now() }, tag, { type, reason: said({ ...ask, answer: answered }, 'answer') });
    return { data: id, error: null };
  };

  const stands = (ask: Row) => parts.standsAt({ campaign_id: ask.campaign_id, actor_id: ask.actor_id, town_id: askedAt(ask).town_id, place_key: askedAt(ask).entry_key });
  const sellOffer = ({ ask: id, seen_price }: Row, tag: Tag): Result => {
    const ask = saleFor(id, false);
    const who = ask && parts.inns.guestOf(ask.campaign_id, ask.actor_id);
    if (!ask || !who) return denied;
    const purse = parts.purseOf(ask.campaign_id, who.id)!;
    if (parts.madeBefore('purses', tag).includes(purse.id) && parts.madeBefore('requests', tag).includes(id)) return { data: purse.id, error: null };
    const price = priceOf(ask);
    if (!isOpen(ask)) return no(`That was closed already.${NOTHING}`);
    if (!price) return no(`Your GM names the price of this.${NOTHING}`, 'GR426', '{"price": null}');
    if (!sameCoins(price, seen_price)) return no(`The price is different now.${NOTHING}`, 'GR426', JSON.stringify({ price }));
    if (!stands(ask)) return no(`${String(who.name)} isn't at that shop.`);
    const { line: lineId, count } = promptOf(ask);
    const thing = thingOf(ask.campaign_id, who.id, lineId, count, NOTHING);
    if ('refusal' in thing) return thing.refusal;
    if (lookOf(thing.line) !== (ask.answer as Row).look) return no(`It has changed since the offer.${NOTHING}`, 'GR427');
    return sell(who, thing.line, count, price, tag, ask);
  };

  const drop = ({ ask: id, seen_version }: Row, tag: Tag): Result => {
    const ask = saleFor(id, false);
    if (!ask) return denied;
    if (parts.madeBefore('requests', tag).includes(id)) return { data: id, error: null };
    if (seen_version !== ask.version) return STALE;
    if (!isOpen(ask)) return no('That was closed already.');
    const type = 'shop.dropSale';
    const untagged = parts.untagged(tag, type);
    if (untagged) return untagged;
    const waits = ask.status === 'waiting';
    parts.write('requests', ask, { ...(waits ? { status: 'withdrawn' } : { reply: 'decline', replied_at: now() }), updated_at: now() }, tag, { type, reason: said(ask, waits ? 'takeBack' : 'leave') });
    return { data: id, error: null };
  };

  const stateOf = (ask: Row): Row => ({
    id: ask.id, version: ask.version, actor_id: ask.actor_id, line: promptOf(ask).line, name: promptOf(ask).name, count: promptOf(ask).count, price: priceOf(ask),
    state: ask.status === 'waiting' ? 'waiting' : priceOf(ask) ? 'offer' : 'notAvailable',
  });
  const inPlay = (id: unknown) => tables.actors!.find((a) => a.id === id && (a.approval ?? 'approved') === 'approved' && (a.status ?? 'active') === 'active');
  const openSales = (campaign: unknown) => tables.requests!.filter((r) => r.campaign_id === campaign && isSale(r) && isOpen(r)).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));

  const read = (campaign: unknown, reader: unknown, onlyActor: unknown = null, onlyKey: string | null = null): Row[] =>
    openSales(campaign).flatMap((ask) => {
      const who = inPlay(ask.actor_id);
      const at = askedAt(ask);
      const town = parts.whereOf(campaign, ask.actor_id)?.town;
      if (!who || !townRequestReadable([who], ask, reader) || town?.id !== at.town_id || (onlyActor !== null && who.id !== onlyActor)) return [];
      const key = parts.keyNow(town!, String(at.entry_key));
      const open = parts.namesTo(town!, reader).find((n) => n.entry_key === key && n.listed && n.shop);
      if (onlyKey !== null && open?.entry_key !== onlyKey) return [];
      return [{ ...stateOf(ask), key: open?.entry_key ?? null, shop: open?.name ?? null, here: stands(ask) }];
    });

  const readForGm = (campaign: unknown): Row[] =>
    openSales(campaign).filter((ask) => inPlay(ask.actor_id)).map((ask) => {
      const at = askedAt(ask);
      const town = tables.places!.find((p) => p.id === at.town_id)!;
      const key = parts.keyNow(town, String(at.entry_key));
      const line = tables.inventory_lines!.find((l) => l.id === promptOf(ask).line && l.actor_id === ask.actor_id);
      const entry = line && entryOf(line);
      const whole = entry ? parts.whole(entry) : undefined;
      const made = (line?.item_data as Row | undefined)?.madeValue;
      const own = isObject(made) ? made : (tables.inventory_line_secrets!.find((s) => s.id === line?.id)?.value ?? whole?.value);
      const share = parts.shops.shopIn(campaign, town.id, parts.shops.sellerOf(town, key), '')?.share as number | null | undefined;
      return {
        ...stateOf(ask), town_id: at.town_id, key, shop: at.shop_name, true_name: line?.identified === false && entry ? parts.plainText(String(whole!.name ?? entry.name)) : null,
        usual: line ? saleSum(coinsIn(own, campaign), parts.shops.worthsOf(campaign), share ?? 0, Number(line.per_units ?? 1), promptOf(ask).count) : null,
      };
    });

  const forPlayers = ({ campaign, who, entry_key, as_player = null }: Row): Result => {
    const reader = parts.readerOf(campaign, who, as_player);
    const shop = reader === undefined ? null : saleShop(campaign, who, String(entry_key), reader, false);
    if (!shop) return { data: null, error: null };
    const small = (line: Row) => String(line.name).toLowerCase();
    const rows = tables.inventory_lines!
      .filter((l) => l.campaign_id === campaign && l.actor_id === who && (l.approval ?? 'approved') === 'approved' && Number(l.qty) >= 1)
      .sort((a, b) => (small(a) === small(b) ? String(a.created_at).localeCompare(String(b.created_at)) : small(a) < small(b) ? -1 : 1))
      .map((line) => {
        const prices = Array.from({ length: Math.min(Number(line.qty), 99) }, (_, at) => sumFor(campaign, shop, line, at + 1));
        return { line: line.id, name: parts.plainText(String(line.name)), count: line.qty, prices: prices.some(Boolean) ? prices : null };
      });
    return { data: structuredClone({ rows, asks: read(campaign, reader, who, String(entry_key)) }), error: null };
  };

  const rpcs: Record<string, (args: Row, tag: Tag) => Result> = {
    sell_in_town_shop: (args, tag) => parts.allOrNothing(() => sellHere(args, tag)),
    ask_town_shop_to_buy: (args, tag) => parts.allOrNothing(() => askTo(args, tag)),
    answer_shop_sale: (args, tag) => parts.allOrNothing(() => answer(args, tag)),
    sell_shop_offer: (args, tag) => parts.allOrNothing(() => sellOffer(args, tag)),
    drop_shop_sale: (args, tag) => parts.allOrNothing(() => drop(args, tag)),
    shop_sale_for_players: (args) => forPlayers(args),
    shop_sales_for_gm: ({ campaign }) => ({ data: parts.isGm(campaign) ? readForGm(campaign) : null, error: null }),
  };
  /** The shop of an ask, for the GM's Scene. */
  const shopOf = (ask: Row) => askedAt(ask).shop_name;
  return { rpcs, read, shopOf };
}
