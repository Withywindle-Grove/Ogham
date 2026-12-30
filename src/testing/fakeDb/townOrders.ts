// The stand-in's copy of a thing asked for at a shop of a town, offered, ordered and bought (#2261; …_town_2261_orders.sql).
// Held to the database by townOrders.scenario.ts, townOrdersHidden.scenario.ts and townOrdersUndo.scenario.ts
// (src/testing/scenarios/). The copies, checked by the function-lineage check:
// And of one that is asked for in words, which the GM makes (#2262; …_town_2262_made.sql; townMade.scenario.ts).
// mirrors: private.request_rules_shop_ask from 20270102001100_town_2261_orders.sql
// mirrors: private.town_request_for_me from 20270102001100_town_2261_orders.sql
// mirrors: private.is_town_request from 20270102001400_town_2680_service_asks.sql
// mirrors: public.ask_in_town_shop from 20270102001100_town_2261_orders.sql
// mirrors: public.ask_town_shop_in_words from 20270102001170_town_2262_made.sql
// mirrors: public.answer_shop_ask from 20270102001170_town_2262_made.sql
// mirrors: public.order_shop_ask from 20270102001100_town_2261_orders.sql
// mirrors: public.drop_shop_ask from 20270102001100_town_2261_orders.sql
// mirrors: public.buy_shop_ask from 20270102001170_town_2262_made.sql
// mirrors: private.shop_ready_at from 20270102001100_town_2261_orders.sql
// mirrors: private.shop_asks_read from 20270102001170_town_2262_made.sql
// mirrors: public.shop_asks_for_gm from 20270102001170_town_2262_made.sql
// mirrors: private.scene_part_requests from 20270102001100_town_2261_orders.sql
import { isObject } from './inventory.ts';
import { paid, type buyRpc } from './payment.ts';
import type { TownShops } from './townShops.ts';
import type { townInn } from './townInn.ts';

type Row = Record<string, unknown>;
type Tables = Record<string, Row[]>;
type Coins = Record<string, number>;
type Result = { data: unknown; error: { message: string; code?: string; details?: string } | null };

const no = (message: string, code = 'P0001', details?: string): Result => ({ data: null, error: { message, code, ...(details ? { details } : {}) } });
const denied = no("You don't have permission to do that.", '42501');
const CHANGED = "That's changed since. Undo the later change first.";
const STALE = no("That's changed since. Here's the latest.", 'GR409');

/** Those that ask for a thing; the other kinds, `shopSell` and `serviceAsk`, are those of ./townSell.ts and ./townServiceAsks.ts. */
const isAsk = (kind: unknown): boolean => kind === 'shopAsk' || kind === 'shopAskWords';
/** private.is_town_request: the kinds of request of a town. */
export const isTownRequest = (kind: unknown): boolean => isAsk(kind) || kind === 'shopSell' || kind === 'serviceAsk';
/** private.town_request_for_me, for one who is not the GM: the character's player as they are now. */
export const townRequestReadable = (actors: readonly Row[], row: Row, me: unknown): boolean =>
  actors.some((a) => a.id === row.actor_id && (a.owner_type ?? 'user') === 'user' && a.owner_user_id === me);

/** private.request_rules_shop_ask, for what an Undo puts back (`before`) on the row as it is: why not, if so. */
export function askUndoRefusal(row: Row, before: Row): string | null {
  const back = { ...row, ...before };
  const same = (key: string) => JSON.stringify(row[key] ?? null) === JSON.stringify(back[key] ?? null);
  const wrong =
    (!!row.reply && !same('answer')) || (!!back.reply && back.status !== 'answered') || (back.reply === 'accept') !== ((back.ready_seconds ?? null) !== null) || (!!back.closed && back.reply !== 'accept');
  return wrong ? CHANGED : null;
}

export interface OrderParts<Tag> {
  me(): string | null;
  isGm(campaign: unknown): boolean;
  isMember(campaign: unknown): boolean;
  readerOf(campaign: unknown, who: unknown, asPlayer: unknown): string | undefined;
  whereOf(campaign: unknown, actor: unknown): { town: Row; spot: string | null } | null;
  namesTo(town: Row, reader: unknown): Row[];
  keyNow(town: Row, key: string): string;
  /** private.at_left_item (./townLeftItems.ts). */
  standsAt(place: Row): boolean;
  groupOf(actor: unknown): number;
  shops: TownShops;
  inns: Pick<ReturnType<typeof townInn<Tag>>, 'guestOf'>;
  buying: Pick<ReturnType<typeof buyRpc<Tag>>, 'rowFor' | 'landBought'>;
  clock(campaign: unknown): number;
  day(campaign: unknown): number;
  plainText(words: string): string;
  /** private.made_line_shown; words: why no line takes it. */
  shownMade(campaign: unknown, made: Row): Row | string;
  untagged(tag: Tag, command: string): Result | null;
  purseOf(campaign: unknown, actor: unknown): Row | undefined;
  writePurse(purse: Row, coins: Coins, tag: Tag, reason: string): void;
  log(before: Row | null, after: Row, tag: Tag, as: { type: string; reason: string }): void;
  /** The shop of an ask to sell (./townSell.ts), or the place of an ask for a service (./townServiceAsks.ts). */
  otherPlaceOf(ask: Row): unknown;
  /** What this request already did, in another call. */
  madeBefore(table: 'requests' | 'inventory_lines', tag: Tag): unknown[];
  allOrNothing(run: () => Result): Result;
}

export function townOrders<Tag>(tables: Tables, parts: OrderParts<Tag>) {
  /** private.shop_asks, by the request's id. */
  const kept = new Map<unknown, Row>();
  /** One written straight into the table (a test's setup) brings it along as `shop_ask`. */
  const askedAt = (ask: Row): Row => {
    if (ask.shop_ask) {
      kept.set(ask.id, ask.shop_ask as Row);
      delete ask.shop_ask;
    }
    return kept.get(ask.id)!;
  };
  const now = () => new Date().toISOString();
  /** private.shop_made, by its id. */
  const makings = new Map<unknown, { made: Row; shown: Row }>();
  const answerOf = (ask: Row) => ask.answer as { price: Coins | null; days: number | null; made?: string; name?: string } | null;
  const promptOf = (ask: Row) => ask.prompt as { name?: string; count: number };
  const nameOf = (ask: Row): string | null => promptOf(ask).name ?? answerOf(ask)?.name ?? null;
  const madeFor = (ask: Row) => makings.get(answerOf(ask)?.made);
  /** private.shop_ask_open. */
  const isOpen = (ask: Row) => !ask.undone && ask.status !== 'withdrawn' && !ask.closed && ask.reply !== 'decline';
  const readyAt = (campaign: unknown, from: number, days: number) => (days === 0 ? from : (Math.floor(from / parts.day(campaign)) + days) * parts.day(campaign));

  /** private.shop_ask_for. */
  const askFor = (id: unknown, gmOnly: boolean): Row | undefined =>
    tables.requests!.find((r) => {
      const who = tables.actors!.find((a) => a.id === r.actor_id);
      return r.id === id && isAsk(r.kind) && (parts.isGm(r.campaign_id) ||
        (!gmOnly && parts.isMember(r.campaign_id) && !!who && townRequestReadable([who], r, parts.me()) && (who.approval ?? 'approved') === 'approved' && (who.status ?? 'active') === 'active'));
    });
  /** private.begin_shop_step: the words that the log keeps. */
  const said = (ask: Row, step: string) =>
    JSON.stringify({ asked: { who: ask.actor_id, name: nameOf(ask), count: promptOf(ask).count, sum: answerOf(ask)?.price ?? null, days: answerOf(ask)?.days ?? null, step } });
  const change = (ask: Row, patch: Row, tag: Tag, as: { type: string; reason: string }) => {
    const was = structuredClone(ask);
    Object.assign(ask, patch, { version: Number(ask.version ?? 1) + 1, updated_at: now() });
    parts.log(was, structuredClone(ask), tag, as);
  };

  const askIn = ({ campaign, actor, entry_key, trade, make, ref, how_many }: Row, tag: Tag): Result => {
    const who = parts.inns.guestOf(campaign, actor);
    if (!who || (who.owner_type ?? 'user') !== 'user' || who.owner_user_id !== parts.me()) return denied;
    const before = tables.requests!.find((r) => parts.madeBefore('requests', tag).includes(r.id) && r.campaign_id === campaign && r.actor_id === actor && r.kind === 'shopAsk');
    if (before) return { data: before.id, error: null };
    if (!Number.isInteger(how_many) || Number(how_many) < 1 || Number(how_many) > 99) return no('You can ask for 1 to 99 at a time.');
    const found = parts.buying.rowFor(campaign, who, String(entry_key), trade, make, ref);
    if ('refusal' in found) return found.refusal;
    const { goods, price, called, conditionId, makeName } = found;
    if (goods.in_stock === true && price) return no('This is in stock. You can buy it now.');
    const name = parts.plainText(String(goods.face ?? goods.name)).slice(0, 120);
    return begin(who, { kind: 'shopAsk', prompt: { name, count: how_many } }, tag, {
      entry_key, shop_name: called, trade, make: goods.make, make_name: parts.plainText(makeName), ref, item: goods.item, written: isObject(goods.made) ? goods.made : null,
      condition_id: conditionId || null, true_name: goods.face === null ? null : parts.plainText(String(goods.name)),
    });
  };
  /** The end of both ways to ask: the request, and its row of private.shop_asks. */
  const begin = (who: Row, asked: { kind: string; prompt: Row; text?: string }, tag: Tag, at: Row): Result => {
    const type = 'shop.ask';
    const untagged = parts.untagged(tag, type);
    if (untagged) return untagged;
    const id = crypto.randomUUID();
    const when = now();
    const ask: Row = {
      id, campaign_id: who.campaign_id, expedition_id: null, group_number: parts.groupOf(who.id), requester_id: who.owner_user_id, actor_id: who.id, direction: 'playerAsks', text: '', cost_text: '',
      entry: null, status: 'waiting', answer_kind: 'offer', answer: null, answered_by: null, answered_at: null, reply: null, replied_at: null, ready_seconds: null, closed: null,
      undone: false, version: 1, created_by: parts.me(), created_at: when, updated_at: when, ...asked,
    };
    tables.requests!.push(ask);
    kept.set(id, { town_id: parts.whereOf(who.campaign_id, who.id)!.town.id, ...at });
    parts.log(null, structuredClone(ask), tag, { type, reason: said(ask, 'ask') });
    return { data: id, error: null };
  };

  const askInWords = ({ campaign, actor, entry_key, words }: Row, tag: Tag): Result => {
    const who = parts.inns.guestOf(campaign, actor);
    if (!who || (who.owner_type ?? 'user') !== 'user' || who.owner_user_id !== parts.me()) return denied;
    const before = tables.requests!.find((r) => parts.madeBefore('requests', tag).includes(r.id) && r.campaign_id === campaign && r.actor_id === actor && r.kind === 'shopAskWords');
    if (before) return { data: before.id, error: null };
    const text = String(words ?? '').trim();
    if ([...text].length < 1 || [...text].length > 500) return no('Write what you ask for, in 1 to 500 characters.');
    const here = parts.whereOf(campaign, actor);
    const shop = here && parts.namesTo(here.town, parts.me()).find((n) => n.entry_key === entry_key && n.listed && n.shop);
    if (!shop) return no("That shop isn't open here.");
    if (!String(entry_key).startsWith('service:') && here.spot !== entry_key) return no(`${String(who.name)} isn't at that shop.`);
    return begin(who, { kind: 'shopAskWords', prompt: { count: 1 }, text }, tag, { entry_key, shop_name: shop.name, trade: '', make: '', make_name: '', ref: '', item: '', written: null, condition_id: null, true_name: null });
  };

  const answer = ({ ask: id, price = null, days = 0, seen_version = null, made = null }: Row, tag: Tag): Result => {
    const ask = askFor(id, true);
    if (!ask) return denied;
    if (parts.madeBefore('requests', tag).includes(id)) return { data: id, error: null };
    if (ask.reply) return no('The player has answered already.');
    if (!isOpen(ask)) return no('Nobody asks for that any more.');
    if (seen_version !== null && seen_version !== ask.version) return STALE;
    if (price !== null) {
      const worths = parts.shops.worthsOf(ask.campaign_id);
      const coins = isObject(price) ? Object.entries(price) : [];
      if (coins.length === 0 || coins.some(([coin, n]) => !worths.has(coin) || !Number.isInteger(n) || Number(n) < 0 || Number(n) > 999_999_999)) return no('Write the price in whole coins.');
      if (!Number.isInteger(days) || Number(days) < 0 || Number(days) > 999) return no('The days are a whole number from 0 to 999.');
    }
    let thing: Row = {};
    if (made !== null && (ask.kind !== 'shopAskWords' || price === null)) return no('That needs no item of your own.');
    if (ask.kind === 'shopAskWords' && price !== null) {
      const name = isObject(made) && typeof made.name === 'string' ? made.name.trim() : '';
      if (!isObject(made) || name === '' || [...name].length > 200) return no('The item needs a name.');
      if (JSON.stringify(made).length > 20000) return no('That item is too long.');
      const shown = parts.shownMade(ask.campaign_id, made);
      if (typeof shown === 'string') return no(shown);
      const making = crypto.randomUUID();
      makings.set(making, { made: structuredClone(made), shown });
      thing = { made: making, name: parts.plainText(String(shown.name)).slice(0, 120) };
    }
    const type = 'shop.answer';
    const untagged = parts.untagged(tag, type);
    if (untagged) return untagged;
    const given = { kind: ask.kind, price, days: price === null ? null : days, ...thing };
    change(ask, { status: 'answered', answer: given, answered_by: parts.me(), answered_at: now() }, tag, { type, reason: said({ ...ask, answer: given }, 'answer') });
    return { data: id, error: null };
  };

  const order = ({ ask: id, seen_version }: Row, tag: Tag): Result => {
    const ask = askFor(id, false);
    if (!ask) return denied;
    if (parts.madeBefore('requests', tag).includes(id)) return { data: id, error: null };
    if (seen_version !== ask.version) return STALE;
    if (!isOpen(ask) || ask.reply || !answerOf(ask)?.price) return no('There is no offer to order.');
    const type = 'shop.order';
    const untagged = parts.untagged(tag, type);
    if (untagged) return untagged;
    change(ask, { reply: 'accept', replied_at: now(), ready_seconds: readyAt(ask.campaign_id, parts.clock(ask.campaign_id), Number(answerOf(ask)!.days)) }, tag, { type, reason: said(ask, 'order') });
    return { data: id, error: null };
  };

  const drop = ({ ask: id, seen_version }: Row, tag: Tag): Result => {
    const ask = askFor(id, false);
    if (!ask) return denied;
    if (parts.madeBefore('requests', tag).includes(id)) return { data: id, error: null };
    if (seen_version !== ask.version) return STALE;
    if (!isOpen(ask)) return no('That was closed already.');
    const type = 'shop.drop';
    const untagged = parts.untagged(tag, type);
    if (untagged) return untagged;
    const [step, patch] = ask.status === 'waiting' ? ['takeBack', { status: 'withdrawn' }] : ask.reply ? ['cancel', { closed: 'cancelled' }] : ['leave', { reply: 'decline', replied_at: now() }];
    change(ask, patch as Row, tag, { type, reason: said(ask, step as string) });
    return { data: id, error: null };
  };

  const stands = (ask: Row) => {
    const at = askedAt(ask);
    return parts.standsAt({ campaign_id: ask.campaign_id, actor_id: ask.actor_id, town_id: at.town_id, place_key: at.entry_key });
  };
  const buy = ({ ask: id, seen_price, container = null, equipped = false }: Row, tag: Tag): Result => {
    const ask = askFor(id, false);
    const who = ask && parts.inns.guestOf(ask.campaign_id, ask.actor_id);
    if (!ask || !who) return denied;
    const line = parts.madeBefore('inventory_lines', tag)[0];
    if (line && parts.madeBefore('requests', tag).includes(id)) return { data: line, error: null };
    const at = askedAt(ask);
    const price = answerOf(ask)?.price ?? null;
    const seen = isObject(seen_price) ? seen_price : {};
    if (!isOpen(ask)) return no('That was closed already. You paid nothing.');
    if (!price) return no('Your GM names the price of this. You paid nothing.', 'GR426', '{"price": null}');
    if (Object.keys({ ...price, ...seen }).some((coin) => price[coin] !== seen[coin])) return no('The price is different now. You paid nothing.', 'GR426', JSON.stringify({ price }));
    if (!ask.reply && Number(answerOf(ask)!.days) > 0) return no('Order this first. You paid nothing.');
    const clock = parts.clock(ask.campaign_id);
    if (Number(ask.ready_seconds ?? 0) > clock) return no("It isn't ready yet. You paid nothing.");
    if (!stands(ask)) return no(`${String(who.name)} isn't at that shop.`);
    // What was offered by its face comes by its face, whatever the setting's rules say of such things by now.
    const making = madeFor(ask);
    const written = making ? { ...making.made, identified: making.shown.identified } : at.written && at.true_name !== null ? { ...(at.written as Row), identified: false } : at.written;
    if (!written && !parts.shops.itemIn(ask.campaign_id, String(at.item))) return no("That isn't there any more. You paid nothing.", 'GR427');
    const type = 'shop.buy';
    const untagged = parts.untagged(tag, type);
    if (untagged) return untagged;
    const { count } = promptOf(ask);
    const name = nameOf(ask);
    const reason = JSON.stringify({ bought: { who: who.id, count, name, sum: price } });
    const purse = parts.purseOf(ask.campaign_id, who.id)!;
    const held = (purse.coins ?? {}) as Coins;
    const left = paid(held, price, parts.shops.worthsOf(ask.campaign_id), String(who.name));
    if ('refusal' in left) return left.refusal;
    if (Object.keys({ ...held, ...left.coins }).some((coin) => (held[coin] ?? 0) !== (left.coins[coin] ?? 0))) parts.writePurse(purse, left.coins, tag, reason);
    const landed = parts.buying.landBought(ask.campaign_id, who.id, { item: at.item, written: written as Row | null, conditionId: at.condition_id, count, container, equipped }, tag, reason);
    if (landed.error) return landed;
    change(ask, { reply: 'accept', replied_at: ask.replied_at ?? now(), ready_seconds: ask.ready_seconds ?? clock, closed: 'bought' }, tag, { type, reason });
    return landed;
  };

  /** What both reads of an ask say. */
  const stateOf = (ask: Row): Row => {
    const [price, days] = [answerOf(ask)?.price ?? null, answerOf(ask)?.days ?? null];
    const clock = parts.clock(ask.campaign_id);
    const ready = (ask.ready_seconds as number | null) ?? (days === null ? null : readyAt(ask.campaign_id, clock, days));
    return {
      id: ask.id, version: ask.version, actor_id: ask.actor_id, name: nameOf(ask), words: ask.kind === 'shopAskWords' ? ask.text : null, thing: madeFor(ask)?.shown ?? null, count: promptOf(ask).count,
      state: ask.status === 'waiting' ? 'waiting' : ask.reply === 'accept' ? 'order' : price ? 'offer' : 'notAvailable', price, days, ready_at: ready, ready: ready !== null && ready <= clock,
    };
  };
  const inPlay = (id: unknown) => tables.actors!.find((a) => a.id === id && (a.approval ?? 'approved') === 'approved' && (a.status ?? 'active') === 'active');
  const openAsks = (campaign: unknown) =>
    tables.requests!.filter((r) => r.campaign_id === campaign && isAsk(r.kind) && isOpen(r)).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));

  const read = (campaign: unknown, reader: unknown, onlyActor: unknown = null, onlyKey: string | null = null): Row[] =>
    openAsks(campaign).flatMap((ask) => {
      const who = inPlay(ask.actor_id);
      const at = askedAt(ask);
      const town = parts.whereOf(campaign, ask.actor_id)?.town;
      if (!who || !townRequestReadable([who], ask, reader) || town?.id !== at.town_id || (onlyActor !== null && who.id !== onlyActor)) return [];
      const key = parts.keyNow(town!, String(at.entry_key));
      const open = parts.namesTo(town!, reader).find((n) => n.entry_key === key && n.listed && n.shop);
      if (onlyKey !== null && open?.entry_key !== onlyKey) return [];
      const seller = parts.shops.sellerOf(town!, key);
      const made = !!open && at.make !== '' &&
        tables.town_shop_marks!.some((m) => m.campaign_id === campaign && m.town_id === town!.id && m.shop === seller && m.trade === at.trade && m.make === at.make && m.what === 'shown' && m.value === true && !m.undone);
      return [{ ...stateOf(ask), key: open?.entry_key ?? null, shop: open?.name ?? null, trade: open ? at.trade : null, ref: open ? at.ref : null, make: made ? { id: at.make, name: at.make_name } : null, here: stands(ask) }];
    });

  const readForGm = (campaign: unknown): Row[] =>
    openAsks(campaign).filter((ask) => inPlay(ask.actor_id)).map((ask) => {
      const at = askedAt(ask);
      const town = tables.places!.find((p) => p.id === at.town_id)!;
      const key = parts.keyNow(town, String(at.entry_key));
      const shop = parts.shops.shopIn(campaign, town.id, parts.shops.sellerOf(town, key), String(at.item));
      const trade = ((shop?.trades ?? []) as Row[]).find((t) => t.id === at.trade);
      const price = ((trade?.rows ?? []) as Row[]).find((r) => r.make === at.make && r.item === at.item)?.price;
      return {
        ...stateOf(ask), town_id: at.town_id, key, shop: at.shop_name, trade: at.trade, ref: at.ref, make: at.make === '' ? null : { id: at.make, name: at.make_name }, item: at.item, made: madeFor(ask)?.made ?? null,
        true_name: at.true_name ?? (madeFor(ask)?.shown.identified === false ? parts.plainText(String(madeFor(ask)!.made.name)) : null),
        special_work: trade?.special_work ?? '', usual: isObject(price) ? Object.fromEntries(Object.entries(price).map(([coin, n]) => [coin, Number(n) * promptOf(ask).count])) : null,
      };
    });

  // mirrors: private.shop_ask_said from 20270102001400_town_2680_service_asks.sql
  const saidOf = (r: Row): Row => (isAsk(r.kind) ? { shop: askedAt(r).shop_name, make: askedAt(r).make_name } : { shop: parts.otherPlaceOf(r), make: '' });
  /** private.scene_part_requests: a town's requests are the GM's there, while they are open, with the shop and the make. */
  const inScene = (rows: readonly Row[], gm: boolean): Row[] =>
    rows.flatMap((r) => (!isTownRequest(r.kind) ? [r] : gm && isOpen(r) ? [{ ...r, prompt: { ...promptOf(r), ...saidOf(r) } }] : []));

  const rpcs: Record<string, (args: Row, tag: Tag) => Result> = {
    ask_in_town_shop: (args, tag) => parts.allOrNothing(() => askIn(args, tag)),
    ask_town_shop_in_words: (args, tag) => parts.allOrNothing(() => askInWords(args, tag)),
    answer_shop_ask: (args, tag) => parts.allOrNothing(() => answer(args, tag)),
    order_shop_ask: (args, tag) => parts.allOrNothing(() => order(args, tag)),
    drop_shop_ask: (args, tag) => parts.allOrNothing(() => drop(args, tag)),
    buy_shop_ask: (args, tag) => parts.allOrNothing(() => buy(args, tag)),
    shop_asks_for_gm: ({ campaign }) => ({ data: parts.isGm(campaign) ? readForGm(campaign) : null, error: null }),
  };
  return { rpcs, read, inScene };
}
