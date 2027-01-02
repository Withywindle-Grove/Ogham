// A thing asked for at a shop of a town, offered, ordered and bought (#2261; docs/specs/town.md, TWN8; L6 to L8; twn-60,
// twn-61; the migration …_town_2261_orders.sql). Data and logic only: the pop-ups come in a thread of their own.
//   * A player asks for a row of a shop that is out of stock, or that has no price. The GM answers with a price for all of it
//     and the days it takes (0: ready now), or that it is not available, and can answer again until the player has.
//   * Or they ask in their own words (#2262, …_town_2262_made.sql). The GM then answers with a thing that they make, in the
//     Pack tab's own form (makeItem.ts), and its price. Its player reads it as their pack would have it: by its look, when it
//     starts unidentified, and never with what is kept for the GM.
//   * The player leaves the offer, or orders it. An order takes no coin, and its days count from then. It waits until it is
//     collected, and can be cancelled until it is paid.
//   * An offer that is ready now, or an order from its day on, is bought at the agreed price: a purchase as any other
//     (`shop.buy`, AskPurchase in townShopBuy.ts), which closes the ask in the same step. Its Undo opens the ask again.
//   * All of it is the character's own: another player reads nothing of it, and no change tells them that there is one.
import { defineCommand, fromError, isGm, isMember, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { Json } from '../../core/database.types.ts';
import type { LogEvent, LogNames, LogSentence } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import type { ItemCopy } from '../inventory/inventory.ts';
import { inBrackets, isRecord, sentIn, type Buyer } from './townShopBuy.ts';
import { isShopAsk, SHOP_ASK_WORDS } from './townRequestKinds.ts';
import { undone } from './townInn.ts';
import type { Coins } from './townShops.ts';

export type ShopAskState = 'waiting' | 'offer' | 'notAvailable' | 'order';

/** A made thing before it is in the pack: what its line there will say. */
export interface OfferedThing extends ItemCopy {
  details: Record<string, unknown>;
  /** False: `name` and `details` are its look alone. */
  identified: boolean;
  noticed: string;
  /** Its modifiers, as the conditions of a line. */
  conditions: Record<string, unknown>[];
}

/** What a player and the GM both read of an ask that is open. */
interface AskBase {
  id: string;
  /** What a step on it must name, so that nobody orders or leaves an offer that they did not read. */
  version: number;
  actorId: string;
  /** Null: not in one, or (for a player) in one that is closed to players since. */
  make: { id: string; name: string } | null;
  /** What players call the thing; '' while an ask in words has no offer. */
  name: string;
  /** What the player wrote; null: they asked for a thing of the shop. */
  words: string | null;
  /** What the GM made for an ask in words, as its player may read it. */
  thing: OfferedThing | null;
  count: number;
  state: ShopAskState;
  /** For all of it. Null until there is an offer. */
  price: Coins | null;
  /** The days of the offer; 0: ready now. */
  days: number | null;
  /** In the clock's seconds: when an order is ready, or when an offer would be, if it is ordered now. */
  readyAt: number | null;
  ready: boolean;
}
/** The row of the town's names that is the shop, and the row in the shop (OpenShopTrade.id, OpenShopRow.ref). */
export interface AskedAt {
  key: string;
  shop: string;
  trade: string;
  ref: string;
}
export interface ShopAsk extends AskBase {
  /** Null: the shop is closed to players since. What was agreed stands, and is bought from any place in the town. */
  at: AskedAt | null;
  /** The character stands where they can buy it. */
  here: boolean;
}
export interface GmShopAsk extends AskBase {
  at: AskedAt;
  townId: string;
  /** The item by its bare id, or the row of the one that the GM wrote. */
  itemId: string;
  /** What the thing is, when players know it by its face alone; else null. */
  trueName: string | null;
  /** The pack's words on the trade's special work. */
  specialWork: string;
  /** What all of it costs at the shop now, before an answer; null: the shop has no price for it. */
  usualPrice: Coins | null;
  /** The thing as the GM made it, for the form; null: nothing was made. */
  made: ItemCopy | null;
}

type Sent = Record<string, unknown>;
const records = (value: unknown): Sent[] => (Array.isArray(value) ? value.filter(isRecord) : []);
const text = (value: unknown): string => (typeof value === 'string' ? value : '');
const numberOrNull = (value: unknown): number | null => (typeof value === 'number' ? value : null);
const coins = (value: unknown): Coins | null => (isRecord(value) ? (value as Coins) : null);
const STATES: readonly unknown[] = ['offer', 'notAvailable', 'order'];

const readCopy = (sent: Sent, figures: { weight: unknown; details: unknown }): ItemCopy & { details: Record<string, unknown> } => ({
  libraryEntryId: null, name: text(sent.name), category: text(sent.category), weightCoin: numberOrNull(figures.weight), slots: numberOrNull(sent.slots), stack: numberOrNull(sent.stack) ?? 1, details: isRecord(figures.details) ? figures.details : {},
});
const readThing = (sent: unknown): OfferedThing | null =>
  isRecord(sent) ? { ...readCopy(sent, { weight: sent.weight_coin, details: sent.item_data }), identified: sent.identified !== false, noticed: text(sent.noticed), conditions: records(sent.conditions) } : null;
const readBase = (row: Sent): AskBase => ({
  id: text(row.id), version: Number(row.version), actorId: text(row.actor_id), make: isRecord(row.make) ? { id: text(row.make.id), name: text(row.make.name) } : null, name: text(row.name), words: typeof row.words === 'string' ? row.words : null, thing: readThing(row.thing), count: Number(row.count),
  state: STATES.includes(row.state) ? (row.state as ShopAskState) : 'waiting', price: coins(row.price), days: numberOrNull(row.days), readyAt: numberOrNull(row.ready_at), ready: row.ready === true,
});
const readAt = (row: Sent): AskedAt => ({ key: text(row.key), shop: text(row.shop), trade: text(row.trade), ref: text(row.ref) });

/** The asks as private.shop_asks_read sends them, in the Scene's town (beside the asks to sell and for a service, which townSell.ts and townServiceAsks.ts read) and with a shop. Pure. */
export const readShopAsks = (sent: unknown): ShopAsk[] => records(sent).filter((row) => row.sale !== true && row.service !== true).map((row) => ({ ...readBase(row), at: typeof row.key === 'string' ? readAt(row) : null, here: row.here === true }));
/** The asks as public.shop_asks_for_gm sends them. Pure. */
export const readGmShopAsks = (sent: unknown): GmShopAsk[] =>
  records(sent).map((row) => ({ ...readBase(row), at: readAt(row), townId: text(row.town_id), itemId: text(row.item), trueName: typeof row.true_name === 'string' ? row.true_name : null, specialWork: text(row.special_work), usualPrice: coins(row.usual), made: isRecord(row.made) ? readCopy(row.made, { weight: row.made.weightCoin, details: row.made.details }) : null }));

/** Every open ask, offer and order, in every town, for the GM. Null for anyone else, or when it couldn't be read. */
export async function loadGmShopAsks(db: Db, campaignId: string): Promise<GmShopAsk[] | null> {
  const { data, error } = await db.rpc('shop_asks_for_gm', { campaign: campaignId });
  return error || data === null ? null : readGmShopAsks(data);
}

/** An ask as the GM's Scene has it among its requests: enough for a notice. */
export interface ShopAskNotice {
  id: string;
  actorId: string;
  /** '' for an ask in words. */
  name: string;
  /** What the player wrote; null: they asked for a thing of the shop. */
  words: string | null;
  count: number;
  shop: string;
  make: string;
}
/** The asks that wait for the GM, the first asked first, out of the requests of a Scene as sent. Pure. */
export const waitingShopAsks = (requests: readonly Sent[]): ShopAskNotice[] =>
  requests
    .filter((r) => isShopAsk(r.kind) && r.status === 'waiting')
    .map(({ id, actor_id, prompt, kind, text: written }) => {
      const said = isRecord(prompt) ? prompt : {};
      return { id: text(id), actorId: text(actor_id), name: text(said.name), words: kind === SHOP_ASK_WORDS ? text(written) : null, count: Number(said.count), shop: text(said.shop), make: text(said.make) };
    })
    .reverse();

const own = (user: CurrentUser, { campaignId, ownerUserId }: { campaignId: string; ownerUserId: string | null }) => isGm(user, campaignId) || (isMember(user, campaignId) && ownerUserId === user.id);

/** What the database wrote of the ask on its lines. `nameless`: what stands for a thing with no name. */
export const askedIn = (events: readonly LogEvent[], nameless = 'an item'): { who: unknown; name: string; count: number; sum: Coins | null; days: number; step: string } => {
  for (const { reason } of events) {
    const said = sentIn(reason).asked;
    if (isRecord(said)) return { who: said.who, name: text(said.name) || nameless, count: Number(said.count), sum: coins(said.sum), days: Number(said.days), step: text(said.step) };
  }
  return { who: undefined, name: nameless, count: 1, sum: null, days: 0, step: '' };
};
const whose = (names: LogNames, named: Parameters<LogSentence>[1]['named'], who: unknown) => named(names.characters, who, 'a character');
const readyIn = (days: number) => (days === 0 ? 'ready now' : `ready in ${days} ${days === 1 ? 'day' : 'days'}`);

/** A row of a shop that a player asks for, as they read it. */
export interface ShopAsking {
  buyer: Buyer;
  key: string;
  trade: string;
  make: string;
  ref: string;
  /** 1 to 99. */
  count: number;
}
/** What a player asks a shop for in their own words, 1 to `ASK_WORDS_MAX` characters. */
export interface ShopAskingInWords {
  buyer: Buyer;
  key: string;
  words: string;
}
export const ASK_WORDS_MAX = 500;
export const askInShop = defineCommand({
  name: 'shop.ask',
  // "You asked a shop for Gutting knife ×2 for Wren." In words: "You asked a shop for an item for Wren."
  describe: ({ events }, { by, names, named, counted }) => {
    const { who, name, count } = askedIn(events);
    return by(`asked a shop for ${counted(name, count)} for ${whose(names, named, who)}`);
  },
  describeUndo: undone('shop.ask', 'undid asking a shop for an item'),
  undo: ['making'],
  log: 'simple',
  target: ({ buyer }: ShopAsking | ShopAskingInWords) => buyer,
  allowed: (user: CurrentUser, buyer: Buyer) => isMember(user, buyer.campaignId) && buyer.ownerUserId === user.id,
  wrote: (_input, id: string) => ({ table: 'requests' as const, id }),
  run: async (db, _user, asked): Promise<CommandResult<string>> => {
    const at = { campaign: asked.buyer.campaignId, actor: asked.buyer.id, entry_key: asked.key };
    const { data, error } =
      'words' in asked ? await db.rpc('ask_town_shop_in_words', { ...at, words: asked.words }) : await db.rpc('ask_in_town_shop', { ...at, trade: asked.trade, make: asked.make, ref: asked.ref, how_many: asked.count });
    return error ? fromError(error) : ok(data);
  },
});

/** An ask that is open: its campaign, its character's player, and the version that was read. */
export interface ShopAskRef {
  id: string;
  campaignId: string;
  ownerUserId: string | null;
  version: number;
}
const target = ({ ask }: { ask: ShopAskRef }) => ask;
const wrote = ({ ask }: { ask: ShopAskRef }) => ({ table: 'requests' as const, id: ask.id });

/** The GM's answer: a price for all of it and its days, or null for Not available. `made`: the thing, for an ask in words alone, as the Pack tab's form gives it (makeItem.ts, `checkMake`). */
export type ShopAnswer = { price: Coins; days: number; made?: ItemCopy } | null;
export const answerShopAsk = defineCommand({
  name: 'shop.answer',
  // "You offered Gutting knife ×2 to Wren, ready in 3 days (9 heron)."
  describe: ({ events }, { by, names, named, counted }) => {
    const { who, name, count, sum, days } = askedIn(events);
    const asker = whose(names, named, who);
    return by(sum ? `offered ${counted(name, count)} to ${asker}, ${readyIn(days)}${inBrackets(sum, names)}` : `told ${asker} that ${counted(name, count)} is not available`);
  },
  describeUndo: undone('shop.answer', 'undid an answer from a shop'),
  undo: [],
  log: 'simple',
  target: ({ ask }: { ask: ShopAskRef; answer: ShopAnswer }) => ask,
  allowed: (user: CurrentUser, ask: ShopAskRef) => isGm(user, ask.campaignId),
  wrote: ({ ask }: { ask: ShopAskRef; answer: ShopAnswer }) => wrote({ ask }),
  run: async (db, _user, { ask, answer }: { ask: ShopAskRef; answer: ShopAnswer }): Promise<CommandResult<null>> => {
    const made = answer?.made && { name: answer.made.name, category: answer.made.category, weightCoin: answer.made.weightCoin, slots: answer.made.slots, stack: answer.made.stack, details: answer.made.details ?? {} };
    const { error } = await db.rpc('answer_shop_ask', { ask: ask.id, price: answer ? answer.price : null, days: answer ? answer.days : 0, seen_version: ask.version, ...(made ? { made: made as unknown as Json } : {}) });
    return error ? fromError(error) : ok(null);
  },
});

/** Orders what was offered. It takes no coin. */
export const orderShopAsk = defineCommand({
  name: 'shop.order',
  // "You ordered Gutting knife ×2 for Wren, ready in 3 days (9 heron)."
  describe: ({ events }, { by, names, named, counted }) => {
    const { who, name, count, sum, days } = askedIn(events);
    return by(`ordered ${counted(name, count)} for ${whose(names, named, who)}, ${readyIn(days)}${inBrackets(sum ?? {}, names)}`);
  },
  describeUndo: undone('shop.order', 'undid an order at a shop'),
  undo: [],
  log: 'simple',
  target,
  allowed: own,
  wrote,
  run: async (db, _user, { ask }: { ask: ShopAskRef }): Promise<CommandResult<null>> => {
    const { error } = await db.rpc('order_shop_ask', { ask: ask.id, seen_version: ask.version });
    return error ? fromError(error) : ok(null);
  },
});

const DROPPED: Record<string, string> = { takeBack: 'took back the ask', cancel: 'cancelled the order' };
/** Lets go what was read: takes back an ask that waits, leaves an offer or Not available, or cancels an order. */
export const dropShopAsk = defineCommand({
  name: 'shop.drop',
  // "You cancelled the order for Gutting knife ×2 for Wren."
  describe: ({ events }, { by, names, named, counted }) => {
    const { who, name, count, step } = askedIn(events);
    return by(`${DROPPED[step] ?? "left a shop's answer"} for ${counted(name, count)} for ${whose(names, named, who)}`);
  },
  describeUndo: undone('shop.drop', 'undid letting go of an ask at a shop'),
  undo: [],
  log: 'simple',
  target,
  allowed: own,
  wrote,
  run: async (db, _user, { ask }: { ask: ShopAskRef }): Promise<CommandResult<null>> => {
    const { error } = await db.rpc('drop_shop_ask', { ask: ask.id, seen_version: ask.version });
    return error ? fromError(error) : ok(null);
  },
});

export const SHOP_ASK_COMMANDS = [askInShop, answerShopAsk, orderShopAsk, dropShopAsk] as const;
