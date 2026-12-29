// An inn in a town: its rooms, its food and more (#2269; docs/specs/town.md, TWN11; L9 and L15; twn-35, twn-46, twn-47,
// twn-62; the migration …_town_2269_rooms.sql). Data and logic only: the pop-ups come in a thread of their own.
//   * The pop-up asks for the inn when it opens: nothing of it is in the Scene's reads. The database works out what the
//     reader may see: a player at the inn their own character stands in, the GM the whole with who sleeps where.
//   * By the day and afterwards take no coin at the tap; in advance takes the price of 1 to 99 nights at once.
//   * Another price than the player read, a row that is gone and too little coin are answers, as in a shop (townShopBuy.ts).
//   * A room and a payment are the character's player's and the GM's to read, and nobody else learns of them.
import { defineCommand, fromError, isGm, isMember, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { LogEvent, LogSentence } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import type { PayWay } from '../expedition/betweenAdventures.ts';
import { inBrackets, isRecord, notBought, sentIn, type Buyer, type NotBought } from './townShopBuy.ts';
import type { Coins } from './townShops.ts';

/** One line of an inn, as a player reads it. */
export interface InnRow {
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
  /** A room's beds. */
  sleeps: number | null;
}

/** A room that is taken: its name and price of a night as they were then. */
export interface TakenRoom {
  ref: string;
  name: string;
  pay: PayWay;
  price: Coins;
  /** Paid in advance: how many nights, and how many of them were slept. */
  nightsAhead: number;
  nightsSlept: number;
}

/** An inn as the player of the character who stands there reads it. */
export interface OpenInn {
  name: string;
  rooms: InnRow[];
  food: InnRow[];
  /** The ways to pay for a room, in the setting's order; never empty. */
  pay: PayWay[];
  /** The character's own room; `here`: it is in this inn. */
  mine: (TakenRoom & { id: string; here: boolean }) | null;
}

/** A line as the GM reads it. */
export interface GmInnRow extends InnRow {
  quality: string | null;
  /** It starts hidden and has an eye; `shown`: the eye is open (always true of any other line). */
  special: boolean;
  shown: boolean;
  /** What players call an item whose name they may not read. */
  face: string | null;
  /** The line sells a thing for a pack, not a night or a meal: a town's service, not for sale here. */
  thing: boolean;
}

export interface GmInn {
  rooms: GmInnRow[];
  food: GmInnRow[];
  pay: PayWay[];
  /** Who sleeps here, the first to come first. */
  sleepers: (TakenRoom & { actorId: string })[];
}

type Sent = Record<string, unknown>;
const records = (value: unknown): Sent[] => (Array.isArray(value) ? value.filter(isRecord) : []);
const text = (value: unknown): string => (typeof value === 'string' ? value : '');
const orNull = (value: unknown): string | null => (typeof value === 'string' ? value : null);
const number = (value: unknown): number | null => (typeof value === 'number' ? value : null);
const coins = (value: unknown): Coins | null => (isRecord(value) ? (value as Coins) : null);
const ways = (value: unknown): PayWay[] => (Array.isArray(value) ? (value as PayWay[]) : []);

const rowOf = (row: Sent): InnRow => ({ ref: text(row.ref), item: orNull(row.item), name: text(row.name), note: text(row.note), per: text(row.per), price: coins(row.price), sleeps: number(row.sleeps) });
const gmRowOf = (row: Sent): GmInnRow => ({ ...rowOf(row), quality: orNull(row.quality), special: row.special === true, shown: row.shown === true, face: orNull(row.face), thing: row.thing === true });
const takenOf = (room: Sent): TakenRoom => ({ ref: text(room.ref), name: text(room.name), pay: room.pay as PayWay, price: coins(room.price) ?? {}, nightsAhead: number(room.nights_ahead) ?? 0, nightsSlept: number(room.nights_slept) ?? 0 });

/** An inn as public.town_inn_for_players sends it; null for none. Pure. */
export function readOpenInn(sent: unknown): OpenInn | null {
  if (!isRecord(sent)) return null;
  const mine = isRecord(sent.mine) ? { ...takenOf(sent.mine), id: text(sent.mine.id), here: sent.mine.here === true } : null;
  return { name: text(sent.name), rooms: records(sent.rooms).map(rowOf), food: records(sent.food).map(rowOf), pay: ways(sent.pay), mine };
}

/** An inn as public.town_inn_for_gm sends it; null for none. Pure. */
export function readGmInn(sent: unknown): GmInn | null {
  if (!isRecord(sent)) return null;
  const sleepers = records(sent.sleepers).map((room) => ({ ...takenOf(room), actorId: text(room.actor_id) }));
  return { rooms: records(sent.rooms).map(gmRowOf), food: records(sent.food).map(gmRowOf), pay: ways(sent.pay), sleepers };
}

/**
 * The inn where the character `who` stands, as their player reads it. `key`: its row in the town's names (TownName.key).
 * `inn` null: there is nothing to read, and the answer never says why. The whole null: it couldn't be read. `asPlayer`:
 * the GM's view as that character's player.
 */
export async function loadOpenInn(db: Db, { campaignId, who, key }: { campaignId: string; who: string; key: string }, asPlayer?: string): Promise<{ inn: OpenInn | null } | null> {
  const { data, error } = await db.rpc('town_inn_for_players', { campaign: campaignId, who, entry_key: key, ...(asPlayer ? { as_player: asPlayer } : {}) });
  return error ? null : { inn: readOpenInn(data) };
}

/** An inn of a town as its GM reads it. `townId`: the settlement's places row; `key`: the inn's own key in the town. */
export async function loadGmInn(db: Db, { campaignId, townId, key }: { campaignId: string; townId: string; key: string }): Promise<{ inn: GmInn | null } | null> {
  const { data, error } = await db.rpc('town_inn_for_gm', { campaign: campaignId, town: townId, entry_key: key });
  return error ? null : { inn: readGmInn(data) };
}

/** What is asked of an inn: who pays, the inn's key, the row, and its price as the player read it. */
export interface InnAsk {
  buyer: Buyer;
  key: string;
  ref: string;
  /** A row with no price has Ask in place of its button. */
  price: Coins;
}
export type RoomAsk = InnAsk & ({ pay: 'byDay' | 'afterwards' } | { pay: 'inAdvance'; nights: number });

export type RoomOutcome = { bought: true; roomId: string } | NotBought;
/** `purseId` null: the price was 0, so no coin moved and there is nothing to undo. */
export type InnPurchaseOutcome = { bought: true; purseId: string | null } | NotBought;

const mayPay = (user: CurrentUser, buyer: Buyer) => isGm(user, buyer.campaignId) || (isMember(user, buyer.campaignId) && buyer.ownerUserId === user.id);
/** What `lodging.buy` is asked; `count`: 1 to 99. */
export type MealAsk = InnAsk & { count: number };

/** What was paid for, as private.pay_service wrote it on its lines. */
const kept = (events: readonly LogEvent[]): { who: unknown; name: string; count: number; sum: Coins } | null => {
  for (const { reason } of events) {
    const { paid } = sentIn(reason);
    if (isRecord(paid) && typeof paid.name === 'string') return { who: paid.who, name: paid.name, count: Number(paid.count), sum: coins(paid.sum) ?? {} };
  }
  return null;
};

/** "You took a room for Wren: The attic, 3 nights in advance (6 herons)." */
const roomSentence: LogSentence = ({ events }, { by, names, named }) => {
  const said = kept(events);
  const row = events.find((e) => e.targetTable === 'town_rooms' && !e.before)?.after ?? {};
  const nights = Number(row.nights_ahead ?? 0);
  const paid = row.pay === 'inAdvance' ? `${nights} ${nights === 1 ? 'night' : 'nights'} in advance` : row.pay === 'afterwards' ? 'to pay afterwards' : 'to pay by the day';
  return by(`took a room for ${named(names.characters, said?.who ?? row.actor_id, 'a character')}: ${said?.name ?? text(row.name)}, ${paid}${inBrackets(said?.sum ?? {}, names)}`);
};

/** "You bought Eel stew ×2 for Wren (6 herons)." */
const foodSentence: LogSentence = ({ events }, { by, names, named, counted }) => {
  const said = kept(events);
  return by(`bought ${said ? counted(said.name, said.count) : 'something at an inn'} for ${named(names.characters, said?.who, 'a character')}${inBrackets(said?.sum ?? {}, names)}`);
};

const undone = (command: string, words: string): LogSentence => ({ events }, { by, names }) =>
  events.some((e) => names.eventTypes?.get(e.revertsEventId ?? '') === command) ? by(words) : null;

export const takeRoom = defineCommand({
  name: 'lodging.takeRoom',
  describe: roomSentence,
  describeUndo: undone('lodging.takeRoom', 'undid taking a room'),
  // Its Undo gives the coins back and opens the room that this one replaced, in one step.
  undo: ['making'],
  log: 'simple',
  target: ({ buyer }: RoomAsk) => buyer,
  allowed: mayPay,
  wrote: (_input, done: RoomOutcome) => (done.bought ? { table: 'town_rooms' as const, id: done.roomId } : null),
  run: async (db, _user, input): Promise<CommandResult<RoomOutcome>> => {
    const { data, error } = await db.rpc('take_town_room', {
      campaign: input.buyer.campaignId, actor: input.buyer.id, entry_key: input.key, room: input.ref, pay_way: input.pay, seen_price: input.price, ...(input.pay === 'inAdvance' ? { nights: input.nights } : {}),
    });
    if (!error) return ok({ bought: true, roomId: data });
    const why = notBought(error);
    return why ? ok(why) : fromError(error);
  },
});

/** A meal, a bath, stabling: the coins go, and nothing comes into the pack. */
export const buyAtInn = defineCommand({
  name: 'lodging.buy',
  describe: foodSentence,
  describeUndo: undone('lodging.buy', 'undid buying at an inn'),
  undo: [],
  log: 'simple',
  target: ({ buyer }: MealAsk) => buyer,
  allowed: mayPay,
  wrote: (_input, done: InnPurchaseOutcome) => (done.bought && done.purseId ? { table: 'purses' as const, id: done.purseId } : null),
  run: async (db, _user, { buyer, key, ref, price, count }): Promise<CommandResult<InnPurchaseOutcome>> => {
    const { data, error } = await db.rpc('buy_at_town_inn', { campaign: buyer.campaignId, actor: buyer.id, entry_key: key, ref, how_many: count, seen_price: price });
    if (!error) return ok({ bought: true, purseId: data });
    const why = notBought(error);
    return why ? ok(why) : fromError(error);
  },
});

export const TOWN_INN_COMMANDS = [takeRoom, buyAtInn] as const;
