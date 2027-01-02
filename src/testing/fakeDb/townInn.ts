// The stand-in's copy of an inn in a town (#2269; …_town_2269_rooms.sql): its two reads, a room taken, and food or a bath
// paid for. Its record's Undo is the common one of made rows and of payments. Held to the database by townInn.scenario.ts,
// townInnHidden.scenario.ts and townInnUndo.scenario.ts (src/testing/scenarios/). The copies, checked by the function-lineage check:
// mirrors: private.lodging_pay from 20270102001800_town_2269_rooms.sql
// mirrors: private.town_inn from 20270102001800_town_2269_rooms.sql
// mirrors: private.inn_row_open from 20270102001820_town_2264_services.sql
// mirrors: public.town_inn_for_players from 20270102001860_town_2275_lifestyle.sql
// mirrors: public.town_inn_for_gm from 20270102001830_town_2270_share_room.sql
// mirrors: private.pay_service from 20270102001800_town_2269_rooms.sql
// mirrors: private.inn_guest from 20270102001800_town_2269_rooms.sql
// mirrors: private.inn_row_for from 20270102001820_town_2264_services.sql
// mirrors: private.line_may_open from 20270102001820_town_2264_services.sql
// mirrors: public.take_town_room from 20270102001860_town_2275_lifestyle.sql
// mirrors: public.buy_at_town_inn from 20270102001800_town_2269_rooms.sql
import { readBetweenAdventures } from '../../modules/expedition/betweenAdventures.ts';
import { serviceRowId } from '../../modules/expedition/bookRowShows.ts';
import { innRowOf, offersOf, qualityOf } from '../../modules/expedition/townFields.ts';
import { plainTrimmed as text } from '../../modules/library/linkMarks.ts';
import { readTownPrice, shopServices, type ShopService } from '../../modules/library/packShops.ts';
import { isObject } from './inventory.ts';
import { townPrice, type TownShops } from './townShops.ts';
import { townShare, type ShareParts } from './townShare.ts';
import { settlementReadable } from './townWhere.ts';

type Row = Record<string, unknown>;
type Tables = Record<string, Row[]>;
type Coins = Record<string, number>;
type Result = { data: unknown; error: { message: string; code?: string; details?: string } | null };

const no = (message: string, code = 'P0001', details?: string): Result => ({ data: null, error: { message, code, ...(details ? { details } : {}) } });
const isLive = (room: Row) => (room.ended_by ?? null) === null && room.undone !== true;

/** private.line_may_open: any row but a hidden one that names no item of the campaign. */
export const lineMayOpen = (row: Row): boolean => row.special === false || row.item !== null;

/** The access rule: the GM, and each player their own characters. */
export const roomReadable = settlementReadable;

export interface InnParts<Tag> {
  newId(): string;
  me(): string | null;
  isGm(campaign: unknown): boolean;
  isMember(campaign: unknown): boolean;
  /** Who reads for one of their own characters in play (private.group_read_as): undefined for any other. */
  readerOf(campaign: unknown, who: unknown, asPlayer: unknown): string | undefined;
  /** private.town_where, private.town_names_to and private.town_key_now. */
  whereOf(campaign: unknown, actor: unknown): { town: Row; spot: string | null } | null;
  namesTo(town: Row, reader: unknown): Row[];
  keyNow(town: Row, key: string): string;
  shops: TownShops;
  rulesSets(campaign: unknown): Row[];
  whole(entry: Row): Row;
  /** private.location_now and private.place_chain. */
  entryNow(pack: unknown, entryId: unknown): Row | undefined;
  chain(pack: unknown, entryId: unknown): Row[];
  /** The row of this table that the same request wrote. */
  madeBefore(table: 'town_rooms' | 'purses' | 'town_room_shares', tag: Tag): unknown;
  /** private.begin_coin_action's own refusal: a request with no id. */
  untagged(tag: Tag, command: string): Result | null;
  /** private.pay_price, with its line of the log. */
  pay(campaign: unknown, actor: unknown, sum: Coins, name: string, tag: Tag, reason: string): { purse: unknown } | { refusal: Result };
  clock(campaign: unknown): number;
  /** The character's way of living makes a room of this quality free (./townLifestyle.ts). */
  freeFor(campaign: unknown, actor: unknown, quality: unknown): boolean;
  change(row: Row, patch: Row, tag: Tag, reason: string): void;
  logMade(row: Row, tag: Tag, reason: string): void;
  /** Writes a line of a share (./townShare.ts). */
  logShare: ShareParts<Tag>['log'];
  allOrNothing(run: () => Result): Result;
}

export function townInn<Tag>(tables: Tables, parts: InnParts<Tag>) {
  const rooms = () => tables.town_rooms!;

  const payWays = (campaign: unknown): string[] => {
    const given = readBetweenAdventures(parts.rulesSets(campaign)).lodgingPay;
    return given.length > 0 ? given : ['byDay'];
  };

  /** A place of this town as the pack has it now, for a key of the town's names; undefined for any other. */
  const placeAt = (town: Row, key: string): Row | undefined => {
    if (!town.pack_id || !key.startsWith('place:') || !tables.campaign_packs!.some((cp) => cp.campaign_id === town.campaign_id && cp.pack_id === town.pack_id)) return undefined;
    const here = parts.entryNow(town.pack_id, key.slice('place:'.length));
    const at = parts.entryNow(town.pack_id, town.pack_entry_id);
    return here && at && parts.chain(here.pack_id, here.pack_entry_id).slice(1).includes(at) ? here : undefined;
  };
  /** The lines of the merchants at a place, each with its row, whether it is open, and its price as the pack has it; of two with one id, the first. */
  const merchantLines = (campaign: unknown, here: Row): { line: ShopService; ref: string; shown: boolean; written: unknown }[] => {
    const keys = new Set(parts.shops.worthsOf(campaign).keys());
    const eyeOpen = (ref: string) =>
      tables.place_row_shows!.some((s) => {
        const place = tables.places!.find((p) => p.id === s.place_id);
        return s.campaign_id === campaign && Number(s.group_number) === 0 && s.row_id === ref && s.shown === true && !s.undone && !s.replaced &&
          !!place && !place.undone && place.pack_id === here.pack_id && parts.entryNow(place.pack_id, place.pack_entry_id) === here;
      });
    return tables.library_entries!
      .filter((e) => e.pack_id === here.pack_id && e.kind === 'shop' && !e.removed && parts.entryNow(e.pack_id, text(parts.whole(e).locationId)) === here)
      .sort((a, b) => (String(a.pack_entry_id) < String(b.pack_entry_id) ? -1 : 1))
      .flatMap((shop) =>
        (Array.isArray(parts.whole(shop).services) ? (parts.whole(shop).services as unknown[]) : [])
          .flatMap((raw) => shopServices({ services: [raw] }, keys).map((line) => ({ line, written: (raw as Row).price })))
          .filter(({ line }, i, all) => all.findIndex((other) => other.line.id === line.id) === i)
          .map(({ line, written }) => {
            const ref = serviceRowId(String(shop.pack_entry_id), line.id);
            return { line, ref, shown: !line.special || eyeOpen(ref), written };
          }),
      );
  };

  /** private.town_inn. */
  const innAt = (town: Row, key: string): { rooms: Row[]; food: Row[] } | null => {
    const campaign = town.campaign_id;
    const here = placeAt(town, key);
    if (!here) return null;
    const whole = parts.whole(here);
    if (!offersOf(whole).includes('lodging')) return null;
    const quality = qualityOf(whole);
    const worths = parts.shops.worthsOf(campaign);
    const keys = new Set(worths.keys());
    const beds = (value: unknown) => (Number.isInteger(value) && Number(value) > 0 ? Number(value) : null);
    const lines = merchantLines(campaign, here).flatMap(({ line, ref, shown }) => {
      if (line.onItem) return [];
      const item = line.item ? parts.shops.itemIn(campaign, line.item.id) : undefined;
      const listed = item ? innRowOf(item.whole) : null;
      return [{
        list: line.innList ?? listed?.list ?? 'food',
        told: {
          ref, item: item?.id ?? null, name: line.name, note: line.note, per: line.per || text(item?.whole.per),
          price: townPrice(line.price ?? readTownPrice(item?.price, keys), null, 100, worths),
          sleeps: line.sleeps ?? beds(item?.whole.sleeps), quality: listed?.quality ?? quality?.lodging ?? null,
          special: line.special, shown, face: item?.face ?? null, thing: !!item && !listed && line.innList === null,
        },
      }];
    });
    const items = [...new Set(tables.library_entries!.filter((e) => e.kind === 'item' && !e.removed).map((e) => String(e.pack_entry_id)))]
      .flatMap((id) => parts.shops.itemIn(campaign, id) ?? [])
      .flatMap((item) => {
        const listed = innRowOf(item.whole);
        if (!listed || listed.quality !== quality?.[listed.list]) return [];
        return [{
          list: listed.list,
          told: {
            ref: `item:${item.id}`, item: item.id, name: item.name, note: '', per: text(item.whole.per), price: townPrice(readTownPrice(item.price, keys), null, 100, worths),
            sleeps: beds(item.whole.sleeps), quality: listed.quality as string, special: false, shown: true, face: item.face, thing: false,
          },
        }];
      })
      .sort((a, b) => a.told.name.toLowerCase().localeCompare(b.told.name.toLowerCase()) || (a.told.ref < b.told.ref ? -1 : 1));
    const on = (list: string) => [...lines, ...items].flatMap((row) => (row.list === list ? [row.told] : []));
    return { rooms: on('lodging'), food: on('food') };
  };

  /** private.inn_row_open. */
  const isOpen = (row: Row) => row.shown === true && row.thing === false && lineMayOpen(row) && (row.face === null || String(row.ref).startsWith('service:'));
  const taken = (room: Row): Row => ({ ref: room.room, name: room.name, pay: room.pay, price: room.price, nights_ahead: room.nights_ahead, nights_slept: room.nights_slept });
  const guestOf = (campaign: unknown, actor: unknown): Row | undefined =>
    parts.isMember(campaign)
      ? tables.actors!.find(
          (a) => a.id === actor && a.campaign_id === campaign && (a.kind ?? 'pc') === 'pc' && (a.approval ?? 'approved') === 'approved' && (a.status ?? 'active') === 'active' &&
            (parts.isGm(campaign) || ((a.owner_type ?? 'user') === 'user' && a.owner_user_id === parts.me())),
        )
      : undefined;
  const denied = no("You don't have permission to do that.", '42501');

  // Who shares a room (#2270).
  const shares = townShare<Tag>(tables, {
    newId: parts.newId,
    me: parts.me,
    guestOf,
    whereOf: parts.whereOf,
    bedsOf: (room) => {
      const town = tables.places!.find((p) => p.id === room.town_id);
      return ((town && innAt(town, parts.keyNow(town, String(room.inn)))?.rooms.find((r) => r.ref === room.room)?.sleeps) as number | null | undefined) ?? null;
    },
    madeBefore: parts.madeBefore,
    untagged: parts.untagged,
    clock: parts.clock,
    log: parts.logShare,
  });

  /** private.inn_row_for: the town and the row that `guest` may pay for, or the refusal. */
  const rowFor = (campaign: unknown, guest: Row, key: unknown, part: 'rooms' | 'food', ref: unknown): { town: Row; row: Row } | { refusal: Result } => {
    const gm = parts.isGm(campaign);
    const where = parts.whereOf(campaign, guest.id);
    const open = where && (gm || parts.namesTo(where.town, parts.me()).some((n) => n.entry_key === key && n.listed));
    const row = open ? innAt(where.town, String(key))?.[part].find((r) => r.ref === ref && r.thing === false && lineMayOpen(r) && (gm || isOpen(r))) : undefined;
    if (!where || !row) return { refusal: no("That isn't here now. You paid nothing.", 'GR427') };
    return where.spot === key ? { town: where.town, row } : { refusal: no(`${String(guest.name)} isn't at that inn.`) };
  };

  /** private.pay_service: the purse, null when no coin moved, or the refusal; and the words for the log. */
  const payFor = (guest: Row, command: string, row: Row, seen: unknown, times: number, said: Row, tag: Tag): { purse: unknown; reason: string } | { refusal: Result } => {
    const price = row.price as Coins | null;
    if (!price) return { refusal: no('Your GM names the price of this. You paid nothing.', 'GR426', '{"price": null}') };
    const read = isObject(seen) ? seen : {};
    if (Object.keys({ ...price, ...read }).some((coin) => price[coin] !== read[coin])) return { refusal: no('The price is different now. You paid nothing.', 'GR426', JSON.stringify({ price })) };
    const untagged = parts.untagged(tag, command);
    if (untagged) return { refusal: untagged };
    const sum = Object.fromEntries(Object.entries(price).map(([coin, n]) => [coin, n * times]));
    const reason = JSON.stringify({ paid: { ...said, who: guest.id, count: times, sum } });
    if (times === 0) return { purse: null, reason };
    const done = parts.pay(guest.campaign_id, guest.id, sum, String(guest.name), tag, reason);
    return 'refusal' in done ? done : { purse: Object.values(sum).some((n) => n > 0) ? done.purse : null, reason };
  };

  const take = ({ campaign, actor, entry_key, room, pay_way, seen_price, nights = 0 }: Row, tag: Tag): Result => {
    const guest = guestOf(campaign, actor);
    if (!guest) return denied;
    const before = parts.madeBefore('town_rooms', tag);
    if (before) return { data: before, error: null };
    if (!payWays(campaign).includes(String(pay_way))) return no("A room isn't paid that way here.");
    if (pay_way === 'inAdvance' && !(Number.isInteger(nights) && Number(nights) >= 1 && Number(nights) <= 99)) return no('You can pay for 1 to 99 nights at a time.');
    const picked = rowFor(campaign, guest, entry_key, 'rooms', room);
    if ('refusal' in picked) return picked.refusal;
    const { row, town } = picked;
    // A free room is never paid ahead.
    const free = parts.freeFor(campaign, actor, row.quality);
    const kept = free && pay_way === 'inAdvance' ? 'byDay' : pay_way;
    const ahead = kept === 'inAdvance' ? Number(nights) : 0;
    const paid = payFor(guest, 'lodging.takeRoom', row, seen_price, ahead, { name: String(row.name).slice(0, 120), pay: kept, ...(free ? { free: true } : {}) }, tag);
    if ('refusal' in paid) return paid.refusal;
    const had = rooms().find((r) => r.actor_id === actor && isLive(r));
    if (had && had.town_id === town.id && had.inn === entry_key && had.room === room && (had.pay === kept || had.pay === 'inAdvance')) return no(`${String(guest.name)} has that room already. You paid nothing.`);
    if (had) parts.change(had, { ended_by: 'another', ended_seconds: parts.clock(campaign), updated_at: new Date().toISOString() }, tag, paid.reason);
    const now = new Date().toISOString();
    const made: Row = {
      id: parts.newId(), campaign_id: campaign, actor_id: actor, town_id: town.id, inn: entry_key, room, name: String(row.name).slice(0, 200), price: row.price, pay: kept, quality: ['poor', 'common', 'fancy'].includes(String(row.quality)) ? row.quality : null,
      nights_ahead: ahead, nights_slept: 0, taken_seconds: parts.clock(campaign), ended_seconds: null, ended_by: null, undone: false, created_by: parts.me(), created_at: now, updated_at: now,
    };
    rooms().push(made);
    parts.logMade(made, tag, paid.reason);
    shares.endShareOf(actor, made.id, tag);
    return { data: made.id, error: null };
  };

  const buy = ({ campaign, actor, entry_key, ref, how_many, seen_price }: Row, tag: Tag): Result => {
    const guest = guestOf(campaign, actor);
    if (!guest) return denied;
    const before = parts.madeBefore('purses', tag);
    if (before) return { data: before, error: null };
    if (!Number.isInteger(how_many) || Number(how_many) < 1 || Number(how_many) > 99) return no('You can buy 1 to 99 at a time.');
    const picked = rowFor(campaign, guest, entry_key, 'food', ref);
    if ('refusal' in picked) return picked.refusal;
    const paid = payFor(guest, 'lodging.buy', picked.row, seen_price, Number(how_many), { name: String(picked.row.name).slice(0, 120) }, tag);
    return 'refusal' in paid ? paid.refusal : { data: paid.purse, error: null };
  };

  /** What the one who shares reads of the room: never how it is paid (L9), and no words of an inn that is not named to them. */
  const sharedBy = (who: unknown, reader: unknown, town: Row, key: unknown): Row | null => {
    const room = shares.roomSharedBy(who);
    const at = room && tables.places!.find((p) => p.id === room.town_id);
    if (!room || !at) return null;
    const inn = parts.keyNow(at, String(room.inn));
    const told = parts.namesTo(at, reader).some((n) => n.entry_key === inn && n.listed);
    return { id: room.id, here: at.id === town.id && inn === key, ref: told ? room.room : null, name: told ? room.name : null, payer: room.actor_id, sharers: shares.sharersOf(room).filter((id) => id !== who) };
  };

  const rpcs: Record<string, (args: Row, tag: Tag) => Result> = {
    town_inn_for_players: ({ campaign, who, entry_key, as_player }) => {
      const reader = parts.readerOf(campaign, who, as_player);
      const where = reader === undefined ? null : parts.whereOf(campaign, who);
      const named = where && where.spot === entry_key ? parts.namesTo(where.town, reader).find((n) => n.entry_key === entry_key && n.listed) : undefined;
      const inn = named ? innAt(where!.town, String(entry_key)) : null;
      if (!inn) return { data: null, error: null };
      const told = (rows: Row[]) => rows.filter(isOpen).map((r): Row => ({ ref: r.ref, item: r.face === null ? r.item : null, name: r.name, note: r.note, per: r.per, price: r.price, sleeps: r.sleeps, quality: r.quality }));
      const priced = (rows: Row[], beds: boolean) => told(rows).map(({ quality, ...r }) => (beds ? { ...r, free: parts.freeFor(campaign, who, quality) } : r));
      const mine = rooms().find((r) => r.actor_id === who && isLive(r));
      const here = !!mine && mine.town_id === where!.town.id && parts.keyNow(where!.town, String(mine.inn)) === entry_key;
      return { data: structuredClone({ name: named!.name, rooms: priced(inn.rooms, true), food: priced(inn.food, false), pay: payWays(campaign), mine: mine ? { id: mine.id, here, ...taken(mine), free: mine.pay !== 'inAdvance' && parts.freeFor(campaign, who, mine.quality), sharers: shares.sharersOf(mine) } : null, shared: sharedBy(who, reader, where!.town, entry_key) }), error: null };
    },

    town_inn_for_gm: ({ campaign, town, entry_key }) => {
      const at = parts.isGm(campaign) ? tables.places!.find((p) => p.id === town && p.campaign_id === campaign && !p.undone && (p.settlement || p.safety)) : undefined;
      const inn = at ? innAt(at, String(entry_key)) : null;
      if (!at || !inn) return { data: null, error: null };
      const key = parts.keyNow(at, String(entry_key));
      const sleepers = rooms().filter((r) => r.town_id === at.id && isLive(r) && parts.keyNow(at, String(r.inn)) === key).map((r) => ({ id: r.id, actor_id: r.actor_id, sharers: shares.sharersOf(r), ...taken(r) }));
      return { data: structuredClone({ ...inn, pay: payWays(campaign), sleepers }), error: null };
    },

    take_town_room: (args, tag) => parts.allOrNothing(() => take(args, tag)),
    buy_at_town_inn: (args, tag) => parts.allOrNothing(() => buy(args, tag)),
    share_town_room: (args, tag) => parts.allOrNothing(() => shares.rpcs.share_town_room(args, tag)),
    leave_town_room: (args, tag) => parts.allOrNothing(() => shares.rpcs.leave_town_room(args, tag)),
  };
  return { rpcs, shares, placeAt, merchantLines, innAt, guestOf, payFor };
}
