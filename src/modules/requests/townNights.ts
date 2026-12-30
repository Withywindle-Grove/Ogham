// The nights of a room in a town (#2271; docs/specs/town.md, TWN11; L9; the migrations …_town_2271_dawn.sql and
// …_town_2271_give_up_room.sql). Data and logic only: the notice (M96) is a screen of its own.
//   * The database counts and takes a night's price at each dawn that the clock passes, however the clock moves.
//   * A room by the day whose price the purse can't pay keeps the night due: paid before dusk, or the room is lost.
//   * What is due is the character's player's and the GM's to read. One who shares the room reads only that it is over.
import { defineCommand, fromError, isGm, isMember, ok, type CommandResult } from '../../core/commands.ts';
import type { LogSentence } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import { undone } from './townInn.ts';
import { inBrackets, isRecord, notBought, sentIn, type Buyer, type NotBought } from './townShopBuy.ts';
import type { Coins } from './townShops.ts';

/** A night that is due: the character who pays, the room, the sum, and when the room is lost (on the clock). */
export interface NightDue {
  actorId: string;
  roomId: string;
  name: string;
  price: Coins;
  dusk: number;
}

/** What is due, as public.town_nights_due sends it. Pure. */
export function readNightsDue(sent: unknown): NightDue[] {
  return (Array.isArray(sent) ? sent.filter(isRecord) : []).map((night) => ({
    actorId: String(night.actor_id), roomId: String(night.room_id), name: String(night.name), price: isRecord(night.price) ? (night.price as Coins) : {}, dusk: Number(night.dusk),
  }));
}

/** The nights that are due for the reader's characters who are in their room's town; for the GM all. Null: not read. */
export async function loadNightsDue(db: Db, campaignId: string, asPlayer?: string): Promise<NightDue[] | null> {
  const { data, error } = await db.rpc('town_nights_due', { campaign: campaignId, ...(asPlayer ? { as_player: asPlayer } : {}) });
  return error ? null : readNightsDue(data);
}

/** The kind of a line that a dawn or a dusk writes. */
export const NIGHT = 'lodging.night';

/** "Wren paid a night: The attic (3 herons).", from the line's own words: of another's row nothing is sent. */
export const nightSentence: LogSentence = ({ events }, { names, named }) => {
  const told = events.map(({ reason }) => sentIn(reason).night).find(isRecord) ?? {};
  const who = named(names.characters, told.who, 'A character');
  const room = typeof told.name === 'string' ? told.name : 'a room';
  const sum = inBrackets(isRecord(told.sum) ? (told.sum as Coins) : {}, names);
  switch (told.what) {
    case 'paid': return `${who} paid a night: ${room}${sum}.`;
    case 'due': return `${who} could not pay a night: ${room}${sum}. It is due before dusk.`;
    case 'over': return `The nights that ${who} paid for in advance are over: ${room}.`;
    case 'lost': return `${who} lost a room with a night not paid: ${room}.`;
    case 'ended': return `The room that ${who} shared is over.`;
    default: return `${who} slept a night: ${room}.`;
  }
};

export type NightOutcome = { bought: true; nightId: string } | NotBought;

/** Pays the night that is due, before dusk. `price`: the sum as the player read it. */
export const payNight = defineCommand({
  name: 'lodging.payNight',
  describe: ({ events }, { by, names, named }) => {
    const told = events.map(({ reason }) => sentIn(reason).paid).find(isRecord) ?? {};
    return by(`paid the night due for ${named(names.characters, told.who, 'a character')}: ${String(told.name ?? 'a room')}${inBrackets(isRecord(told.sum) ? (told.sum as Coins) : {}, names)}`);
  },
  describeUndo: undone('lodging.payNight', 'undid paying the night due'),
  undo: [],
  log: 'simple',
  target: ({ buyer }: { buyer: Buyer; price: Coins }) => buyer,
  allowed: (user, buyer) => isGm(user, buyer.campaignId) || (isMember(user, buyer.campaignId) && buyer.ownerUserId === user.id),
  wrote: (_input, done: NightOutcome) => (done.bought ? { table: 'town_nights' as const, id: done.nightId } : null),
  run: async (db, _user, { buyer, price }): Promise<CommandResult<NightOutcome>> => {
    const { data, error } = await db.rpc('pay_town_night', { campaign: buyer.campaignId, actor: buyer.id, seen_price: price });
    if (!error) return ok({ bought: true, nightId: data });
    const why = notBought(error);
    return why ? ok(why) : fromError(error);
  },
});

/** Gives up the room whose night is due, before dusk. No coin moves; who shares it is out of it too. */
export const giveUpRoom = defineCommand({
  name: 'lodging.giveUpRoom',
  describe: ({ events }, { by, names, named }) => {
    const told = events.map(({ reason }) => sentIn(reason).gaveUp).find(isRecord) ?? {};
    return by(`gave up a room for ${named(names.characters, told.who, 'a character')}, with a night not paid: ${typeof told.name === 'string' ? told.name : 'a room'}`);
  },
  describeUndo: undone('lodging.giveUpRoom', 'undid giving up a room'),
  undo: [],
  log: 'simple',
  target: ({ guest }: { guest: Buyer; roomId: string }) => guest,
  allowed: (user, guest) => isGm(user, guest.campaignId) || (isMember(user, guest.campaignId) && guest.ownerUserId === user.id),
  wrote: (_input, row: string) => ({ table: 'town_rooms' as const, id: row }),
  run: async (db, _user, { guest, roomId }): Promise<CommandResult<string>> => {
    const { data, error } = await db.rpc('give_up_town_room', { campaign: guest.campaignId, actor: guest.id, room: roomId });
    return error ? fromError(error) : ok(data);
  },
});
