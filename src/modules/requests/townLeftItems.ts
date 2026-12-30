// An item left at a service of a town (#2265; docs/specs/town.md, TWN9, from "On an item"; L7 and L8; twn-40; the migration
// …_town_2265_left_items.sql). Data and logic only: the pop-ups come in a thread of their own.
//   * A character pays for a service on an item and leaves the item there: one request, one Undo. Of a stack, one.
//   * Meanwhile the item is in no pack: no list, load, light or fight has it, and every command finds it gone.
//   * The GM sets the days and writes the answer, now or later, or says that the service is not available: the coins and the
//     item go back. The owner reads that it waits, then its ready day, and the answer from that day on, never before.
//   * From the ready day on the owner collects it there. The answer stays with the item, for who carries it.
//   * The app never says to a player that the GM wrote an answer before its day: the reads here say nothing of it either.
import { defineCommand, fromError, isGm, isMember, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { LogEvent, LogNames, LogSentence } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import { undone } from './townInn.ts';
import { inBrackets, isRecord, notBought, sentIn, type Buyer, type NotBought } from './townShopBuy.ts';
import type { Coins } from './townShops.ts';

/** An item at a service, as its owner's player reads it in that town. */
export interface LeftItem {
  id: string;
  /** Where: the row of the town's names (empty while the place is not named to them), and the service (ServiceRow.ref) with its name when the item was left. */
  key: string;
  ref: string;
  service: string;
  /** What players call the item. */
  item: string;
  /** When its day starts, in the clock's seconds; null: the GM has not said yet. */
  readyAt: number | null;
  ready: boolean;
  /** The character stands where they can collect it. */
  here: boolean;
  /** The GM's words, from the ready day on: '' for none. Null before it, whatever the GM wrote. */
  answer: string | null;
}

/** The same as the GM reads it, with what they have to do. */
export interface GmLeftItem extends Omit<LeftItem, 'here' | 'answer'> {
  actorId: string;
  townId: string;
  /** The book's words on the service, as they are now. */
  note: string;
  price: Coins;
  /** What the item is, when players know it by its face alone; else null. */
  trueName: string | null;
  /** Whose words the item opens: the pack and its entry; null for one that somebody wrote. */
  entry: { packId: string; id: string } | null;
  lineId: string;
  leftSeconds: number;
  readyDays: number | null;
  answer: string;
}

/** An answer that came back with an item: it stays with the line, whoever carries it. */
export interface LeftAnswer {
  lineId: string;
  service: string;
  answer: string;
}

type Sent = Record<string, unknown>;
const records = (value: unknown): Sent[] => (Array.isArray(value) ? value.filter(isRecord) : []);
const text = (value: unknown): string => (typeof value === 'string' ? value : '');
const numberOrNull = (value: unknown): number | null => (typeof value === 'number' ? value : null);
const readBase = (row: Sent) => ({ id: text(row.id), key: text(row.key), ref: text(row.ref), service: text(row.service), item: text(row.item), readyAt: numberOrNull(row.ready_at), ready: row.ready === true });

/** The items as public.left_items_for_players sends them. Pure. */
export const readLeftItems = (sent: unknown): LeftItem[] => records(sent).map((row) => ({ ...readBase(row), here: row.here === true, answer: typeof row.answer === 'string' ? row.answer : null }));
/** The items as public.left_items_for_gm sends them. Pure. */
export const readGmLeftItems = (sent: unknown): GmLeftItem[] =>
  records(sent).map((row) => ({
    ...readBase(row), actorId: text(row.actor_id), townId: text(row.town_id), note: text(row.note), price: isRecord(row.price) ? (row.price as Coins) : {}, trueName: typeof row.true_name === 'string' ? row.true_name : null,
    entry: typeof row.pack === 'string' && typeof row.entry === 'string' ? { packId: row.pack, id: row.entry } : null,
    lineId: text(row.line_id), leftSeconds: Number(row.left_seconds), readyDays: numberOrNull(row.ready_days), answer: text(row.answer),
  }));

/**
 * What the character `who` left in the town where they are now, the first left first. Null: it couldn't be read, or they are
 * not this player's. `asPlayer`: the GM's view as that character's player.
 */
export async function loadLeftItems(db: Db, { campaignId, who }: { campaignId: string; who: string }, asPlayer?: string): Promise<LeftItem[] | null> {
  const { data, error } = await db.rpc('left_items_for_players', { campaign: campaignId, who, ...(asPlayer ? { as_player: asPlayer } : {}) });
  return error || data === null ? null : readLeftItems(data);
}
/** Everything that is at a service now, in every town, for the GM. Null for anyone else. */
export async function loadGmLeftItems(db: Db, campaignId: string): Promise<GmLeftItem[] | null> {
  const { data, error } = await db.rpc('left_items_for_gm', { campaign: campaignId });
  return error || data === null ? null : readGmLeftItems(data);
}
/** The answers kept beside the items that this person's characters carry; for the GM, every one. */
export async function loadLeftAnswers(db: Db, campaignId: string, asPlayer?: string): Promise<LeftAnswer[] | null> {
  const { data, error } = await db.rpc('left_item_answers', { campaign: campaignId, ...(asPlayer ? { as_player: asPlayer } : {}) });
  return error ? null : records(data).map((row) => ({ lineId: text(row.line_id), service: text(row.service), answer: text(row.answer) }));
}

/** What the database wrote of the item on its lines: whose, its name for players, and the service. */
const leftIn = (events: readonly LogEvent[]): { who: unknown; item: string; service: string; sum: Coins } => {
  for (const { reason } of events) {
    const told = sentIn(reason);
    const paid = isRecord(told.paid) ? told.paid : {};
    const left = isRecord(told.left) ? told.left : paid.left;
    if (isRecord(left)) return { who: left.who, item: text(left.item) || 'an item', service: text(left.service) || 'a service', sum: isRecord(paid.sum) ? (paid.sum as Coins) : {} };
  }
  return { who: undefined, item: 'an item', service: 'a service', sum: {} };
};
const whose = (names: LogNames, named: Parameters<LogSentence>[1]['named'], who: unknown) => named(names.characters, who, 'a character');

/** An item to leave: who pays, the service with its price as the player read it, and the line of their pack. */
export interface LeaveAsk {
  buyer: Buyer;
  key: string;
  ref: string;
  price: Coins;
  /** `version`: the line as the player saw it; left out, any. */
  line: { id: string; version?: number };
}
/** The same for a service that was asked for (#2680, townServiceAsks.ts): `ask` is its id, and the price is the agreed one. */
export interface LeaveForAsk extends Pick<LeaveAsk, 'buyer' | 'price' | 'line'> {
  ask: string;
}
export type LeaveOutcome = { bought: true; leftId: string } | NotBought;

const own = (user: CurrentUser, { campaignId, ownerUserId }: { campaignId: string; ownerUserId: string | null }) => isGm(user, campaignId) || (isMember(user, campaignId) && ownerUserId === user.id);

/** Pays for a service on an item, and leaves the item there. */
export const leaveItem = defineCommand({
  name: 'service.leaveItem',
  // "You left Oak ink at a service for Wren: A page mended (1 heron)."
  describe: ({ events }, { by, names, named }) => {
    const { who, item, service, sum } = leftIn(events);
    return by(`left ${item} at a service for ${whose(names, named, who)}: ${service}${inBrackets(sum, names)}`);
  },
  describeUndo: undone('service.leaveItem', 'undid leaving an item at a service'),
  // Its Undo gives the coins and the item back, in one step.
  undo: ['making'],
  log: 'simple',
  target: ({ buyer }: LeaveAsk | LeaveForAsk) => buyer,
  allowed: own,
  wrote: (_input, done: LeaveOutcome) => (done.bought ? { table: 'town_left_items' as const, id: done.leftId } : null),
  run: async (db, _user, asked): Promise<CommandResult<LeaveOutcome>> => {
    const { buyer, price, line } = asked;
    const item = { line: line.id, seen_price: price, ...(line.version === undefined ? {} : { seen_version: line.version }) };
    const { data, error } =
      'ask' in asked
        ? await db.rpc('leave_for_service_ask', { ...item, ask: asked.ask })
        : await db.rpc('leave_at_town_service', { ...item, campaign: buyer.campaignId, actor: buyer.id, entry_key: asked.key, ref: asked.ref });
    if (!error) return ok({ bought: true, leftId: data });
    const why = notBought(error);
    return why ? ok(why) : fromError(error);
  },
});

/** An item that is at a service: its campaign, and its owner's player. */
export interface LeftRef {
  id: string;
  campaignId: string;
  ownerUserId: string | null;
}
const gmAlone = (user: CurrentUser, item: LeftRef) => isGm(user, item.campaignId);
const wroteItem = ({ item }: { item: LeftRef }) => ({ table: 'town_left_items' as const, id: item.id });

/** The GM says how many days it takes (null: not yet), and the answer ('' for none). Both, as they are from now on. */
export const setReady = defineCommand({
  name: 'service.setReady',
  // "You set 3 days for Oak ink at a service, and wrote the answer."
  describe: ({ events }, { by }) => {
    const { item } = leftIn(events);
    const days = events.find((e) => e.targetTable === 'town_left_items')?.after?.ready_days;
    const words = events.find((e) => e.targetTable === 'town_left_answers')?.after;
    const wrote = words && (text(words.answer) === '' ? 'took the answer away' : 'wrote the answer');
    if (days === undefined) return by(`${wrote ?? 'wrote the answer'} for ${item} at a service`);
    const set = days === null ? `took the ready day off ${item} at a service` : `set ${Number(days)} ${Number(days) === 1 ? 'day' : 'days'} for ${item} at a service`;
    return by(wrote ? `${set}, and ${wrote}` : set);
  },
  describeUndo: undone('service.setReady', 'undid a change to an item at a service'),
  undo: [],
  log: 'simple',
  target: ({ item }: { item: LeftRef; days: number | null; answer: string }) => item,
  allowed: gmAlone,
  run: async (db, _user, { item, days, answer }): Promise<CommandResult<null>> => {
    const { error } = await db.rpc('set_left_item', { item: item.id, days: days as number, answer });
    return error ? fromError(error) : ok(null);
  },
});

/** Not available: the coins and the item go back to the owner, in one step. */
export const refuseLeftItem = defineCommand({
  name: 'service.notAvailable',
  // "You gave Oak ink back to Wren: A page mended is not available (1 heron)."
  describe: ({ events }, { by, names, named }) => {
    const { who, item, service, sum } = leftIn(events);
    return by(`gave ${item} back to ${whose(names, named, who)}: ${service} is not available${inBrackets(sum, names)}`);
  },
  describeUndo: undone('service.notAvailable', 'undid giving an item back from a service'),
  undo: [],
  log: 'simple',
  target: ({ item }: { item: LeftRef }) => item,
  allowed: gmAlone,
  wrote: wroteItem,
  run: async (db, _user, { item }): Promise<CommandResult<null>> => {
    const { error } = await db.rpc('refuse_left_item', { item: item.id });
    return error ? fromError(error) : ok(null);
  },
});

/** The item goes back in the owner's pack: by its player from the ready day on, by the GM at any time. Answers its line. */
export const collectLeftItem = defineCommand({
  name: 'service.collect',
  // "You collected Oak ink for Wren: A page mended."
  describe: ({ events }, { by, names, named }) => {
    const { who, item, service } = leftIn(events);
    return by(`collected ${item} for ${whose(names, named, who)}: ${service}`);
  },
  describeUndo: undone('service.collect', 'undid collecting an item from a service'),
  undo: [],
  log: 'simple',
  target: ({ item }: { item: LeftRef }) => item,
  allowed: own,
  wrote: wroteItem,
  run: async (db, _user, { item }): Promise<CommandResult<string>> => {
    const { data, error } = await db.rpc('collect_left_item', { item: item.id });
    return error ? fromError(error) : ok(data);
  },
});

export const TOWN_LEFT_ITEM_COMMANDS = [leaveItem, setReady, refuseLeftItem, collectLeftItem] as const;
