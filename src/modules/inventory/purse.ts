// Purses, the first cut (December step 6, piece b; docs/plans/dec-6-purse.md; ruling pk-6). Each character (and
// hireling) has a purse, and the Party stash holds coin too: whole numbers by coin, keyed by the setting's coins (the
// rules set's `currency[].key`, docs/07). Devices never write the purses table: these five commands call the
// database's functions (supabase/migrations/…_dec_6b_purse_commands.sql), which check who is asking, keep every
// purse at zero or more, and log each change (Undo puts it back while nothing has changed since).
//   purse.add     the GM gives coin to a character's purse or the stash; a player adds coin to their own approved
//                 character's while it lives (PLT10, #1825), and the GM gets a note (addedNotes.ts)
//   purse.remove  the GM takes coin from either, out of play
//   purse.spend   a player spends from their own character's purse (it leaves play; a few words on what for)
//   purse.give    a player gives from their own character's purse to another character or to the stash; the GM from
//                 any character's purse the GM may change (#1871)
//   purse.take    a player takes from the stash into their own character's; the GM from any purse into any character's
// The coin line and its sheets are piece (c): src/app/PurseSheet.tsx, on the Pack tab (K9, K10).
import { defineCommand, failed, fromError, isGm, isMember, ok, type ChangeTarget, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { Json } from '../../core/database.types.ts';
import { addCoinSentence, giveCoinSentence, removeCoinSentence, spendSentence, takeCoinSentence } from './purseLog.ts';
import type { Db } from '../../core/supabase.ts';
import { amountText, amountWords, type Denomination } from './coinWords.ts';
import type { CarrierRef } from './inventory.ts';

/**
 * An amount of one coin in the setting's words for the log's lines ("40 herons", the coin-words helpers); a coin the
 * setting doesn't list, by its key ("40 zz").
 */
export function coinAmountIn(denominations: readonly Denomination[]): (key: string, n: number) => string {
  return (key, n) => {
    const coin = denominations.find((d) => d.key === key);
    return (coin && amountWords(coin, n)) ?? `${amountText(n)} ${key}`;
  };
}

/** An amount of coin: a coin's key (the setting's `currency[].key`) to a whole number. */
export type Coins = Readonly<Record<string, number>>;

/**
 * A purse's owner as the permission rules see it: a character (or hireling) or the Party stash. An archived
 * character's purse follows its pack: only the GM changes it (the lead, 2026-11-13).
 */
export type PurseRef = Pick<CarrierRef, 'campaignId' | 'actorId' | 'locationId' | 'ownerUserId' | 'archived'> & {
  /** The character's approval ("draft", "pending", "approved", "rejected"); left out, approved (and for the stash). */
  approval?: string;
  /** The character's kind, where it matters: a player adds coin to their character's purse, not a hireling's. Left out, a character. */
  kind?: string;
};

/** As the database has it: coin goes only to an approved character (or the stash). */
const approvedOrStash = (purse: PurseRef) => purse.locationId !== null || (purse.approval ?? 'approved') === 'approved';
/** As the database has it: nobody, the GM included, touches another person's draft. */
const othersDraft = (user: CurrentUser, purse: PurseRef) => purse.approval === 'draft' && purse.ownerUserId !== user.id;

/** The setting's name for each coin, by key ("heron" → "herons"), for a refusal's words; a coin not named shows its key. */
export type CoinNames = Readonly<Record<string, string>>;

/** Those names from the setting's coins: each one's name for more than one, else its label. */
export const coinNamesOf = (coins: readonly Denomination[]): CoinNames => Object.fromEntries(coins.map((coin) => [coin.key, coin.pluralName ?? coin.label]));

/** The database's code for "that purse doesn't have that much" (supabase/migrations/…_dec_6b_purse_commands.sql). */
export const SHORT_CODE = 'GR422';
/** The database's code for "a purse can't hold more than 999,999,999 of a coin". */
export const TOO_MUCH_CODE = 'GR423';

/** Is this an amount the database takes: one coin or more, each a whole number from 1 up? */
export function isAmount(coins: Coins): boolean {
  const entries = Object.entries(coins);
  return entries.length > 0 && entries.every(([key, n]) => key.trim() === key && key.length > 0 && Number.isInteger(n) && n >= 1 && n <= 999_999_999);
}

/** The approved refusal (plan, Words): "<Name> has 1,210 herons." (the stash: "The stash has 0 herons."). */
export function shortWords(name: string, has: number, coin: string, names?: CoinNames): string {
  return `${name} has ${amountText(has)} ${names?.[coin] ?? coin}.`;
}

/** The lead's words (2026-11-13) for the cap: "<Name> can't hold more than 999,999,999 herons." */
export function tooMuchWords(name: string, coin: string, names?: CoinNames): string {
  return `${name} can't hold more than 999,999,999 ${names?.[coin] ?? coin}.`;
}

/**
 * What a purse holds now, read back from the "short" refusal's words for that purse ("Wren has 8 herons." → "8
 * herons"), or null for any other words: a spend shown at once says it in its refusal (perf P7b, ⚑ 1: the value now).
 */
export function heldNow(message: string, name: string): string | null {
  const head = `${name} has `;
  return message.startsWith(head) && message.endsWith('.') && /^\d/.test(message.slice(head.length)) ? message.slice(head.length, -1) : null;
}

/** A database refusal as a result: "short" and "too much" in the approved words (the setting's coin name), the rest as usual. */
export function purseResult(error: { code?: string; message: string; details?: string | null } | null, names?: CoinNames): CommandResult<null> {
  if (!error) return ok(null);
  if (error.code === SHORT_CODE || error.code === TOO_MUCH_CODE) {
    try {
      const detail = JSON.parse(error.details ?? '') as { name?: unknown; coin?: unknown; has?: unknown };
      if (typeof detail.name === 'string' && typeof detail.coin === 'string') {
        if (error.code === TOO_MUCH_CODE) return failed(tooMuchWords(detail.name, detail.coin, names));
        if (typeof detail.has === 'number') return failed(shortWords(detail.name, detail.has, detail.coin, names));
      }
    } catch {
      // The database's own words, below.
    }
    return failed(error.message);
  }
  return fromError(error);
}

/**
 * A character's purse as the read rule lets this person read it (piece a): its coins, or null when nothing came back
 * (no row yet, or not theirs to read: the database sends nothing of another living character's purse). The Pack asks
 * only for its own player's character (piece c, K9); the rule is the guard either way.
 */
export async function loadPurse(db: Db, campaignId: string, actorId: string): Promise<Coins | null> {
  const purse = await readPurse(db, campaignId, actorId);
  return purse === 'error' ? null : purse;
}

/** As `loadPurse`, for a reader that must tell a purse that couldn't be read ('error') from none (the printed sheet). */
export async function readPurse(db: Db, campaignId: string, actorId: string): Promise<Coins | null | 'error'> {
  const found = await db.from('purses').select('coins').eq('campaign_id', campaignId).eq('actor_id', actorId).maybeSingle();
  return found.error ? 'error' : wholeCoins(found);
}

/** Every character's coin the reader may see (actor id → coins; the read rule sends no other); null when it couldn't be read. */
export async function loadPurses(db: Db, campaignId: string): Promise<Map<string, Coins> | null> {
  const { data, error } = await db.from('purses').select('actor_id, coins').eq('campaign_id', campaignId);
  if (error || !data) return null;
  return new Map(data.flatMap((p) => (p.actor_id === null ? [] : [[p.actor_id, coinsOf(p.coins)] as const])));
}

/** The Party stash's coin (K13, pu-3): every member may read it (the read rule); null when nothing came back. */
export async function loadStashCoin(db: Db, campaignId: string, locationId: string): Promise<Coins | null> {
  return wholeCoins(await db.from('purses').select('coins').eq('campaign_id', campaignId).eq('location_id', locationId).maybeSingle());
}

/**
 * A carrier's purse row (#711): what a coin toast's Undo is on, so Undo on one purse leaves another's change of the same
 * kind. Null when there is no row, or it couldn't be read.
 */
export async function purseRowOf(db: Db, campaignId: string, carrier: { actorId: string | null; locationId: string | null }): Promise<{ table: 'purses'; id: string } | null> {
  const query = db.from('purses').select('id').eq('campaign_id', campaignId);
  const { data, error } = await (carrier.actorId ? query.eq('actor_id', carrier.actorId) : query.eq('location_id', carrier.locationId ?? '')).maybeSingle();
  return !error && data ? { table: 'purses', id: data.id } : null;
}

/**
 * A coin change done, with the purse it answers for its Undo (FX3-15, #941): the purse functions return nothing, so the
 * row of the purse the person acted on is read after (a purse is made with its owner and never changes id). Null when it
 * can't be read; refused, the refusal's words as before.
 */
async function coinChanged(
  db: Db,
  error: Parameters<typeof purseResult>[0],
  names: CoinNames | undefined,
  campaignId: string,
  on: { actorId: string | null; locationId: string | null },
): Promise<CommandResult<string | null>> {
  const done = purseResult(error, names);
  if (!done.ok) return done;
  return ok((await purseRowOf(db, campaignId, on))?.id ?? null);
}

/** The purse row a coin change answers, from the id it read. */
const onPurse = <Input>(_input: Input, id: string | null): ChangeTarget | null => (id === null ? null : { table: 'purses', id });

/** A purse row's coins as whole numbers of 1 or more (anything else left out); null for no row or an error. */
function wholeCoins({ data, error }: { data: { coins: Json } | null; error: unknown }): Coins | null {
  if (error || !data) return null;
  return coinsOf(data.coins);
}

/** A purse's stored coins as whole numbers of 1 or more, anything else left out (the campaign store's purses too, perf P5). Pure. */
export function coinsOf(coins: unknown): Coins {
  if (typeof coins !== 'object' || coins === null || Array.isArray(coins)) return {};
  const whole: Record<string, number> = {};
  for (const [key, n] of Object.entries(coins)) if (typeof n === 'number' && Number.isInteger(n) && n > 0) whole[key] = n;
  return whole;
}

/** The lead's words (2026-11-13) for an amount that isn't whole numbers of 1 or more. */
export const AMOUNT = 'Say how many: a whole number, 1 or more.';

/** Does this person play this character (a hireling's employer plays it), approved and still in play (not archived)? */
const owns = (user: CurrentUser, purse: PurseRef) =>
  purse.actorId !== null && isMember(user, purse.campaignId) && purse.ownerUserId === user.id && !purse.archived && (purse.approval ?? 'approved') === 'approved';

export const addCoin = defineCommand({
  name: 'purse.add',
  describe: addCoinSentence,
  target: (input: { to: PurseRef; coins: Coins; names?: CoinNames }) => input.to,
  allowed: (user, to) => (isGm(user, to.campaignId) ? !othersDraft(user, to) : owns(user, to) && (to.kind ?? 'pc') === 'pc'),
  wrote: onPurse,
  run: async (db, _user, input): Promise<CommandResult<string | null>> => {
    if (!isAmount(input.coins)) return failed(AMOUNT);
    const { error } = await db.rpc('purse_add', {
      campaign: input.to.campaignId,
      actor: input.to.actorId as string,
      location: input.to.locationId as string,
      coins: input.coins as Json,
    });
    return coinChanged(db, error, input.names, input.to.campaignId, input.to);
  },
});

export const removeCoin = defineCommand({
  name: 'purse.remove',
  describe: removeCoinSentence,
  target: (input: { from: PurseRef; coins: Coins; names?: CoinNames }) => input.from,
  allowed: (user, from) => isGm(user, from.campaignId) && !othersDraft(user, from),
  wrote: onPurse,
  run: async (db, _user, input): Promise<CommandResult<string | null>> => {
    if (!isAmount(input.coins)) return failed(AMOUNT);
    const { error } = await db.rpc('purse_remove', {
      campaign: input.from.campaignId,
      actor: input.from.actorId as string,
      location: input.from.locationId as string,
      coins: input.coins as Json,
    });
    return coinChanged(db, error, input.names, input.from.campaignId, input.from);
  },
});

/** A spend shown at once (perf P7a): the character whose purse it comes out of, and the coin. */
export interface SpendChange {
  actorId: string;
  coins: Coins;
}

/** The key a character's coin is known by while a tap on it waits or goes back (perf P7a). */
export const coinKey = (actorId: string): string => `coin:${actorId}`;

/** Whose coin: a character's purse (by its actor) or a stash's (by its place). */
export type CoinHolder = Pick<PurseRef, 'actorId' | 'locationId'>;

/** A purse's coin key (DC7, #892): a character's by its actor, a stash's by its place (`coin:<id>` either way). */
export const purseKey = (holder: CoinHolder): string => coinKey((holder.actorId ?? holder.locationId)!);

/** Coin moved from one purse to another, shown at once (DC7, #892): a give or a take. */
export interface CoinMoveChange {
  from: CoinHolder;
  to: CoinHolder;
  coins: Coins;
}

/** A give's or a take's change, or null when its amount isn't one the database takes (nothing to show). */
function coinMove(kind: string, from: CoinHolder, to: CoinHolder, campaignId: string, coins: Coins) {
  if (!isAmount(coins) || (from.actorId ?? from.locationId) === null || (to.actorId ?? to.locationId) === null) return null;
  const payload: CoinMoveChange = { from: { actorId: from.actorId, locationId: from.locationId }, to: { actorId: to.actorId, locationId: to.locationId }, coins };
  return { campaignId, kind, values: [purseKey(from), purseKey(to)], payload };
}

export const spendCoin = defineCommand({
  name: 'purse.spend',
  describe: spendSentence,
  target: (input: { from: PurseRef; coins: Coins; whatFor?: string; names?: CoinNames }) => input.from,
  allowed: owns,
  wrote: onPurse,
  // Shown at once (perf P7a): the coin out of the character's purse.
  change: (input) => {
    const { actorId, campaignId } = input.from;
    if (actorId === null || !isAmount(input.coins)) return null;
    const payload: SpendChange = { actorId, coins: input.coins };
    return { campaignId, kind: 'purse.spend', values: [coinKey(actorId)], payload };
  },
  run: async (db, _user, input): Promise<CommandResult<string | null>> => {
    if (!isAmount(input.coins)) return failed(AMOUNT);
    const whatFor = input.whatFor?.trim().slice(0, 500) ?? '';
    const { error } = await db.rpc('purse_spend', {
      campaign: input.from.campaignId,
      actor: input.from.actorId as string,
      coins: input.coins as Json,
      ...(whatFor ? { what_for: whatFor } : {}),
    });
    return coinChanged(db, error, input.names, input.from.campaignId, input.from);
  },
});

export const giveCoin = defineCommand({
  name: 'purse.give',
  describe: giveCoinSentence,
  target: (input: { from: PurseRef; to: PurseRef; coins: Coins; names?: CoinNames }) => ({ campaignId: input.from.campaignId, from: input.from, to: input.to }),
  allowed: (user, t) =>
    (owns(user, t.from) || (t.from.actorId !== null && isGm(user, t.from.campaignId) && !othersDraft(user, t.from))) &&
    t.to.campaignId === t.from.campaignId &&
    approvedOrStash(t.to) &&
    (t.to.locationId !== null || (t.to.actorId !== null && t.to.actorId !== t.from.actorId && (!t.to.archived || isGm(user, t.to.campaignId)))),
  // Shown at once (DC7, #892): the coin out of the giver's purse and into the other purse or the stash.
  change: (input) => coinMove('purse.give', input.from, input.to, input.from.campaignId, input.coins),
  // The giver's purse (both hold an event of the one change).
  wrote: onPurse,
  run: async (db, _user, input): Promise<CommandResult<string | null>> => {
    if (!isAmount(input.coins)) return failed(AMOUNT);
    const { error } = await db.rpc('purse_give', {
      campaign: input.from.campaignId,
      from_actor: input.from.actorId as string,
      to_actor: input.to.actorId as string,
      to_location: input.to.locationId as string,
      coins: input.coins as Json,
    });
    return coinChanged(db, error, input.names, input.from.campaignId, input.from);
  },
});

export const takeCoin = defineCommand({
  name: 'purse.take',
  describe: takeCoinSentence,
  target: (input: { from: PurseRef; to: PurseRef; coins: Coins; names?: CoinNames }) => ({ campaignId: input.to.campaignId, from: input.from, to: input.to }),
  allowed: (user, t) =>
    t.from.campaignId === t.to.campaignId &&
    t.to.actorId !== null &&
    t.from.actorId !== t.to.actorId &&
    approvedOrStash(t.to) &&
    ((isGm(user, t.to.campaignId) && !othersDraft(user, t.from)) || (owns(user, t.to) && t.from.locationId !== null)),
  // Shown at once (DC7, #892): the coin out of the stash (or, for the GM, a character's purse) and into the taker's.
  change: (input) => coinMove('purse.take', input.from, input.to, input.to.campaignId, input.coins),
  // The taker's purse, which the taker can always read (both hold an event of the one change).
  wrote: onPurse,
  run: async (db, _user, input): Promise<CommandResult<string | null>> => {
    if (!isAmount(input.coins)) return failed(AMOUNT);
    const { error } = await db.rpc('purse_take', {
      campaign: input.to.campaignId,
      from_actor: input.from.actorId as string,
      from_location: input.from.locationId as string,
      to_actor: input.to.actorId as string,
      coins: input.coins as Json,
    });
    return coinChanged(db, error, input.names, input.to.campaignId, input.to);
  },
});
