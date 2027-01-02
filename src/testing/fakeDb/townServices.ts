// The stand-in's copy of the services in a town (#2264; …_town_2264_services.sql): its two reads, a service paid for, and a
// line that sells a thing. Their Undo is the common one of payments and of purchases (./payment.ts). Held to the database by
// townServices.scenario.ts, townServicesHidden.scenario.ts and townServicesUndo.scenario.ts (src/testing/scenarios/). The
// copies, checked by the function-lineage check:
// mirrors: private.price_as_written from 20270102001820_town_2264_services.sql
// mirrors: private.town_service_rows from 20270102001820_town_2264_services.sql
// mirrors: public.town_services_for_players from 20270102002020_town_2680_service_asks.sql
// mirrors: public.town_services_for_gm from 20270102001820_town_2264_services.sql
// mirrors: private.service_row_for from 20270102001850_town_2265_left_items.sql
// mirrors: public.pay_town_service from 20270102001850_town_2265_left_items.sql
// mirrors: public.buy_service_thing from 20270102001820_town_2264_services.sql
import { innRowOf, offersOf } from '../../modules/expedition/townFields.ts';
import type { TownService } from '../../modules/expedition/town.ts';
import { plainTrimmed } from '../../modules/library/linkMarks.ts';
import { readTownPrice, type ServiceTerms, type TownPrice } from '../../modules/library/packShops.ts';
import { isObject } from './inventory.ts';
import { lineMayOpen, type townInn } from './townInn.ts';
import { townPrice, type TownShops } from './townShops.ts';

type Row = Record<string, unknown>;
type Tables = Record<string, Row[]>;
type Result = { data: unknown; error: { message: string; code?: string; details?: string } | null };

const no = (message: string, code = 'P0001'): Result => ({ data: null, error: { message, code } });
const isCommon = (key: string) => key.startsWith('service:');

/** private.price_as_written: a price as the pack has it, its words trimmed and its amounts numbers; null when it says nothing. */
const priceAsWritten = (price: unknown): unknown => {
  if (!isObject(price)) return plainTrimmed(price) || null;
  const amounts = (of: Row) => Object.fromEntries(Object.entries(of).filter(([, n]) => typeof n === 'number'));
  const ends = (['from', 'to'] as const).flatMap((end): [string, unknown][] => {
    const said = isObject(price[end]) ? amounts(price[end]) : plainTrimmed(price[end]);
    return (typeof said === 'string' ? said : Object.keys(said).length > 0) ? [[end, said]] : [];
  });
  const kept = { ...amounts(price), ...Object.fromEntries(ends) };
  return Object.keys(kept).length > 0 ? kept : null;
};

export interface ServiceParts<Tag> {
  isGm(campaign: unknown): boolean;
  me(): string | null;
  /** Who reads for one of their own characters in play: undefined for any other. */
  readerOf(campaign: unknown, who: unknown, asPlayer: unknown): string | undefined;
  /** private.town_where, private.town_names_to and private.town_services. */
  whereOf(campaign: unknown, actor: unknown): { town: Row; spot: string | null } | null;
  namesTo(town: Row, reader: unknown): Row[];
  servicesOf(town: Row): (TownService & { written: unknown })[];
  shops: TownShops;
  whole(entry: Row): Row;
  /** The merchants' lines at a place, who may pay there, and private.pay_service (./townInn.ts). */
  inns: Pick<ReturnType<typeof townInn<Tag>>, 'placeAt' | 'merchantLines' | 'guestOf' | 'payFor'>;
  /** private.land_bought (./payment.ts). */
  landBought(campaign: unknown, actor: unknown, goods: { item: unknown; count: number; container: unknown; equipped: unknown }, tag: Tag, reason: string): Result;
  /** The row of this table that the same request wrote. */
  madeBefore(table: 'inventory_lines' | 'purses', tag: Tag): unknown;
  /** private.service_asks_read (./townServiceAsks.ts). */
  asksOf(campaign: unknown, reader: unknown, who: unknown, key: string): Row[];
  allOrNothing(run: () => Result): Result;
}

export function townServices<Tag>(tables: Tables, parts: ServiceParts<Tag>) {
  /** private.town_service_rows. */
  const rowsAt = (town: Row, key: string): { own: boolean; rows: Row[] } | null => {
    if (!town.settlement && !town.safety) return null;
    const campaign = town.campaign_id;
    const worths = parts.shops.worthsOf(campaign);
    const keys = new Set(worths.keys());
    const rowOf = (ref: string, line: { name: string; note: string; price?: TownPrice | null | undefined } & Partial<Pick<ServiceTerms, 'per' | 'onItem' | 'item' | 'innList'>>, written: unknown, { special = false, shown = true, common = false } = {}): Row => {
      const item = line.item ? parts.shops.itemIn(campaign, line.item.id) : undefined;
      const price = townPrice(line.price ?? readTownPrice(item?.price, keys), null, 100, worths);
      const on_item = line.onItem === true;
      return {
        ref, item: item?.id ?? null, name: line.name, note: line.note, per: line.per || (item?.face === null && typeof item.whole.per === 'string' ? item.whole.per.trim() : ''),
        price, ask: price ? null : priceAsWritten(written === undefined ? item?.price : written), special, shown, face: item?.face ?? null,
        thing: !common && !on_item && !!item && innRowOf(item.whole) === null && !line.innList, on_item,
      };
    };
    if (isCommon(key)) {
      const common = parts.servicesOf(town).find((s) => `service:${s.id}` === key && ['identify', 'store', 'loan'].includes(s.kind));
      return common ? { own: true, rows: [rowOf(key, common, common.written, { common: true })] } : null;
    }
    const here = parts.inns.placeAt(town, key);
    if (!here) return null;
    const offers = offersOf(parts.whole(here));
    const rows = parts.inns.merchantLines(campaign, here).map(({ line, ref, shown, written }) => rowOf(ref, line, written, { special: line.special, shown }));
    return { own: offers.includes('service'), rows: offers.includes('lodging') ? rows.filter((r) => r.thing === true || r.on_item === true) : rows };
  };
  const isOpen = (row: Row) => row.shown === true && lineMayOpen(row);

  /** private.service_row_for: the row that `guest` may pay for, or the refusal. */
  const rowFor = (campaign: unknown, guest: Row, key: string, ref: unknown, sells: boolean): { row: Row } | { refusal: Result } => {
    const gm = parts.isGm(campaign);
    const where = parts.whereOf(campaign, guest.id);
    const open = where && (gm || parts.namesTo(where.town, parts.me()).some((n) => n.entry_key === key && n.listed));
    const row = open ? rowsAt(where.town, key)?.rows.find((r) => r.ref === ref && lineMayOpen(r) && (gm || r.shown === true) && r.thing === sells) : undefined;
    if (!where || !row) return { refusal: no("That isn't here now. You paid nothing.", 'GR427') };
    if (!isCommon(key) && where.spot !== key) return { refusal: no(`${String(guest.name)} isn't at that place.`) };
    return { row };
  };

  const trade = ({ campaign, actor, entry_key, ref, how_many, seen_price, container = null, equipped = false }: Row, tag: Tag, sells: boolean): Result => {
    const guest = parts.inns.guestOf(campaign, actor);
    if (!guest) return no("You don't have permission to do that.", '42501');
    const before = parts.madeBefore(sells ? 'inventory_lines' : 'purses', tag);
    if (before) return { data: before, error: null };
    const count = Number(how_many);
    if (!Number.isInteger(how_many) || count < 1 || count > 99) return no(`You can ${sells ? 'buy' : 'pay for'} 1 to 99 at a time.`);
    const picked = rowFor(campaign, guest, String(entry_key), ref, sells);
    if ('refusal' in picked) return picked.refusal;
    if (picked.row.on_item === true) return no('This works on an item. Pick the item to leave. You paid nothing.');
    const paid = parts.inns.payFor(guest, sells ? 'shop.buy' : 'service.pay', picked.row, seen_price, count, { name: String(picked.row.name).slice(0, 120) }, tag);
    if ('refusal' in paid) return paid.refusal;
    return sells ? parts.landBought(campaign, actor, { item: picked.row.item, count, container, equipped }, tag, paid.reason) : { data: paid.purse, error: null };
  };

  const rpcs: Record<string, (args: Row, tag: Tag) => Result> = {
    town_services_for_players: ({ campaign, who, entry_key, as_player }) => {
      const key = String(entry_key);
      const reader = parts.readerOf(campaign, who, as_player);
      const where = reader === undefined ? null : parts.whereOf(campaign, who);
      const named = where && (isCommon(key) || where.spot === key) ? parts.namesTo(where.town, reader).find((n) => n.entry_key === key && n.listed) : undefined;
      const all = named ? rowsAt(where!.town, key) : null;
      const rows = (all?.rows ?? []).filter(isOpen).map((r) => ({ ref: r.ref, item: r.face === null ? r.item : null, name: r.name, note: r.note, per: r.per, price: r.price, ask: r.ask, thing: r.thing, on_item: r.on_item }));
      if (!all || (rows.length === 0 && named!.service !== true)) return { data: null, error: null };
      return { data: structuredClone({ name: named!.name, rows, asks: parts.asksOf(campaign, reader, who, key) }), error: null };
    },
    town_services_for_gm: ({ campaign, town, entry_key }) => {
      const at = parts.isGm(campaign) ? tables.places!.find((p) => p.id === town && p.campaign_id === campaign && !p.undone) : undefined;
      return { data: structuredClone(at ? rowsAt(at, String(entry_key)) : null), error: null };
    },
    pay_town_service: (args, tag) => parts.allOrNothing(() => trade(args, tag, false)),
    buy_service_thing: (args, tag) => parts.allOrNothing(() => trade(args, tag, true)),
  };
  return { rpcs, rowFor, rowsAt };
}
