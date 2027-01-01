// How a character lives in a town (#2275; docs/specs/town.md, TWN12; L9; twn-32, twn-35, twn-62; the migration
// …_town_2275_lifestyle.sql). Data and logic only: the pop-ups (M98 to M102) come in a thread of their own.
//   * One pick a character, in all towns, until it is changed. A pick takes no coin.
//   * The database takes the price of a day at each dawn in a town, before the room's. A room of the way's quality, or a
//     poorer one, is free. A day that is not paid at dusk loses such a room, and the pick stays.
//   * A pick, a price and what is due are the character's player's and the GM's to read; one who shares the room learns nothing.
import { defineCommand, fromError, isGm, isMember, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { LogEvent, LogSentence } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import type { WayOfLiving } from '../expedition/lifestyles.ts';
import { undone } from './townInn.ts';
import { inBrackets, isRecord, notBought, sentIn, type Buyer, type NotBought } from './townShopBuy.ts';
import type { Coins } from './townShops.ts';

/** A way that can be picked. */
export type OpenWay = Pick<WayOfLiving, 'ref' | 'name' | 'note' | 'price' | 'printed'>;
/** The ways in play and the character's own pick (an `OpenWay.ref`). */
export interface OpenLifestyles {
  ways: OpenWay[];
  mine: string | null;
}
/** The same for the GM, with how each character lives. */
export interface GmLifestyles {
  ways: OpenWay[];
  living: { actorId: string; ref: string }[];
}
/** A day of living that is due; `room`: the room that is lost with it at `dusk` (on the clock), null for none. */
export interface DayDue {
  actorId: string;
  dayId: string;
  name: string;
  price: Coins;
  dusk: number;
  room: string | null;
}

const records = (value: unknown) => (Array.isArray(value) ? value.filter(isRecord) : []);
const coins = (value: unknown): Coins | null => (isRecord(value) ? (value as Coins) : null);
const waysOf = (sent: unknown): OpenWay[] =>
  records(sent).map((way) => ({ ref: String(way.ref), name: String(way.name), note: String(way.note), price: coins(way.price), printed: String(way.printed) }));

/** As public.lifestyles_for_players sends them; null while no way is in play. Pure. */
export const readOpenLifestyles = (sent: unknown): OpenLifestyles | null => (isRecord(sent) ? { ways: waysOf(sent.ways), mine: typeof sent.mine === 'string' ? sent.mine : null } : null);
/** As public.lifestyles_for_gm sends them; null while no way is in play. Pure. */
export const readGmLifestyles = (sent: unknown): GmLifestyles | null =>
  isRecord(sent) ? { ways: waysOf(sent.ways), living: records(sent.living).map((one) => ({ actorId: String(one.actor_id), ref: String(one.ref) })) } : null;
/** As public.lifestyle_days_due sends them. Pure. */
export const readDaysDue = (sent: unknown): DayDue[] =>
  records(sent).map((day) => ({
    actorId: String(day.actor_id), dayId: String(day.day_id), name: String(day.name), price: coins(day.price) ?? {}, dusk: Number(day.dusk), room: typeof day.room === 'string' ? day.room : null,
  }));

const as = (asPlayer?: string) => (asPlayer ? { as_player: asPlayer } : {});

/** For the player of the character `who`. `living` null: no way is in play. The whole null: it couldn't be read. `asPlayer`: the GM's view as that player. */
export async function loadLifestyles(db: Db, { campaignId, who }: { campaignId: string; who: string }, asPlayer?: string): Promise<{ living: OpenLifestyles | null } | null> {
  const { data, error } = await db.rpc('lifestyles_for_players', { campaign: campaignId, who, ...as(asPlayer) });
  return error ? null : { living: readOpenLifestyles(data) };
}

/** For the GM. The ways that are switched off are in the GM's own copy of the setting (`readLifestyles`). */
export async function loadGmLifestyles(db: Db, campaignId: string): Promise<{ living: GmLifestyles | null } | null> {
  const { data, error } = await db.rpc('lifestyles_for_gm', { campaign: campaignId });
  return error ? null : { living: readGmLifestyles(data) };
}

/** The days that are due for the reader's characters who are in that town; for the GM all. Null: not read. */
export async function loadDaysDue(db: Db, campaignId: string, asPlayer?: string): Promise<DayDue[] | null> {
  const { data, error } = await db.rpc('lifestyle_days_due', { campaign: campaignId, ...as(asPlayer) });
  return error ? null : readDaysDue(data);
}

/** What the database wrote on the lines under this name. */
const toldIn = (events: readonly LogEvent[], key: 'lifestyle' | 'day' | 'paid') => events.map(({ reason }) => sentIn(reason)[key]).find(isRecord) ?? {};
const wayIn = (told: Record<string, unknown>): string => (typeof told.name === 'string' ? told.name : 'a way of living');

/** The kind of a line that a dawn writes. */
export const LIVING_DAY = 'lifestyle.day';

/** "Wren paid a day of living: Common (2 herons)." */
export const daySentence: LogSentence = ({ events }, { names, named }) => {
  const told = toldIn(events, 'day');
  const who = named(names.characters, told.who, 'A character');
  const way = `${wayIn(told)}${inBrackets(coins(told.sum) ?? {}, names)}`;
  switch (told.what) {
    case 'paid': return `${who} paid a day of living: ${way}.`;
    case 'due': return `${who} could not pay a day of living: ${way}. It is due before dusk.`;
    default: return `${who} lived a day: ${way}.`;
  }
};

const theirs = (user: CurrentUser, buyer: Buyer) => isGm(user, buyer.campaignId) || (isMember(user, buyer.campaignId) && buyer.ownerUserId === user.id);

/** `picked` false: the way is not in play now, and nothing changed. `pickId` null: they lived so already. */
export type PickOutcome = { picked: true; pickId: string | null } | { picked: false; message: string };

/** Picks a way of living (`ref`: an `OpenWay.ref`), in the place of the one before. */
export const pickLifestyle = defineCommand({
  name: 'lifestyle.pick',
  describe: ({ events }, { by, names, named }) => {
    const told = toldIn(events, 'lifestyle');
    return by(`chose a way of living for ${named(names.characters, told.who, 'a character')}: ${wayIn(told)}`);
  },
  describeUndo: undone('lifestyle.pick', 'undid choosing a way of living'),
  // Its Undo opens the pick that this one replaced, in one step.
  undo: ['making'],
  log: 'simple',
  target: ({ buyer }: { buyer: Buyer; ref: string }) => buyer,
  allowed: theirs,
  wrote: (_input, done: PickOutcome) => (done.picked && done.pickId ? { table: 'lifestyle_picks' as const, id: done.pickId } : null),
  run: async (db, _user, { buyer, ref }): Promise<CommandResult<PickOutcome>> => {
    const { data, error } = await db.rpc('pick_lifestyle', { campaign: buyer.campaignId, actor: buyer.id, way: ref });
    if (!error) return ok({ picked: true, pickId: data });
    const why = notBought(error);
    return why ? ok({ picked: false, message: why.message }) : fromError(error);
  },
});

export type DayOutcome = { bought: true; dayId: string } | NotBought;

/** Pays the day of living that is due, before dusk. `price`: the sum as the player read it. */
export const payDay = defineCommand({
  name: 'lifestyle.payDay',
  describe: ({ events }, { by, names, named }) => {
    const told = toldIn(events, 'paid');
    return by(`paid the day of living due for ${named(names.characters, told.who, 'a character')}: ${wayIn(told)}${inBrackets(coins(told.sum) ?? {}, names)}`);
  },
  describeUndo: undone('lifestyle.payDay', 'undid paying a day of living'),
  undo: [],
  log: 'simple',
  target: ({ buyer }: { buyer: Buyer; price: Coins }) => buyer,
  allowed: theirs,
  wrote: (_input, done: DayOutcome) => (done.bought ? { table: 'lifestyle_days' as const, id: done.dayId } : null),
  run: async (db, _user, { buyer, price }): Promise<CommandResult<DayOutcome>> => {
    const { data, error } = await db.rpc('pay_lifestyle_day', { campaign: buyer.campaignId, actor: buyer.id, seen_price: price });
    if (!error) return ok({ bought: true, dayId: data });
    const why = notBought(error);
    return why ? ok(why) : fromError(error);
  },
});

export const LIFESTYLE_COMMANDS = [pickLifestyle, payDay] as const;
