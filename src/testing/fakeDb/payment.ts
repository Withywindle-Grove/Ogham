// The stand-in's copy of a payment and of its Undo (#2258; …_town_2258_pay_any_coins.sql), and of the first command that
// pays: a character buys a thing in a shop (#2259; …_town_2259_buy.sql). Held to the database by townBuy.scenario.ts and
// townBuyUndo.scenario.ts (src/testing/scenarios/). The copies, checked by the function-lineage check:
// mirrors: private.pay_price from 20270102000080_town_2258_pay_any_coins.sql
// mirrors: private.is_payment from 20270102000080_town_2258_pay_any_coins.sql
// mirrors: private.undo_payment from 20270102001260_town_middle_repairs.sql
// mirrors: private.undo_own_payment from 20270102000080_town_2258_pay_any_coins.sql
// mirrors: private.undo_check_bought from 20270102000480_town_2259_buy.sql
// mirrors: public.buy_in_town_shop from 20270102001100_town_2261_orders.sql
// mirrors: private.town_shop_row from 20270102001100_town_2261_orders.sql
// mirrors: private.land_bought from 20270102001170_town_2262_made.sql
import type { TownShops } from './townShops.ts';
import { isObject } from './inventory.ts';

type Row = Record<string, unknown>;
type Tables = Record<string, Row[]>;
type Coins = Record<string, number>;
type Result = { data: unknown; error: { message: string; code?: string; details?: string } | null };

const no = (message: string, code = 'P0001', details?: string): Result => ({ data: null, error: { message, code, ...(details ? { details } : {}) } });
const CHANGED = "That's changed since. Undo the later change first.";

/** private.payment_commands: the commands that pay. */
export const PAYMENT_COMMANDS: readonly string[] = ['shop.buy', 'shop.changeCoins', 'shop.storeCoins', 'shop.takeCoins', 'shop.askCoins', 'shop.cancelCoins', 'shop.giveCoins', 'lodging.takeRoom', 'lodging.buy', 'lodging.night', 'lodging.payNight', 'lodging.giveUpRoom','lodging.answerLeaving', 'lifestyle.pick', 'lifestyle.day', 'lifestyle.payDay', 'town.restHere', 'town.restUntil', 'town.endRest', 'town.restNight', 'town.heal', 'town.prepareSpells', 'service.pay', 'shop.sell'];
/** Those marked `own_trade` (#2266), those of an item left at a service (#2265), which have an Undo of their own, and the steps of an ask at a shop (#2261) or for a service (#2680): their lines, and those of their Undo, are the character's player's and the GM's. */
const OWN_TRADES: readonly unknown[] = ['shop.buy', 'shop.changeCoins', 'shop.storeCoins', 'shop.takeCoins', 'shop.askCoins', 'shop.cancelCoins', 'shop.giveCoins', 'lodging.takeRoom', 'lodging.buy', 'lodging.night', 'lodging.payNight', 'lodging.giveUpRoom','lodging.answerLeaving', 'lifestyle.pick', 'lifestyle.day', 'lifestyle.payDay', 'town.restHere', 'town.restUntil', 'town.endRest', 'town.restNight', 'town.heal', 'town.prepareSpells', 'service.pay', 'service.leaveItem', 'service.setReady', 'service.notAvailable', 'service.collect', 'shop.ask', 'shop.answer', 'shop.order', 'shop.drop', 'shop.sell', 'shop.askSale', 'shop.answerSale', 'shop.dropSale', 'service.ask', 'service.answer', 'service.drop'];
export const isOwnTrade = (type: unknown): boolean => OWN_TRADES.includes(type);

/** private.pay_price: the coins that a purse is left with, or the refusal. `worths`: private.campaign_coin_worths. */
export function paid(held: Coins, price: Coins, worths: ReadonlyMap<string, number>, whose: string): { coins: Coins } | { refusal: Result } {
  const left: Coins = { ...held };
  const has = (coin: string) => left[coin] ?? 0;
  const dearestFirst = [...worths].sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1));
  const cheapestFirst = [...worths].sort(([a, x], [b, y]) => x - y || (a < b ? -1 : 1));
  const missing: Coins = {};
  let due = 0;
  let top = 0;
  for (const [coin, n] of Object.entries(price)) {
    const taken = Math.min(has(coin), n);
    left[coin] = has(coin) - taken;
    if (taken === n) continue;
    const worth = worths.get(coin);
    if (worth === undefined) missing[coin] = n - taken;
    else {
      due += (n - taken) * worth;
      top = Math.max(top, worth);
    }
  }
  const small = dearestFirst.filter(([, worth]) => worth <= top);
  let lacking = due - dearestFirst.reduce((sum, [coin, worth]) => sum + has(coin) * worth, 0);
  if (lacking > 0)
    for (const [at, [coin, worth]] of small.entries()) {
      const n = at === small.length - 1 ? Math.ceil(lacking / worth) : Math.floor(lacking / worth);
      if (n > 0) missing[coin] = (missing[coin] ?? 0) + n;
      lacking -= Math.max(n, 0) * worth;
    }
  if (Object.keys(missing).length > 0) {
    const said = Object.entries(missing).sort(([a], [b]) => (worths.get(b) ?? 0) - (worths.get(a) ?? 0) || (a < b ? -1 : 1)).map(([coin, n]) => `${n} ${coin}`);
    return { refusal: no(`${whose} needs ${said.join(', ')} more.`, 'GR425', JSON.stringify({ name: whose, missing })) };
  }
  for (const [coin, worth] of small) {
    const taken = Math.min(has(coin), Math.floor(due / worth));
    left[coin] = has(coin) - taken;
    due -= taken * worth;
  }
  for (const [coin, worth] of cheapestFirst) {
    if (due <= 0) break;
    const taken = Math.min(has(coin), Math.ceil(due / worth));
    left[coin] = has(coin) - taken;
    due -= taken * worth;
  }
  for (const [coin, worth] of dearestFirst) {
    const back = due < 0 ? Math.floor(-due / worth) : 0;
    left[coin] = has(coin) + back;
    due += back * worth;
  }
  if (due !== 0) return { refusal: no('No coins make the change for that. Pay with other coins.') };
  return { coins: Object.fromEntries(Object.entries(left).filter(([, n]) => n > 0)) };
}

/** private.is_payment: a line of an action that paid, or of its Undo. */
export function isPayment(events: readonly Row[], picked: Row): boolean {
  const first = events.find((e) => e.id === picked.reverts_event_id) ?? picked;
  const purses = events.filter((e) => e.target_table === 'purses' && (e.id === first.id || (!!first.request_id && e.request_id === first.request_id && e.actor_user_id === first.actor_user_id)));
  return purses.length > 0 && purses.every((e) => PAYMENT_COMMANDS.includes(String(e.type)));
}

/** private.undo_payment's own refusals: `changes` are the lines of the action, `ownsPurse` is of the purses as they are now. */
export function paymentUndoRefusal(picked: Row, changes: readonly Row[], gm: boolean, ownsPurse: (id: unknown) => boolean): Result | null {
  if (picked.reverts_event_id) return no("An Undo of a payment can't be undone. Pay again instead.");
  const purses = changes.filter((e) => e.target_table === 'purses').map((e) => e.target_id);
  if (changes.some((e) => e.reverts_event_id) || new Set(purses).size < purses.length) return no("That can't be undone.");
  return !gm && !purses.every(ownsPurse) ? no(CHANGED) : null;
}

/** private.undo_check_bought: why the line that a purchase made stays, if it does. */
export function boughtStays(tables: Tables, change: Row): string | null {
  const undone = (e: Row) => tables.events!.some((r) => r.reverts_event_id === e.id);
  if (undone(change)) return 'That was already undone.';
  const line = tables.inventory_lines!.find((l) => l.id === change.target_id);
  const same = !!line && Object.entries(change.after as Row).every(([key, was]) => ['created_at', 'updated_at'].includes(key) || JSON.stringify(line[key] ?? null) === JSON.stringify(was ?? null));
  const isLight = (row: unknown) => (row as Row | null)?.line_id === change.target_id;
  const lit = tables.character_lights!.some(isLight) || tables.events!.some((e) => e.target_table === 'character_lights' && (isLight(e.before) || isLight(e.after)));
  const later = tables.events!.some(
    (e) => ['inventory_lines', 'inventory_line_secrets'].includes(String(e.target_table)) && e.target_id === change.target_id && Number(e.seq) > Number(change.seq) && e.request_id !== change.request_id && !e.reverts_event_id && !undone(e),
  );
  return !same || lit || later || tables.inventory_lines!.some((l) => l.container_line_id === change.target_id) ? CHANGED : null;
}

export interface BuyParts<Tag> {
  me(): string | null;
  isGm(campaign: unknown): boolean;
  isMember(campaign: unknown): boolean;
  /** The lines this request changed already (private.request_targets). */
  lineBefore(tag: Tag): unknown;
  /** private.town_where, and private.town_names_to. */
  whereOf(campaign: unknown, actor: unknown): { town: Row; spot: string | null } | null;
  namesTo(town: Row, reader: unknown): Row[];
  shops: TownShops;
  plainText(words: string): string;
  /** private.begin_coin_action's own refusal: a request with no id. */
  untagged(tag: Tag): Result | null;
  purseOf(campaign: unknown, actor: unknown): Row | undefined;
  writePurse(purse: Row, coins: Coins, tag: Tag, reason: string): void;
  /** public.join_added_line, with what this request already did left out; null: no stack takes it. */
  join(args: Row, tag: Tag): unknown;
  itemOf(campaign: unknown, item: string): Row | undefined;
  whole(entry: Row): Row;
  /** private.made_line (./inventory.ts, `madeLine`). */
  madeLine(campaign: unknown, made: Row): Row;
  /** private.with_modifiers, of one condition. */
  conditionOn(campaign: unknown, id: string): Row[];
  /** private.charges_hidden_for; the GM's device or private.guard_charges puts it on the line. */
  chargesHidden(campaign: unknown, category: unknown, data: unknown): boolean;
  /** Puts the line in the pack as the database's own rules shape it, and logs it. Words when it is refused. */
  land(line: Row, tag: Tag, reason: string): { id: unknown } | { refusal: Result };
  allOrNothing(run: () => Result): Result;
}

export function buyRpc<Tag>(tables: Tables, parts: BuyParts<Tag>) {
  return { buy: (args: Row, tag: Tag): Result => parts.allOrNothing(() => buy(args, tag)), landBought, rowFor };

  /** private.land_bought: `count` of an item, or of the one that the GM wrote, comes into the pack. */
  function landBought(campaign: unknown, actor: unknown, goods: { item?: unknown; written?: Row | null; conditionId?: unknown; count: number; container: unknown; equipped: unknown }, tag: Tag, reason: string): Result {
    const { written = null, conditionId, count, container, equipped } = goods;
    const worn = conditionId ? parts.conditionOn(campaign, String(conditionId)) : [];
    const entry = written ? undefined : parts.itemOf(campaign, String(goods.item));
    const data = (entry?.data ?? {}) as Row;
    const units = count * (Number.isInteger(data.bundle) && Number(data.bundle) > 0 ? Number(data.bundle) : 1);
    if (entry && worn.length === 0 && !equipped && !('modifiers' in parts.whole(entry))) {
      const joined = parts.join({ campaign, actor, location: null, container, entry: entry.id, how_many: units, made_id: null }, tag);
      if (joined) return { data: joined, error: null };
    }
    const own: Row = written ? parts.madeLine(campaign, written) : { name: entry?.name, category: '', item_data: {} };
    const landed = parts.land(
      {
        ...own, campaign_id: campaign, actor_id: actor, library_entry_id: entry?.id ?? null,
        qty: units, container_line_id: container, equipped, how_got: 'found', conditions: worn,
        // private.hide_face_charges: the count of a thing that starts unidentified is the GM's.
        charges_hidden: parts.chargesHidden(campaign, (entry ? data : own).category, entry ? data : own.item_data) || (own.identified === false && isObject((own.item_data as Row).charges)),
      },
      tag,
      reason,
    );
    return 'refusal' in landed ? landed.refusal : { data: landed.id, error: null };
  }

  /** private.town_shop_row: one row of the shop as it is now, its price as that person reads it (null: an Ask), and its shop's and make's names. */
  function rowFor(campaign: unknown, who: Row, key: string, trade: unknown, make: unknown, ref: unknown): { goods: Row; price: Coins | null; called: string; conditionId: unknown; makeName: string } | { refusal: Result } {
    const gm = parts.isGm(campaign);
    const here = parts.whereOf(campaign, who.id);
    const name = here && parts.namesTo(here.town, parts.me()).find((n) => n.entry_key === key && n.listed && n.shop);
    const item = typeof ref === 'string' && ref.startsWith('entry:') ? tables.library_entries!.find((e) => e.id === ref.slice(6))?.pack_entry_id : ref;
    const shop = here && (gm || name) ? parts.shops.shopIn(campaign, here.town.id, parts.shops.sellerOf(here.town, key), String(item ?? '')) : null;
    const into = ((shop?.trades ?? []) as Row[]).find((t) => t.id === trade);
    const madeIn = ((into?.makes ?? []) as Row[]).find((m) => m.id === make);
    const goods = ((into?.rows ?? []) as Row[]).find((r) => r.make === (make ?? '') && r.ref === ref && (gm || r.make === '' || madeIn?.shown === true));
    if (!here || !goods) return { refusal: no("That isn't for sale here.") };
    if (!key.startsWith('service:') && here.spot !== key) return { refusal: no(`${String(who.name)} isn't at that shop.`) };
    const price = !isObject(goods.made) || goods.face === null ? (goods.price as Coins | null) : null;
    return { goods, price, called: String(name?.name ?? ''), conditionId: goods.make !== '' ? madeIn?.condition_id : null, makeName: String(madeIn?.name ?? '') };
  }

  function buy({ campaign, actor, entry_key, trade, make, ref, how_many, seen_price, container = null, equipped = false }: Row, tag: Tag): Result {
    const gm = parts.isGm(campaign);
    const buyer = tables.actors!.find(
      (a) => a.id === actor && a.campaign_id === campaign && (a.kind ?? 'pc') === 'pc' && (a.approval ?? 'approved') === 'approved' && (a.status ?? 'active') === 'active' &&
        (gm || ((a.owner_type ?? 'user') === 'user' && a.owner_user_id === parts.me())),
    );
    if (!buyer || !parts.isMember(campaign)) return no("You don't have permission to do that.", '42501');
    const before = parts.lineBefore(tag);
    if (before) return { data: before, error: null };
    const count = Number(how_many);
    if (!Number.isInteger(how_many) || count < 1 || count > 99) return no('You can buy 1 to 99 at a time.');

    const found = rowFor(campaign, buyer, String(entry_key), trade, make, ref);
    if ('refusal' in found) return found.refusal;
    const { goods, price, conditionId } = found;
    if (goods.in_stock !== true) return no('This is out of stock now. You paid nothing.', 'GR427');
    if (!price) return no('Your GM names the price of this. You paid nothing.', 'GR426', '{"price": null}');
    const seen = isObject(seen_price) ? seen_price : {};
    if (Object.keys({ ...price, ...seen }).some((coin) => price[coin] !== seen[coin])) return no('The price is different now. You paid nothing.', 'GR426', JSON.stringify({ price }));
    const sum = Object.fromEntries(Object.entries(price).map(([coin, n]) => [coin, n * count]));

    const untagged = parts.untagged(tag);
    if (untagged) return untagged;
    const reason = JSON.stringify({ bought: { who: actor, count, name: parts.plainText(String(goods.face ?? goods.name)).slice(0, 120), sum } });
    const purse = parts.purseOf(campaign, actor);
    if (!purse) return no("You don't have permission to do that.", '42501');
    const held = (purse.coins ?? {}) as Coins;
    const left = paid(held, sum, parts.shops.worthsOf(campaign), String(buyer.name));
    if ('refusal' in left) return left.refusal;
    if (Object.keys({ ...held, ...left.coins }).some((coin) => (held[coin] ?? 0) !== (left.coins[coin] ?? 0))) parts.writePurse(purse, left.coins, tag, reason);

    return landBought(campaign, actor, { item: goods.item, written: isObject(goods.made) ? goods.made : null, conditionId, count, container, equipped }, tag, reason);
  }
}
