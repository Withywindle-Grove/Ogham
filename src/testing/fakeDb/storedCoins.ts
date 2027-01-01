// The stand-in's copy of coins stored in a town (#2268; …_town_2268_stored_coins.sql): the two reads and the five commands.
// Their Undo is the common one of made rows and of payments. The sums are the app's own (`storedFee`, `storedGet`), which
// src/testing/storedCoinsCases.ts holds the database to. Held to the database by townStored.scenario.ts,
// townStoredHidden.scenario.ts and townStoredUndo.scenario.ts (src/testing/scenarios/). The copies, checked by the
// function-lineage check:
// mirrors: private.stored_rule from 20270102001890_town_2268_stored_coins.sql
// mirrors: private.months_on from 20270102001890_town_2268_stored_coins.sql
// mirrors: private.stored_free_at from 20270102001890_town_2268_stored_coins.sql
// mirrors: private.coin_store_town from 20270102001890_town_2268_stored_coins.sql
// mirrors: private.stored_there from 20270102001890_town_2268_stored_coins.sql
// mirrors: public.stored_coins_for_players from 20270102001890_town_2268_stored_coins.sql
// mirrors: public.stored_coins_for_gm from 20270102001890_town_2268_stored_coins.sql
// mirrors: private.store_visit from 20270102001890_town_2268_stored_coins.sql
// mirrors: public.store_coins_in_town from 20270102001890_town_2268_stored_coins.sql
// mirrors: public.take_stored_coins from 20270102001890_town_2268_stored_coins.sql
// mirrors: public.ask_stored_coins from 20270102001890_town_2268_stored_coins.sql
// mirrors: public.cancel_stored_coins from 20270102001890_town_2268_stored_coins.sql
// mirrors: public.give_stored_coins from 20270102001890_town_2268_stored_coins.sql
// mirrors: private.town_coin_ask_opened from 20270102001890_town_2268_stored_coins.sql
import { calendarStartOf, monthsOf, startIndex } from '../../modules/expedition/clock.ts';
import type { FreeAfter, StoredPlace } from '../../modules/expedition/townFields.ts';
import { storedGet, takeOutSum, type StoredDeposit, type StoredFee } from '../../modules/requests/storedCoins.ts';
import { isObject } from './inventory.ts';

type Row = Record<string, unknown>;
type Tables = Record<string, Row[]>;
type Coins = Record<string, number>;
type Result = { data: unknown; error: { message: string; code?: string; details?: string } | null };
interface Rule {
  fee: StoredFee;
  after: FreeAfter | null;
}

const no = (message: string, code = 'P0001', detail?: Row): Result => ({ data: null, error: { message, code, ...(detail ? { details: JSON.stringify(detail) } : {}) } });
const DENIED = no("You don't have permission to do that.", '42501');
const OVER = no("That request doesn't wait any more.");
const same = (a: Coins, b: unknown) => isObject(b) && Object.keys({ ...a, ...b }).every((key) => a[key] === (b as Row)[key]);

export interface StoredParts<Tag> {
  newId(): string;
  me(): string | null;
  isGm(campaign: unknown): boolean;
  isMember(campaign: unknown): boolean;
  /** Who reads for one of their own characters in play: undefined for any other. */
  readerOf(campaign: unknown, who: unknown, asPlayer: unknown): string | undefined;
  /** private.inn_guest. */
  guestOf(campaign: unknown, actor: unknown): Row | undefined;
  whereOf(campaign: unknown, actor: unknown): { town: Row } | null;
  namesTo(town: Row, reader: unknown): Row[];
  /** private.money_changer. */
  changerOf(town: Row, key: unknown): unknown;
  storedPlace(campaign: unknown): StoredPlace | undefined;
  worthsOf(campaign: unknown): ReadonlyMap<string, number>;
  dayOf(campaign: unknown): number;
  /** The calendar of the pack on top, and the campaign's own start of it. */
  calendarOf(campaign: unknown): { calendar: Row | undefined; start: unknown };
  clock(campaign: unknown): number;
  untagged(tag: Tag, command: string): Result | null;
  purseOf(campaign: unknown, actor: unknown): Row | undefined;
  changedCoins(purse: Row, coins: Coins, sign: 1 | -1): { coins: Row } | { refusal: Result };
  /** A row made (`patch` null) or changed, with its line. */
  write(table: 'town_deposits' | 'town_coin_asks' | 'purses', row: Row, patch: Row | null, tag: Tag, as: { type: string; reason: string }): void;
  /** What this request already did, in another call. */
  madeBefore(table: 'town_deposits' | 'town_coin_asks' | 'purses', tag: Tag): unknown[];
  allOrNothing(run: () => Result): Result;
}

export function storedCoins<Tag>(tables: Tables, parts: StoredParts<Tag>) {
  const deposits = () => tables.town_deposits!;
  const asks = () => tables.town_coin_asks!;
  const isOpen = (ask: Row) => (ask.ended_by ?? null) === null;
  const worths = (campaign: unknown) => Object.fromEntries(parts.worthsOf(campaign));

  const ruleOf = (campaign: unknown): Rule | null => {
    const place = parts.storedPlace(campaign);
    if (!place) return null;
    const fee = place.fee;
    let taken: StoredFee = fee && 'share' in fee ? { share: fee.share } : null;
    if (fee && 'amount' in fee && /^\d{1,9}\s+\S+(\s+\d{1,9}\s+\S+)*$/.test(fee.amount)) {
      const coins = Object.fromEntries([...fee.amount.replace(/,(?=\s)/g, '').matchAll(/(\d+)\s+(\S+)/g)].map((found) => [found[2]!, Number(found[1])]));
      if (Object.keys(coins).every((coin) => parts.worthsOf(campaign).has(coin))) taken = { coins };
    }
    return { fee: taken, after: place.freeAfter ?? null };
  };
  /** private.months_on. */
  const monthsOn = (campaign: unknown, fromDay: number, months: number): number => {
    const { calendar, start: own } = parts.calendarOf(campaign);
    const year = monthsOf(calendar);
    const lengths = year.map((m) => m.days + m.extraDays.length);
    const start = startIndex(year, calendarStartOf(own) ?? calendarStartOf(calendar?.defaultStart));
    if (!start) return fromDay + 30 * months;
    const before = (at: number) => lengths.slice(0, at % lengths.length).reduce((a, b) => a + b, 0) + Math.floor(at / lengths.length) * lengths.reduce((a, b) => a + b, 0);
    const day = before(start.month) + start.day - 1 + fromDay;
    let at = 0;
    while (before(at + 1) <= day) at += 1;
    const to = at + months;
    return before(to) + Math.min(day - before(at), lengths[to % lengths.length]! - 1) - (before(start.month) + start.day - 1);
  };
  const freeAt = (campaign: unknown, stored: number, after: FreeAfter | null): number | null => {
    if (!after) return null;
    const day = parts.dayOf(campaign);
    const from = Math.floor(stored / day);
    const perWeek = parts.calendarOf(campaign).calendar?.daysPerWeek;
    const week = Number.isInteger(perWeek) && Number(perWeek) > 0 ? Number(perWeek) : 7;
    return day * (after.unit === 'month' ? monthsOn(campaign, from, after.amount) : from + after.amount * (after.unit === 'week' ? week : 1));
  };

  /** What is there, the oldest first. */
  const thereOf = (campaign: unknown, actor: unknown, town: unknown): Row[] =>
    deposits()
      .filter((d) => d.campaign_id === campaign && d.actor_id === actor && d.town_id === town && Number(d.count_left) > 0 && !d.undone)
      .sort((a, b) => Number(a.stored_seconds) - Number(b.stored_seconds));
  const coinsOf = (campaign: unknown, actor: unknown, town: unknown, rule: Rule | null): Record<string, StoredDeposit[]> => {
    const found: Record<string, StoredDeposit[]> = {};
    for (const d of thereOf(campaign, actor, town)) {
      const at = freeAt(campaign, Number(d.stored_seconds), rule?.after ?? null);
      (found[String(d.coin)] ??= []).push({ count: Number(d.count_left), since: Number(d.stored_seconds), freeAt: at, free: at !== null && at <= parts.clock(campaign) });
    }
    return found;
  };
  /** private.stored_out. */
  const outOf = (campaign: unknown, actor: unknown, town: unknown, coin: string, count: number, rule: Rule | null) => {
    const coins = coinsOf(campaign, actor, town, rule);
    const has = (coins[coin] ?? []).reduce((sum, d) => sum + d.count, 0);
    const sum = coin in worths(campaign) ? takeOutSum({ worths: worths(campaign), fee: rule?.fee ?? null, coins }, coin, count) : { no: 'coins' as const };
    return { has, sum };
  };
  /** private.stored_there. */
  const there = (campaign: unknown, actor: unknown, town: unknown, rule: Rule | null): Row => {
    const ask = asks().find((a) => a.campaign_id === campaign && a.actor_id === actor && a.town_id === town && isOpen(a));
    const sum = ask && outOf(campaign, actor, town, String(ask.coin), Number(ask.count), rule).sum;
    return {
      coins: Object.fromEntries(Object.entries(coinsOf(campaign, actor, town, rule)).map(([coin, rows]) => [coin, rows.map(({ freeAt: free_at, ...d }) => ({ ...d, free_at }))])),
      request: ask ? { id: ask.id, coin: ask.coin, count: ask.count, ...(sum && 'get' in sum ? sum : {}) } : null,
    };
  };
  /** private.coin_store_town: `reader` null, the GM. */
  const townFor = (campaign: unknown, actor: unknown, key: unknown, reader: unknown): Row | null => {
    const town = parts.whereOf(campaign, actor)?.town;
    if (!town || !parts.changerOf(town, key) || !parts.storedPlace(campaign)) return null;
    return reader === null || parts.namesTo(town, reader).some((n) => n.entry_key === key && n.listed && n.service) ? town : null;
  };
  /** private.store_visit. */
  const visit = ({ campaign, actor, entry_key, coin, how_many }: Row): { town: Row } | { refusal: Result } => {
    if (!Number.isInteger(how_many) || Number(how_many) < 1 || Number(how_many) > 999_999_999) return { refusal: no('Say how many: a whole number, 1 or more.', '22023') };
    const town = townFor(campaign, actor, entry_key, parts.isGm(campaign) ? null : parts.me());
    if (!town) return { refusal: no('Nobody stores coins there.') };
    return String(coin) in worths(campaign) ? { town } : { refusal: no("Those coins can't be stored.") };
  };
  /** private.stored_out_now. */
  const outNow = (guest: Row, town: unknown, coin: string, count: number): { fee: Coins; get: Coins } | { refusal: Result } => {
    const { has, sum } = outOf(guest.campaign_id, guest.id, town, coin, count, ruleOf(guest.campaign_id));
    if (!('no' in sum)) return sum;
    return { refusal: sum.no === 'coins' ? no(`${String(guest.name)} has ${has} ${coin} stored.`, 'GR422', { name: guest.name, coin, has }) : no('No coins make the rest of that. Take out another number.') };
  };
  const otherFee = (sum: { fee: Coins; get: Coins }) => no('The fee is different now. No coins were moved.', 'GR426', { fee: sum.fee, get: sum.get });
  const asOf = (type: string, actor: unknown, coin: unknown, count: unknown, more: Row = {}) => ({ type, reason: JSON.stringify({ stored: { who: actor, coin, count, ...more } }) });

  /** private.move_stored: the oldest deposits first. */
  const move = (campaign: unknown, actor: unknown, town: unknown, coin: unknown, count: number, get: Coins, tag: Tag, as: { type: string; reason: string }): Result | null => {
    let left = count;
    for (const d of thereOf(campaign, actor, town).filter((row) => row.coin === coin)) {
      const taken = Math.min(left, Number(d.count_left));
      left -= taken;
      if (taken > 0) parts.write('town_deposits', d, { count_left: Number(d.count_left) - taken }, tag, as);
    }
    if (Object.keys(get).length === 0) return null;
    const purse = parts.purseOf(campaign, actor)!;
    const more = parts.changedCoins(purse, get, 1);
    if ('refusal' in more) return more.refusal;
    parts.write('purses', purse, { coins: more.coins }, tag, as);
    return null;
  };
  const made = (args: Row, town: Row, more: Row): Row => ({ id: parts.newId(), campaign_id: args.campaign, actor_id: args.actor, town_id: town.id, coin: args.coin, count: args.how_many, ...more, created_by: parts.me(), created_at: new Date().toISOString() });
  /** The row that this request made before, only of the campaign and character it names now (#2487). */
  const again = (table: 'town_deposits' | 'town_coin_asks', { campaign, actor }: Row, tag: Tag): Result | null => {
    const id = parts.madeBefore(table, tag)[0];
    return id === undefined ? null : { data: tables[table]!.find((r) => r.id === id && r.campaign_id === campaign && r.actor_id === actor)?.id ?? null, error: null };
  };

  const store = (args: Row, tag: Tag): Result => {
    const { campaign, actor, coin, how_many } = args;
    if (!parts.guestOf(campaign, actor)) return DENIED;
    const before = again('town_deposits', args, tag);
    if (before) return before;
    const at = visit(args);
    if ('refusal' in at) return at.refusal;
    const type = 'shop.storeCoins';
    const untagged = parts.untagged(tag, type);
    if (untagged) return untagged;
    const as = asOf(type, actor, coin, how_many);
    const purse = parts.purseOf(campaign, actor)!;
    const less = parts.changedCoins(purse, { [String(coin)]: Number(how_many) }, -1);
    if ('refusal' in less) return less.refusal;
    parts.write('purses', purse, { coins: less.coins }, tag, as);
    const row = made(args, at.town, { count_left: how_many, stored_seconds: parts.clock(campaign), undone: false });
    parts.write('town_deposits', row, null, tag, as);
    return { data: row.id, error: null };
  };
  const take = (args: Row, tag: Tag): Result => {
    const { campaign, actor, coin, how_many } = args;
    const guest = parts.guestOf(campaign, actor);
    const purse = guest && parts.purseOf(campaign, actor);
    if (!purse) return DENIED;
    if (parts.madeBefore('purses', tag).includes(purse.id)) return { data: purse.id, error: null };
    const at = visit(args);
    if ('refusal' in at) return at.refusal;
    const sum = outNow(guest, at.town.id, String(coin), Number(how_many));
    if ('refusal' in sum) return sum.refusal;
    if (Object.keys(sum.fee).length > 0) return otherFee(sum);
    const type = 'shop.takeCoins';
    return parts.untagged(tag, type) ?? move(campaign, actor, at.town.id, coin, Number(how_many), sum.get, tag, asOf(type, actor, coin, how_many)) ?? { data: purse.id, error: null };
  };
  const askFor = (args: Row, tag: Tag): Result => {
    const { campaign, actor, coin, how_many, seen_fee } = args;
    const guest = parts.guestOf(campaign, actor);
    if (!guest) return DENIED;
    const before = again('town_coin_asks', args, tag);
    if (before) return before;
    const at = visit(args);
    if ('refusal' in at) return at.refusal;
    if (asks().some((a) => a.actor_id === actor && a.town_id === at.town.id && isOpen(a))) return no('Stored coins wait for the GM already. Cancel that first.');
    const sum = outNow(guest, at.town.id, String(coin), Number(how_many));
    if ('refusal' in sum) return sum.refusal;
    if (Object.keys(sum.fee).length === 0 || !same(sum.fee, seen_fee)) return otherFee(sum);
    const type = 'shop.askCoins';
    const untagged = parts.untagged(tag, type);
    if (untagged) return untagged;
    const row = made(args, at.town, { asked_seconds: parts.clock(campaign), ended_by: null, ended_seconds: null, fee: null });
    parts.write('town_coin_asks', row, null, tag, asOf(type, actor, coin, how_many, { fee: sum.fee }));
    return { data: row.id, error: null };
  };

  /** private.stored_ask_for. */
  const askOf = (id: unknown, gmOnly: boolean): Row | undefined =>
    asks().find((a) => {
      const owner = tables.actors!.find((c) => c.id === a.actor_id);
      return a.id === id && (parts.isGm(a.campaign_id) || (!gmOnly && parts.isMember(a.campaign_id) && owner?.owner_user_id === parts.me() && (owner.approval ?? 'approved') === 'approved' && (owner.status ?? 'active') === 'active'));
    });
  const cancel = ({ ask: id }: Row, tag: Tag): Result => {
    const ask = askOf(id, false);
    if (!ask) return DENIED;
    if (parts.madeBefore('town_coin_asks', tag).includes(id)) return { data: id, error: null };
    if (!isOpen(ask)) return OVER;
    const type = 'shop.cancelCoins';
    const untagged = parts.untagged(tag, type);
    if (untagged) return untagged;
    parts.write('town_coin_asks', ask, { ended_by: 'cancelled', ended_seconds: parts.clock(ask.campaign_id) }, tag, asOf(type, ask.actor_id, ask.coin, ask.count));
    return { data: id, error: null };
  };
  const give = ({ ask: id, seen_fee, fee }: Row, tag: Tag): Result => {
    const ask = askOf(id, true);
    if (!ask) return DENIED;
    if (parts.madeBefore('town_coin_asks', tag).includes(id)) return { data: id, error: null };
    if (!isOpen(ask)) return OVER;
    const { campaign_id: campaign, actor_id: actor, town_id: town } = ask;
    const [coin, count] = [String(ask.coin), Number(ask.count)];
    const owner = tables.actors!.find((c) => c.id === actor)!;
    if ((owner.status ?? 'active') !== 'active' || parts.whereOf(campaign, actor)?.town.id !== town) return no(`${String(owner.name)} isn't in that town. The coins stay there.`);
    if (!ruleOf(campaign)) return no('Nobody stores coins there.');
    const sum = outNow(owner, town, coin, count);
    if ('refusal' in sum) return sum.refusal;
    if (!same(sum.fee, seen_fee)) return otherFee(sum);
    const known = worths(campaign);
    if (!isObject(fee) || Object.entries(fee).some(([key, n]) => !(key in known) || !Number.isInteger(n) || Number(n) < 0)) return no("A fee is a whole number of the setting's coins, 0 or more.");
    const taken = Object.fromEntries(Object.entries(fee as Coins).filter(([, n]) => n > 0));
    const last = storedGet(known, coin, count, taken);
    if ('no' in last) return no(last.no === 'much' ? 'The fee is more than the coins taken out.' : 'No coins make the rest of that. Take another fee.');
    const type = 'shop.giveCoins';
    const untagged = parts.untagged(tag, type);
    if (untagged) return untagged;
    const as = asOf(type, actor, coin, count, { fee: taken });
    parts.write('town_coin_asks', ask, { ended_by: 'given', ended_seconds: parts.clock(campaign), fee: taken }, tag, as);
    return move(campaign, actor, town, coin, count, last.get, tag, as) ?? { data: id, error: null };
  };

  const rpcs: Record<string, (args: Row, tag: Tag) => Result> = {
    store_coins_in_town: (args, tag) => parts.allOrNothing(() => store(args, tag)),
    take_stored_coins: (args, tag) => parts.allOrNothing(() => take(args, tag)),
    ask_stored_coins: (args, tag) => parts.allOrNothing(() => askFor(args, tag)),
    cancel_stored_coins: (args, tag) => parts.allOrNothing(() => cancel(args, tag)),
    give_stored_coins: (args, tag) => parts.allOrNothing(() => give(args, tag)),
    stored_coins_for_players: ({ campaign, who, entry_key, as_player }) => {
      const reader = parts.readerOf(campaign, who, as_player);
      const town = reader === undefined ? null : townFor(campaign, who, entry_key, reader);
      if (!town) return { data: null, error: null };
      const rule = ruleOf(campaign);
      return { data: { ...there(campaign, who, town.id, rule), fee: rule?.fee ?? null, worths: worths(campaign) }, error: null };
    },
    stored_coins_for_gm: ({ campaign }) => {
      if (!parts.isGm(campaign)) return { data: null, error: null };
      const rule = ruleOf(campaign);
      const rows = [...deposits().filter((d) => Number(d.count_left) > 0 && !d.undone), ...asks().filter(isOpen)].filter((r) => r.campaign_id === campaign);
      const nameOf = (table: 'places' | 'actors', id: unknown) => String(tables[table]!.find((r) => r.id === id)?.name ?? '');
      const held = [...new Map(rows.map((r) => [`${String(r.town_id)} ${String(r.actor_id)}`, r])).values()]
        .sort((a, b) => nameOf('places', a.town_id).localeCompare(nameOf('places', b.town_id)) || nameOf('actors', a.actor_id).localeCompare(nameOf('actors', b.actor_id)))
        .map((r) => ({ ...there(campaign, r.actor_id, r.town_id, rule), town_id: r.town_id, actor_id: r.actor_id }));
      return { data: { open: rule !== null, fee: rule?.fee ?? null, worths: worths(campaign), held }, error: null };
    },
  };
  /** An Undo that opens a request again, while the character has asked anew. */
  const undoRefusal = (changes: readonly Row[]): string | null => {
    const opened = changes.filter((e) => e.target_table === 'town_coin_asks' && e.before && isOpen(e.before as Row)).map((e) => asks().find((a) => a.id === e.target_id));
    return opened.some((ask) => asks().some((a) => a.actor_id === ask?.actor_id && a.town_id === ask?.town_id && a.id !== ask?.id && isOpen(a))) ? "That's changed since. Undo the later change first." : null;
  };
  return { rpcs, undoRefusal };
}
