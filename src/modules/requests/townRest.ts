// A character's own rest in a town (#2273; docs/specs/town.md, TWN11; L9; twn-37, twn-52, twn-63, twn-75; the migration
// …_town_2273_rest.sql). Data and logic only: the pop-ups (M124 to M127, M129, M145) come in a thread of their own.
//   * "Rest here" is a sleep, until the next dawn, or a full day where the setting has one. It moves no clock. The player or
//     the GM starts it; the character needs a room in the town they are in, their own or shared.
//   * The GM alone changes when a full day ends, and ends a rest early. Nothing else in the town ends it; leaving does.
//   * The database writes what each night and each finished day gave when the clock passes it. Healing is #2274's.
//   * Who rests, and until when, is the character's player's and the GM's to read.
import { defineCommand, fromError, isGm, isMember, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { LogEvent, LogSentence } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import { undone } from './townInn.ts';
import { isRecord, notBought, sentIn, type Buyer } from './townShopBuy.ts';

/** 'sleep': until the next dawn; 'day': a full day of rest. */
export type RestKind = 'sleep' | 'day';
/** A rest that is under way; `began` and `ends` on the clock. */
export interface TownRest {
  id: string;
  kind: RestKind;
  began: number;
  ends: number;
}
/** What the pop-up and the tile of a character need. */
export interface OpenRest {
  mine: TownRest | null;
  /** When a sleep that begins now ends; null: they can't go to rest now. */
  sleepEnds: number | null;
  /** The full day that they can choose, in the book's words; null: none. */
  fullDay: { ends: number; text: string } | null;
}
export type GmRest = TownRest & { actorId: string; townId: string };

const restOf = (row: Record<string, unknown>): TownRest => ({ id: String(row.id), kind: row.kind === 'day' ? 'day' : 'sleep', began: Number(row.began), ends: Number(row.ends) });

/** As public.town_rest_for_players sends it; null: they are in no town. Pure. */
export const readOpenRest = (sent: unknown): OpenRest | null =>
  isRecord(sent)
    ? {
        mine: isRecord(sent.mine) ? restOf(sent.mine) : null,
        sleepEnds: typeof sent.sleep === 'number' ? sent.sleep : null,
        fullDay: isRecord(sent.day) ? { ends: Number(sent.day.ends), text: String(sent.day.text) } : null,
      }
    : null;
/** As public.town_rests_for_gm sends them. Pure. */
export const readGmRests = (sent: unknown): GmRest[] =>
  (Array.isArray(sent) ? sent.filter(isRecord) : []).map((row) => ({ ...restOf(row), actorId: String(row.actor_id), townId: String(row.town_id) }));

/** For the player of the character `who`. `rest` null: they are in no town. The whole null: it couldn't be read. `asPlayer`: the GM's view as that player. */
export async function loadRest(db: Db, { campaignId, who }: { campaignId: string; who: string }, asPlayer?: string): Promise<{ rest: OpenRest | null } | null> {
  const { data, error } = await db.rpc('town_rest_for_players', { campaign: campaignId, who, ...(asPlayer ? { as_player: asPlayer } : {}) });
  return error ? null : { rest: readOpenRest(data) };
}

/** For the GM: each character who rests in the town that they are in. Null: not read. */
export async function loadGmRests(db: Db, campaignId: string): Promise<GmRest[] | null> {
  const { data, error } = await db.rpc('town_rests_for_gm', { campaign: campaignId });
  return error ? null : readGmRests(data);
}

/** What the database wrote on the lines under this name. */
const toldIn = (events: readonly LogEvent[]) => events.map(({ reason }) => sentIn(reason).rest).find(isRecord) ?? {};

/** The kind of a line that the clock writes. */
export const REST_NIGHT = 'town.restNight';

/** "Wren slept a night in the town." */
export const restSentence: LogSentence = ({ events }, { names, named }) => {
  const told = toldIn(events);
  const who = named(names.characters, told.who, 'A character');
  switch (told.what) {
    case 'day': return `${who} finished a full day of rest.`;
    case 'over': return `${who} rests no longer.`;
    case 'left': return `${who} left the town and rests no longer.`;
    default: return `${who} slept a night in the town.`;
  }
};

const theirs = (user: CurrentUser, buyer: Buyer) => isGm(user, buyer.campaignId) || (isMember(user, buyer.campaignId) && buyer.ownerUserId === user.id);

/** `done` false: it is not possible now, `message` says why, and nothing changed. */
export type RestOutcome = { done: true; restId: string } | { done: false; message: string };
const outcome = ({ data, error }: { data: string | null; error: Parameters<typeof notBought>[0] | null }): CommandResult<RestOutcome> => {
  if (!error) return ok({ done: true, restId: String(data) });
  const why = notBought(error);
  return why ? ok({ done: false, message: why.message }) : fromError(error);
};
const wrote = (_input: unknown, rest: RestOutcome) => (rest.done ? { table: 'town_rests' as const, id: rest.restId } : null);

/** "Rest here". */
export const restHere = defineCommand({
  name: 'town.restHere',
  describe: ({ events }, { by, names, named }) => {
    const told = toldIn(events);
    return by(`put ${named(names.characters, told.who, 'a character')} to rest ${told.kind === 'day' ? 'for a full day' : 'until dawn'}`);
  },
  describeUndo: undone('town.restHere', 'undid a rest in a town'),
  undo: ['making'],
  log: 'simple',
  target: ({ guest }: { guest: Buyer; kind: RestKind }) => guest,
  allowed: theirs,
  wrote,
  run: async (db, _user, { guest, kind }): Promise<CommandResult<RestOutcome>> => outcome(await db.rpc('rest_in_town', { campaign: guest.campaignId, actor: guest.id, how: kind })),
});

interface RestAsk {
  campaignId: string;
  restId: string;
}

/** The GM sets when a full day of rest ends: `ends`, a time on the clock that is not past. */
export const setRestEnd = defineCommand({
  name: 'town.restUntil',
  describe: ({ events }, { by, names, named }) => by(`changed when the full day of rest of ${named(names.characters, toldIn(events).who, 'a character')} ends`),
  describeUndo: undone('town.restUntil', 'undid a change of when a rest ends'),
  undo: [],
  log: 'simple',
  target: ({ campaignId }: RestAsk & { ends: number }) => ({ campaignId }),
  allowed: (user, { campaignId }) => isGm(user, campaignId),
  wrote,
  run: async (db, _user, { campaignId, restId, ends }): Promise<CommandResult<RestOutcome>> => outcome(await db.rpc('set_town_rest_end', { campaign: campaignId, rest: restId, ends })),
});

/** The GM ends a rest early. What is not finished gives nothing. */
export const endRest = defineCommand({
  name: 'town.endRest',
  describe: ({ events }, { by, names, named }) => by(`ended the rest of ${named(names.characters, toldIn(events).who, 'a character')}`),
  describeUndo: undone('town.endRest', 'undid the end of a rest'),
  undo: [],
  log: 'simple',
  target: ({ campaignId }: RestAsk) => ({ campaignId }),
  allowed: (user, { campaignId }) => isGm(user, campaignId),
  wrote,
  run: async (db, _user, { campaignId, restId }): Promise<CommandResult<RestOutcome>> => outcome(await db.rpc('end_town_rest', { campaign: campaignId, rest: restId })),
});

export const REST_COMMANDS = [restHere, setRestEnd, endRest] as const;
