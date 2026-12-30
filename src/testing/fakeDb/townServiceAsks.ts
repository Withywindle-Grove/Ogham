// The stand-in's copy of a service of a town that a player asks for (#2680; …_town_2680_service_asks.sql). Held to the
// database by townServiceAsks.scenario.ts, townServiceAsksHidden.scenario.ts and townServiceAsksUndo.scenario.ts
// (src/testing/scenarios/). The rules of its steps are those of an ask to sell (./townSell.ts, `saleUndoRefusal`). The
// copies, checked by the function-lineage check:
// mirrors: private.service_ask_for from 20270102001400_town_2680_service_asks.sql
// mirrors: public.ask_town_service from 20270102001400_town_2680_service_asks.sql
// mirrors: public.answer_service_ask from 20270102001400_town_2680_service_asks.sql
// mirrors: public.drop_service_ask from 20270102001400_town_2680_service_asks.sql
// mirrors: private.service_ask_due from 20270102001400_town_2680_service_asks.sql
// mirrors: public.pay_service_ask from 20270102001400_town_2680_service_asks.sql
// mirrors: public.buy_service_ask from 20270102001400_town_2680_service_asks.sql
// mirrors: public.leave_for_service_ask from 20270102001400_town_2680_service_asks.sql
// mirrors: private.service_asks_read from 20270102001400_town_2680_service_asks.sql
// mirrors: public.service_asks_for_gm from 20270102001400_town_2680_service_asks.sql
import { isObject } from './inventory.ts';
import type { LeftParts, townLeftItems } from './townLeftItems.ts';
import { townRequestReadable } from './townOrders.ts';
import type { SellParts } from './townSell.ts';
import type { ServiceParts } from './townServices.ts';

type Row = Record<string, unknown>;
type Tables = Record<string, Row[]>;
type Coins = Record<string, number>;
type Result = { data: unknown; error: { message: string; code?: string; details?: string } | null };

const no = (message: string, code = 'P0001'): Result => ({ data: null, error: { message, code } });
const denied = no("You don't have permission to do that.", '42501');
const STALE = no("That's changed since. Here's the latest.", 'GR409');
const isService = (row: Row) => row.kind === 'serviceAsk';

export interface ServiceAskParts<Tag> extends Pick<SellParts<Tag>, 'me' | 'isGm' | 'isMember' | 'whereOf' | 'namesTo' | 'keyNow' | 'standsAt' | 'groupOf' | 'shops' | 'untagged' | 'allOrNothing'>, Pick<ServiceParts<Tag>, 'landBought'> {
  inns: Pick<LeftParts<Tag>['inns'], 'guestOf' | 'payFor'>;
  /** public.town_services_for_players, and private.town_service_rows (./townServices.ts). */
  servicesFor(campaign: unknown, who: unknown, key: string): { name: string; rows: Row[] } | null;
  servicesAt(town: Row, key: string): { rows: Row[] } | null;
  /** The entry with its hidden half. */
  whole(entry: Row): Row;
  /** private.leave_for_service (./townLeftItems.ts). */
  leaveFor: ReturnType<typeof townLeftItems<Tag>>['leaveFor'];
  write(table: 'requests', row: Row, patch: Row | null, tag: Tag, as: { type: string; reason: string }): void;
  madeBefore(table: 'requests' | 'inventory_lines' | 'town_left_items', tag: Tag): unknown[];
}

export function townServiceAsks<Tag>(tables: Tables, parts: ServiceAskParts<Tag>) {
  /** private.service_asks, by the request's id. One written straight into the table (a test's setup) brings it along as `service_ask`. */
  const kept = new Map<unknown, Row>();
  const askedAt = (ask: Row): Row => {
    if (ask.service_ask) {
      kept.set(ask.id, ask.service_ask as Row);
      delete ask.service_ask;
    }
    return kept.get(ask.id)!;
  };
  const now = () => new Date().toISOString();
  const nameOf = (ask: Row): string | null => (ask.prompt as { name?: string }).name ?? null;
  const priceOf = (ask: Row) => (ask.answer as { price: Coins | null } | null)?.price ?? null;
  const isOpen = (ask: Row) => !ask.undone && ask.status !== 'withdrawn' && !ask.closed && ask.reply !== 'decline';
  const said = (ask: Row, step: string) => JSON.stringify({ asked: { who: ask.actor_id, name: nameOf(ask), count: 1, sum: priceOf(ask), days: null, step } });

  const askFor = (id: unknown, gmOnly: boolean): Row | undefined =>
    tables.requests!.find((r) => {
      const who = tables.actors!.find((a) => a.id === r.actor_id);
      return r.id === id && isService(r) && (parts.isGm(r.campaign_id) ||
        (!gmOnly && parts.isMember(r.campaign_id) && !!who && townRequestReadable([who], r, parts.me()) && (who.approval ?? 'approved') === 'approved' && (who.status ?? 'active') === 'active'));
    });

  const askHere = ({ campaign, actor, entry_key, ref = null, words: written = null }: Row, tag: Tag): Result => {
    const who = parts.inns.guestOf(campaign, actor);
    if (!who || (who.owner_type ?? 'user') !== 'user' || who.owner_user_id !== parts.me()) return denied;
    const before = tables.requests!.find((r) => parts.madeBefore('requests', tag).includes(r.id) && r.campaign_id === campaign && r.actor_id === actor && isService(r));
    if (before) return { data: before.id, error: null };
    const words = String(written ?? '').trim();
    if (ref === null && (words.length < 1 || [...words].length > 500)) return no('Write what you ask for, in 1 to 500 characters.');
    if (ref !== null && words !== '') return no('Ask for a service of the list, or in your own words.');
    const key = String(entry_key);
    const here = parts.servicesFor(campaign, actor, key);
    const line = ref === null ? undefined : here?.rows.find((r) => r.ref === ref);
    if (!here || (ref !== null && !line)) return no("That isn't here now.", 'GR427');
    if (line?.price) return no('This has a price. You can pay for it now.');
    const type = 'service.ask';
    const untagged = parts.untagged(tag, type);
    if (untagged) return untagged;
    const { town } = parts.whereOf(campaign, actor)!;
    const when = now();
    const ask: Row = {
      id: crypto.randomUUID(), campaign_id: campaign, expedition_id: null, group_number: parts.groupOf(actor), requester_id: who.owner_user_id, actor_id: actor, kind: 'serviceAsk', direction: 'playerAsks', text: words, cost_text: '',
      prompt: { ...(line ? { name: String(line.name).slice(0, 120) } : {}), count: 1 }, entry: null, status: 'waiting', answer_kind: 'offer', answer: null, answered_by: null, answered_at: null, reply: null,
      replied_at: null, ready_seconds: null, closed: null, undone: false, version: 1, created_by: parts.me(), created_at: when, updated_at: when,
    };
    kept.set(ask.id, {
      town_id: town.id, entry_key: key, place_name: here.name, ref: ref ?? '', on_item: line?.on_item === true,
      item: line?.thing === true ? parts.servicesAt(town, key)!.rows.find((r) => r.ref === ref)!.item : null,
    });
    parts.write('requests', ask, null, tag, { type, reason: said(ask, 'ask') });
    return { data: ask.id, error: null };
  };

  const answer = ({ ask: id, price: given = null, seen_version = null }: Row, tag: Tag): Result => {
    const ask = askFor(id, true);
    if (!ask) return denied;
    if (parts.madeBefore('requests', tag).includes(id)) return { data: id, error: null };
    if (ask.reply) return no('The player has answered already.');
    if (!isOpen(ask)) return no('Nobody asks for that any more.');
    if (seen_version !== null && seen_version !== ask.version) return STALE;
    const worths = parts.shops.worthsOf(ask.campaign_id);
    if (given !== null && (!isObject(given) || Object.keys(given).length === 0 || Object.entries(given).some(([coin, n]) => !worths.has(coin) || !Number.isInteger(n) || Number(n) < 0 || Number(n) > 999_999_999))) return no('Write the price in whole coins.');
    const type = 'service.answer';
    const untagged = parts.untagged(tag, type);
    if (untagged) return untagged;
    const answered = { kind: 'serviceAsk', price: given };
    parts.write('requests', ask, { status: 'answered', answer: answered, answered_by: parts.me(), answered_at: now(), updated_at: now() }, tag, { type, reason: said({ ...ask, answer: answered }, 'answer') });
    return { data: id, error: null };
  };

  const drop = ({ ask: id, seen_version }: Row, tag: Tag): Result => {
    const ask = askFor(id, false);
    if (!ask) return denied;
    if (parts.madeBefore('requests', tag).includes(id)) return { data: id, error: null };
    if (seen_version !== ask.version) return STALE;
    if (!isOpen(ask)) return no('That was closed already.');
    const type = 'service.drop';
    const untagged = parts.untagged(tag, type);
    if (untagged) return untagged;
    const waits = ask.status === 'waiting';
    parts.write('requests', ask, { ...(waits ? { status: 'withdrawn' } : { reply: 'decline', replied_at: now() }), updated_at: now() }, tag, { type, reason: said(ask, waits ? 'takeBack' : 'leave') });
    return { data: id, error: null };
  };

  const stands = (ask: Row) => parts.standsAt({ campaign_id: ask.campaign_id, actor_id: ask.actor_id, town_id: askedAt(ask).town_id, place_key: askedAt(ask).entry_key });
  const close = (ask: Row, tag: Tag, as: { type: string; reason: string }) => parts.write('requests', ask, { reply: 'accept', replied_at: now(), closed: 'paid', updated_at: now() }, tag, as);

  /** The three ways to pay: what the caller answers is made by `take`, once the ask may be paid that way. */
  const payAsk = (id: unknown, way: 'service' | 'thing' | 'item', repeat: () => unknown, take: (ask: Row, who: Row, at: Row) => Result & { reason?: string; type?: string }, tag: Tag): Result => {
    const ask = askFor(id, false);
    const who = ask && parts.inns.guestOf(ask.campaign_id, ask.actor_id);
    if (!ask || !who) return denied;
    const before = parts.madeBefore('requests', tag).includes(id) ? repeat() : undefined;
    if (before) return { data: before, error: null };
    const at = askedAt(ask);
    if (!isOpen(ask)) return no('That was closed already. You paid nothing.');
    if (way !== (at.on_item ? 'item' : at.item ? 'thing' : 'service')) return no(at.on_item ? 'This works on an item. Pick the item to leave. You paid nothing.' : 'This service takes no item. You paid nothing.');
    if (!stands(ask)) return no(`${String(who.name)} isn't at that place.`);
    const { reason, type, ...done } = take(ask, who, at);
    if (!done.error) close(ask, tag, { type: type!, reason: reason! });
    return done;
  };
  const paidFor = (ask: Row, who: Row, type: string, seen: unknown, tag: Tag) => parts.inns.payFor(who, type, { price: priceOf(ask) }, seen, 1, { name: nameOf(ask) ?? '' }, tag);

  const payHere = ({ ask: id, seen_price }: Row, tag: Tag): Result =>
    payAsk(id, 'service', () => id, (ask, who) => {
      const type = 'service.pay';
      const paid = paidFor(ask, who, type, seen_price, tag);
      return 'refusal' in paid ? paid.refusal : { data: id, error: null, reason: paid.reason, type };
    }, tag);

  const buy = ({ ask: id, seen_price, container = null, equipped = false }: Row, tag: Tag): Result =>
    payAsk(id, 'thing', () => parts.madeBefore('inventory_lines', tag)[0], (ask, who, at) => {
      if (!parts.shops.itemIn(ask.campaign_id, String(at.item))) return no("That isn't there any more. You paid nothing.", 'GR427');
      const type = 'shop.buy';
      const paid = paidFor(ask, who, type, seen_price, tag);
      if ('refusal' in paid) return paid.refusal;
      return { ...parts.landBought(ask.campaign_id, who.id, { item: at.item, count: 1, container, equipped }, tag, paid.reason), reason: paid.reason, type };
    }, tag);

  const leave = ({ ask: id, line, seen_price, seen_version = null }: Row, tag: Tag): Result =>
    payAsk(id, 'item', () => parts.madeBefore('town_left_items', tag)[0], (ask, who, at) =>
      parts.leaveFor(who, { town: at.town_id, key: String(at.entry_key), ref: at.ref }, { name: nameOf(ask), price: priceOf(ask) }, { line, seen_price, seen_version }, tag), tag);

  const stateOf = (ask: Row): Row => ({
    id: ask.id, version: ask.version, actor_id: ask.actor_id, name: nameOf(ask), words: askedAt(ask).ref === '' ? ask.text : null, price: priceOf(ask),
    state: ask.status === 'waiting' ? 'waiting' : priceOf(ask) ? 'offer' : 'notAvailable', thing: askedAt(ask).item !== null, on_item: askedAt(ask).on_item,
  });
  const inPlay = (id: unknown) => tables.actors!.find((a) => a.id === id && (a.approval ?? 'approved') === 'approved' && (a.status ?? 'active') === 'active');
  const openAsks = (campaign: unknown) => tables.requests!.filter((r) => r.campaign_id === campaign && isService(r) && isOpen(r)).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));

  const read = (campaign: unknown, reader: unknown, onlyActor: unknown = null, onlyKey: string | null = null): Row[] =>
    openAsks(campaign).flatMap((ask) => {
      const who = inPlay(ask.actor_id);
      const at = askedAt(ask);
      const town = parts.whereOf(campaign, ask.actor_id)?.town;
      if (!who || !townRequestReadable([who], ask, reader) || town?.id !== at.town_id || (onlyActor !== null && who.id !== onlyActor)) return [];
      const key = parts.keyNow(town!, String(at.entry_key));
      const open = parts.namesTo(town!, reader).find((n) => n.entry_key === key && n.listed);
      if (onlyKey !== null && open && open.entry_key !== onlyKey) return [];
      return [{ ...stateOf(ask), key: open?.entry_key ?? null, place: open?.name ?? null, ref: open ? at.ref : null, here: stands(ask) }];
    });

  /** private.price_as_written, of a merchant's line: as the pack has it, where ./townServices.ts keeps its words alone. */
  const writtenPrice = (town: Row, line: Row): unknown => {
    const [, shop, id] = String(line.ref).split(':');
    const seller = tables.library_entries!.find((e) => e.pack_id === town.pack_id && e.kind === 'shop' && e.pack_entry_id === shop && !e.removed);
    const found = seller && ((parts.whole(seller).services as Row[] | undefined) ?? []).find((s) => s.id === id);
    return isObject(found?.price) ? found.price : line.ask;
  };
  const readForGm = (campaign: unknown): Row[] =>
    openAsks(campaign).filter((ask) => inPlay(ask.actor_id)).map((ask) => {
      const at = askedAt(ask);
      const town = tables.places!.find((p) => p.id === at.town_id)!;
      const key = parts.keyNow(town, String(at.entry_key));
      const line = at.ref === '' ? undefined : parts.servicesAt(town, key)?.rows.find((r) => r.ref === at.ref);
      return { ...stateOf(ask), town_id: at.town_id, key, place: at.place_name, ref: at.ref, note: line?.note ?? '', per: line?.per ?? '', ask: line && !line.price ? (writtenPrice(town, line) ?? null) : null };
    });

  const rpcs: Record<string, (args: Row, tag: Tag) => Result> = {
    ask_town_service: (args, tag) => parts.allOrNothing(() => askHere(args, tag)),
    answer_service_ask: (args, tag) => parts.allOrNothing(() => answer(args, tag)),
    drop_service_ask: (args, tag) => parts.allOrNothing(() => drop(args, tag)),
    pay_service_ask: (args, tag) => parts.allOrNothing(() => payHere(args, tag)),
    buy_service_ask: (args, tag) => parts.allOrNothing(() => buy(args, tag)),
    leave_for_service_ask: (args, tag) => parts.allOrNothing(() => leave(args, tag)),
    service_asks_for_gm: ({ campaign }) => ({ data: parts.isGm(campaign) ? structuredClone(readForGm(campaign)) : null, error: null }),
  };
  /** The place of an ask, for the GM's Scene. */
  const placeOf = (ask: Row) => askedAt(ask).place_name;
  return { rpcs, read, placeOf };
}
