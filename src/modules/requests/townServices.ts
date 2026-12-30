// Services in a town (#2264; docs/specs/town.md, TWN9; L8 and L15; twn-44, twn-46, twn-58, twn-60, twn-64; the migration
// …_town_2264_services.sql). Data and logic only: the pop-up comes in a thread of its own.
//   * The pop-up asks when it opens: nothing of a service is in the Scene's reads. A player reads the services of the place
//     where their own character stands, and a common service of the setting from any place in the town; the GM reads all.
//   * A line that starts hidden has an eye only when it names an item. One with none is the GM's alone: nobody opens it,
//     nobody pays for it, and no answer to a player says that it is there.
//   * `service.pay`: the coins go at once and nothing comes into the pack. A line that sells a thing is a purchase:
//     `shop.buy` (townShopBuy.ts), with `service`.
//   * Another price than the player read, a line that is gone and too little coin are answers, as in a shop.
import { defineCommand, fromError, isGm, isMember, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { LogSentence } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import { readTownPrice } from '../library/packShops.ts';
import { readServiceAsks, type ServiceAsk } from './townServiceAsks.ts';
import { inBrackets, isRecord, notBought, paidIn, type Buyer, type NotBought } from './townShopBuy.ts';
import type { Coins } from './townShops.ts';

/** One line of the services at a place, as a player reads it. */
export interface ServiceRow {
  /** How the row is named back to the database. */
  ref: string;
  /** The item whose words the row opens; null when it has none. */
  item: string | null;
  name: string;
  note: string;
  /** The unit of the price, in words; '' when none. */
  per: string;
  /** Null is an Ask: the GM names it. */
  price: Coins | null;
  /** What the book says of a price that is an Ask ("2 heron to 9 heron"); '' when it says nothing. */
  ask: string;
  /** It works on an item that the player hands over. Paid with `service.leaveItem` (townLeftItems.ts). */
  onItem: boolean;
  /** It sells a thing, which goes into the pack: bought with `shop.buy`, not paid with `service.pay`. */
  thing: boolean;
}

/** The services behind one row of the town, as the player of a character reads them. */
export interface OpenServices {
  name: string;
  /** In the pack's order; may be empty at a place that offers services. */
  rows: ServiceRow[];
  /** What the character asked for here, and was offered (#2680), the first asked first. */
  asks: ServiceAsk[];
}

/** A line as the GM reads it. */
export interface GmServiceRow extends ServiceRow {
  /** It starts hidden from players; `shown`: they may read it (always true of any other line). */
  special: boolean;
  shown: boolean;
  /** The GM can open it to players: it starts hidden and names an item. Without an eye, a hidden line is the GM's alone. */
  eye: boolean;
  /** What players call its item, whose name they may not read. */
  face: string | null;
}

export interface GmServices {
  /** The place offers services. False: it is a shop or an inn alone, and these lines belong on that page. */
  own: boolean;
  rows: GmServiceRow[];
}

type Sent = Record<string, unknown>;
const records = (value: unknown): Sent[] => (Array.isArray(value) ? value.filter(isRecord) : []);
const text = (value: unknown): string => (typeof value === 'string' ? value : '');
const orNull = (value: unknown): string | null => (typeof value === 'string' ? value : null);
const NO_COINS: ReadonlySet<string> = new Set();

const rowOf = (row: Sent): ServiceRow => {
  const price = isRecord(row.price) ? (row.price as Coins) : null;
  const said = price ? null : readTownPrice(row.ask, NO_COINS);
  return {
    ref: text(row.ref), item: orNull(row.item), name: text(row.name), note: text(row.note), per: text(row.per), price, ask: said && 'ask' in said ? said.ask : '',
    onItem: row.on_item === true, thing: row.thing === true,
  };
};
const gmRowOf = (row: Sent): GmServiceRow => {
  const read = rowOf(row);
  const special = row.special === true;
  return { ...read, special, shown: row.shown === true, eye: special && read.item !== null, face: orNull(row.face) };
};

/** The services as public.town_services_for_players sends them; null for none. Pure. */
export const readOpenServices = (sent: unknown): OpenServices | null => (isRecord(sent) ? { name: text(sent.name), rows: records(sent.rows).map(rowOf), asks: readServiceAsks(sent.asks) } : null);
/** The services as public.town_services_for_gm sends them; null for none. Pure. */
export const readGmServices = (sent: unknown): GmServices | null => (isRecord(sent) ? { own: sent.own === true, rows: records(sent.rows).map(gmRowOf) } : null);

/**
 * The services behind the row `key` of the town's names (TownName.key), as the player of the character `who` reads them.
 * `services` null: there is nothing to read, and the answer never says why. The whole null: it couldn't be read.
 * `asPlayer`: the GM's view as that character's player.
 */
export async function loadOpenServices(db: Db, { campaignId, who, key }: { campaignId: string; who: string; key: string }, asPlayer?: string): Promise<{ services: OpenServices | null } | null> {
  const { data, error } = await db.rpc('town_services_for_players', { campaign: campaignId, who, entry_key: key, ...(asPlayer ? { as_player: asPlayer } : {}) });
  return error ? null : { services: readOpenServices(data) };
}

/** The same as the GM reads it, whole. `townId`: the settlement's places row. */
export async function loadGmServices(db: Db, { campaignId, townId, key }: { campaignId: string; townId: string; key: string }): Promise<{ services: GmServices | null } | null> {
  const { data, error } = await db.rpc('town_services_for_gm', { campaign: campaignId, town: townId, entry_key: key });
  return error ? null : { services: readGmServices(data) };
}

/** What is paid for: who pays, the row's key in the town's names, the line, its price as the player read it, and 1 to 99. */
export interface ServicePayment {
  buyer: Buyer;
  key: string;
  ref: string;
  /** A line with no price has Ask in place of its button. */
  price: Coins;
  count: number;
}
/** The same for a service that was asked for (#2680, townServiceAsks.ts): `ask` is its id, and the price is the agreed one. */
export interface ServiceAskPayment extends Pick<ServicePayment, 'buyer' | 'price'> {
  ask: string;
}
/** `purseId` null: the price was 0, so no coin moved and there is nothing to undo; or an ask was paid, whose own row leads to the Undo. */
export type ServiceOutcome = { bought: true; purseId: string | null } | NotBought;

/** "You paid for Letter read aloud ×2 for Wren (4 herons)." */
const paidSentence: LogSentence = ({ events }, { by, names, named, counted }) => {
  const said = paidIn(events);
  return by(`paid for ${said ? counted(said.name || 'a service', said.count) : 'a service'} for ${named(names.characters, said?.who, 'a character')}${inBrackets(said?.sum ?? {}, names)}`);
};

/** A service: the coins go, and nothing comes into the pack. */
export const payForService = defineCommand({
  name: 'service.pay',
  describe: paidSentence,
  describeUndo: ({ events }, { by, names }) => (events.some((e) => names.eventTypes?.get(e.revertsEventId ?? '') === 'service.pay') ? by('undid paying for a service') : null),
  // Its Undo gives the coins back.
  undo: [],
  log: 'simple',
  target: ({ buyer }: ServicePayment | ServiceAskPayment) => buyer,
  allowed: (user: CurrentUser, buyer: Buyer) => isGm(user, buyer.campaignId) || (isMember(user, buyer.campaignId) && buyer.ownerUserId === user.id),
  wrote: (input: ServicePayment | ServiceAskPayment, done: ServiceOutcome) => {
    if (!done.bought) return null;
    return 'ask' in input ? { table: 'requests' as const, id: input.ask } : done.purseId ? { table: 'purses' as const, id: done.purseId } : null;
  },
  run: async (db, _user, asked): Promise<CommandResult<ServiceOutcome>> => {
    const { data, error } =
      'ask' in asked
        ? await db.rpc('pay_service_ask', { ask: asked.ask, seen_price: asked.price })
        : await db.rpc('pay_town_service', { campaign: asked.buyer.campaignId, actor: asked.buyer.id, entry_key: asked.key, ref: asked.ref, how_many: asked.count, seen_price: asked.price });
    if (!error) return ok({ bought: true, purseId: 'ask' in asked ? null : data });
    const why = notBought(error);
    return why ? ok(why) : fromError(error);
  },
});

export const TOWN_SERVICE_COMMANDS = [payForService] as const;
