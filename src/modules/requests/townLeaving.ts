// Leaving a town with a room (#2272; docs/specs/town.md, TWN11, "Leaving"; L9; twn-48, twn-70, twn-76; the migration
// …_town_2272_leave.sql). Data and logic only: the pop-ups (M94, M95, M144) and the notice come in a thread of their own.
//   * Start expedition writes a question for each room of a character who goes, but one paid in advance. It waits for nobody.
//   * A room by the day is kept for some nights, counted from the start and paid at once, or given up. A room paid afterwards
//     is paid. Until then no coin moves and no room is lost. The player or the GM answers; the first answer counts.
//   * The question, the sum and the answer are the character's player's and the GM's to read.
import { defineCommand, fromError, isGm, isMember, ok, type CommandResult } from '../../core/commands.ts';
import type { LogSentence } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import { undone } from './townInn.ts';
import { inBrackets, isRecord, notBought, sentIn, type Buyer, type NotBought } from './townShopBuy.ts';
import type { Coins } from './townShops.ts';

/** An open question about a room. */
export interface RoomLeft {
  id: string;
  actorId: string;
  roomId: string;
  name: string;
  /** 'byDay': keep it or give it up; 'afterwards': pay it. */
  pay: 'byDay' | 'afterwards';
  /** By the day: a night's price; afterwards: the whole sum. */
  price: Coins;
  /** By the day: the nights since the start, which the nights to keep it for must pass; afterwards: the nights slept. */
  nights: number;
}

/** The open questions, as public.town_rooms_left sends them. Pure. */
export function readRoomsLeft(sent: unknown): RoomLeft[] {
  return (Array.isArray(sent) ? sent.filter(isRecord) : []).map((row) => ({
    id: String(row.id), actorId: String(row.actor_id), roomId: String(row.room_id), name: String(row.name), pay: row.pay === 'afterwards' ? 'afterwards' : 'byDay',
    price: isRecord(row.price) ? (row.price as Coins) : {}, nights: Number(row.nights),
  }));
}

/** The open questions about the rooms of the reader's characters; for the GM all. Null: not read. `asPlayer`: the GM's view as that player. */
export async function loadRoomsLeft(db: Db, campaignId: string, asPlayer?: string): Promise<RoomLeft[] | null> {
  const { data, error } = await db.rpc('town_rooms_left', { campaign: campaignId, ...(asPlayer ? { as_player: asPlayer } : {}) });
  return error ? null : readRoomsLeft(data);
}

/** The kind of the line that Start expedition writes for one who leaves something behind. */
export const LEFT_TOWN = 'town.leave';

/** "Wren left the town. A room waits for an answer: The attic." */
export const leftSentence: LogSentence = ({ events }, { names, named }) => {
  const told = events.map(({ reason }) => sentIn(reason).left).find(isRecord) ?? {};
  const who = named(names.characters, told.who, 'A character');
  return `${who} left the town${told.rests === true ? ' and rests no longer' : ''}.${typeof told.room === 'string' ? ` A room waits for an answer: ${told.room}.` : ''}`;
};

export type LeavingOutcome = { bought: true; answerId: string } | NotBought;
export interface LeavingAnswer {
  guest: Buyer;
  questionId: string;
  /** By the day: the nights to keep the room for, from the start on. 0: it is given up, or the room paid afterwards is paid. */
  nights: number;
  /** As the question gave it. */
  price: Coins;
}

/** The answer to an open question. */
export const answerLeaving = defineCommand({
  name: 'lodging.answerLeaving',
  describe: ({ events }, { by, names, named }) => {
    const told = events.map(({ reason }) => sentIn(reason).paid).find(isRecord) ?? {};
    const who = named(names.characters, told.who, 'a character');
    const room = String(told.name ?? 'a room');
    const nights = `${Number(told.nights)} ${Number(told.nights) === 1 ? 'night' : 'nights'}`;
    const sum = inBrackets(isRecord(told.sum) ? (told.sum as Coins) : {}, names);
    if (told.pay === 'afterwards') return by(`paid for ${nights} of ${who}: ${room}${sum}`);
    return by(Number(told.nights) > 0 ? `kept a room of ${who} for ${nights}: ${room}${sum}` : `gave up a room of ${who}: ${room}`);
  },
  describeUndo: undone('lodging.answerLeaving', 'undid an answer about a room that was left'),
  // Its Undo gives the coins back and opens the room and the question again, in one step.
  undo: ['making'],
  log: 'simple',
  target: ({ guest }: LeavingAnswer) => guest,
  allowed: (user, guest) => isGm(user, guest.campaignId) || (isMember(user, guest.campaignId) && guest.ownerUserId === user.id),
  wrote: (_input, done: LeavingOutcome) => (done.bought ? { table: 'town_leavings' as const, id: done.answerId } : null),
  run: async (db, _user, { guest, questionId, nights, price }): Promise<CommandResult<LeavingOutcome>> => {
    const { data, error } = await db.rpc('answer_town_leaving', { campaign: guest.campaignId, question: questionId, keep: nights, seen_price: price });
    if (!error) return ok({ bought: true, answerId: data });
    const why = notBought(error);
    return why ? ok(why) : fromError(error);
  },
});
