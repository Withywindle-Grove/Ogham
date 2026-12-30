// A service of a town that a player asks for (#2680; docs/specs/town.md, TWN9; L7, L8 and L15; twn-85; the migration
// …_town_2680_service_asks.sql).
//   * A player asks for a line of the services that has no one price, or for a service in their own words. The GM answers
//     with a price (0 is free), or that it is not available, and can answer again until the player has. There are no days.
//   * The agreed price is paid as the list's own, and the ask is closed in the same step: `service.pay` (townServices.ts), or
//     `shop.buy` for a line that sells a thing (townShopBuy.ts), or `service.leaveItem` for one that works on an item
//     (townLeftItems.ts), each with the ask in place of the line. Its Undo opens the ask again.
//   * All of it is the character's own: another player reads nothing of it, and no change tells them that there is one.
import { defineCommand, fromError, isGm, isMember, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { readTownPrice } from '../library/packShops.ts';
import { SERVICE_ASK } from './townRequestKinds.ts';
import { undone } from './townInn.ts';
import { askedIn, type ShopAskRef } from './townOrders.ts';
import { inBrackets, isRecord, type Buyer } from './townShopBuy.ts';
import type { Coins } from './townShops.ts';

interface AskBase {
  id: string;
  /** What a step on it must name, so that nobody leaves an answer that they did not read. */
  version: number;
  actorId: string;
  /** The line's name; '' for the player's own words. */
  name: string;
  /** What the player wrote; null: they asked for a line of the list. */
  words: string | null;
  state: 'waiting' | 'offer' | 'notAvailable';
  /** Null until there is an offer. */
  price: Coins | null;
  /** As of its line (ServiceRow): it is bought with `shop.buy`, or paid with `service.leaveItem`. */
  thing: boolean;
  onItem: boolean;
}
/** The place's row in the town's names, and the line there (ServiceRow.ref; '' for the player's own words). */
export interface ServiceAskedAt {
  key: string;
  place: string;
  ref: string;
}
export interface ServiceAsk extends AskBase {
  /** Null: the place is closed to players since. What was agreed stands, and is paid from any place in the town. */
  at: ServiceAskedAt | null;
  /** The character stands where they can pay for it. */
  here: boolean;
}
export interface GmServiceAsk extends AskBase {
  at: ServiceAskedAt;
  townId: string;
  /** The book's words on the line and its unit, as they are now; '' for the player's own words. */
  note: string;
  per: string;
  /** The book's price in words ("2 heron to 9 heron"); '' when it says nothing. */
  bookPrice: string;
  /** The lower end of a price with two ends, in coins: where the GM's answer starts. Null for any other price. */
  startsAt: Coins | null;
}

type Sent = Record<string, unknown>;
const records = (value: unknown): Sent[] => (Array.isArray(value) ? value.filter(isRecord) : []);
const text = (value: unknown): string => (typeof value === 'string' ? value : '');
const readBase = (row: Sent): AskBase => ({
  id: text(row.id),
  version: Number(row.version),
  actorId: text(row.actor_id),
  name: text(row.name),
  words: typeof row.words === 'string' ? row.words : null,
  state: row.state === 'offer' || row.state === 'notAvailable' ? row.state : 'waiting',
  price: isRecord(row.price) ? (row.price as Coins) : null,
  thing: row.thing === true,
  onItem: row.on_item === true,
});
const readAt = (row: Sent): ServiceAskedAt => ({ key: text(row.key), place: text(row.place), ref: text(row.ref) });
const NO_COINS: ReadonlySet<string> = new Set();
/** A coin map as the pack wrote it, in whole numbers. */
const coinsOf = (value: unknown): Coins | null =>
  isRecord(value) && Object.keys(value).length > 0 && Object.values(value).every((n) => Number.isInteger(n) && Number(n) >= 0) ? (value as Coins) : null;

/** The asks as private.service_asks_read sends them. Pure. */
export const readServiceAsks = (sent: unknown): ServiceAsk[] => records(sent).map((row) => ({ ...readBase(row), at: typeof row.key === 'string' ? readAt(row) : null, here: row.here === true }));
/** Those among the orders of the Scene's town, beside the asks at its shops. Pure. */
export const serviceAsksIn = (orders: readonly Sent[]): ServiceAsk[] => readServiceAsks(orders.filter((row) => row.service === true));
/** The asks as public.service_asks_for_gm sends them. Pure. */
export const readGmServiceAsks = (sent: unknown): GmServiceAsk[] =>
  records(sent).map((row) => {
    const said = readTownPrice(row.ask, NO_COINS);
    return {
      ...readBase(row),
      at: readAt(row),
      townId: text(row.town_id),
      note: text(row.note),
      per: text(row.per),
      bookPrice: 'ask' in said ? said.ask : '',
      startsAt: isRecord(row.ask) ? coinsOf(row.ask.from) : null,
    };
  });

/** Every open ask for a service, in every town, for the GM. Null for anyone else, or when it couldn't be read. */
export async function loadGmServiceAsks(db: Db, campaignId: string): Promise<GmServiceAsk[] | null> {
  const { data, error } = await db.rpc('service_asks_for_gm', { campaign: campaignId });
  return error || data === null ? null : readGmServiceAsks(data);
}

/** An ask as the GM's Scene has it among its requests: enough for a notice. */
export interface ServiceAskNotice {
  id: string;
  actorId: string;
  /** '' for the player's own words. */
  name: string;
  words: string | null;
}
/** The asks that wait for the GM, the first asked first, out of the requests of a Scene as sent. Pure. */
export const waitingServiceAsks = (requests: readonly Sent[]): ServiceAskNotice[] =>
  requests
    .filter((r) => r.kind === SERVICE_ASK && r.status === 'waiting')
    .map(({ id, actor_id, prompt, text: written }) => ({ id: text(id), actorId: text(actor_id), name: isRecord(prompt) ? text(prompt.name) : '', words: text(written) || null }))
    .reverse();

/** What a player asks for: a line that they read (`ref`), or their own words, 1 to `ASK_WORDS_MAX` characters. */
export type ServiceAsking = { buyer: Buyer; key: string } & ({ ref: string } | { words: string });
export const askForService = defineCommand({
  name: 'service.ask',
  // "You asked for A map copied for Wren." In words: "You asked for a service for Wren."
  describe: ({ events }, { by, names, named }) => {
    const { who, name } = askedIn(events, 'a service');
    return by(`asked for ${name} for ${named(names.characters, who, 'a character')}`);
  },
  describeUndo: undone('service.ask', 'undid asking for a service'),
  undo: ['making'],
  log: 'simple',
  target: ({ buyer }: ServiceAsking) => buyer,
  allowed: (user: CurrentUser, buyer: Buyer) => isMember(user, buyer.campaignId) && buyer.ownerUserId === user.id,
  wrote: (_input, id: string) => ({ table: 'requests' as const, id }),
  run: async (db, _user, asked): Promise<CommandResult<string>> => {
    const { data, error } = await db.rpc('ask_town_service', {
      campaign: asked.buyer.campaignId,
      actor: asked.buyer.id,
      entry_key: asked.key,
      ...('ref' in asked ? { ref: asked.ref } : { words: asked.words }),
    });
    return error ? fromError(error) : ok(data);
  },
});

/** The GM's answer: a price, or null for Not available. */
export interface ServiceAnswer {
  ask: ShopAskRef;
  price: Coins | null;
}
export const answerServiceAsk = defineCommand({
  name: 'service.answer',
  // "You offered A map copied to Wren (9 heron)."
  describe: ({ events }, { by, names, named }) => {
    const { who, name, sum } = askedIn(events, 'a service');
    const asker = named(names.characters, who, 'a character');
    return by(sum ? `offered ${name} to ${asker}${inBrackets(sum, names)}` : `told ${asker} that ${name} is not available`);
  },
  describeUndo: undone('service.answer', 'undid an answer for a service'),
  undo: [],
  log: 'simple',
  target: ({ ask }: ServiceAnswer) => ask,
  allowed: (user: CurrentUser, ask: ShopAskRef) => isGm(user, ask.campaignId),
  wrote: ({ ask }: ServiceAnswer) => ({ table: 'requests' as const, id: ask.id }),
  run: async (db, _user, { ask, price }: ServiceAnswer): Promise<CommandResult<null>> => {
    const { error } = await db.rpc('answer_service_ask', { ask: ask.id, price, seen_version: ask.version });
    return error ? fromError(error) : ok(null);
  },
});

/** Lets go what was read: takes back an ask that waits, or leaves an offer or Not available. */
export const dropServiceAsk = defineCommand({
  name: 'service.drop',
  // "You took back the ask for A map copied for Wren."
  describe: ({ events }, { by, names, named }) => {
    const { who, name, step } = askedIn(events, 'a service');
    return by(`${step === 'takeBack' ? 'took back the ask' : 'left the answer'} for ${name} for ${named(names.characters, who, 'a character')}`);
  },
  describeUndo: undone('service.drop', 'undid letting go of an ask for a service'),
  undo: [],
  log: 'simple',
  target: ({ ask }: { ask: ShopAskRef }) => ask,
  allowed: (user: CurrentUser, { campaignId, ownerUserId }: ShopAskRef) => isGm(user, campaignId) || (isMember(user, campaignId) && ownerUserId === user.id),
  wrote: ({ ask }: { ask: ShopAskRef }) => ({ table: 'requests' as const, id: ask.id }),
  run: async (db, _user, { ask }: { ask: ShopAskRef }): Promise<CommandResult<null>> => {
    const { error } = await db.rpc('drop_service_ask', { ask: ask.id, seen_version: ask.version });
    return error ? fromError(error) : ok(null);
  },
});

export const SERVICE_ASK_COMMANDS = [askForService, answerServiceAsk, dropServiceAsk] as const;
