// Treasure here (srp-8; docs/specs/scene-build.md, SB9; #1672): every item and coin at a place as one list of stacks,
// with what is left of each. A stack is what a give takes from: a thing's row, or one coin of a coin row. What is left is
// counted, never stored (`goneUnits`, `leftOf`). Pure: no database, no screen, the GM's alone.
import { priceWords, type Denomination } from '../inventory/coinWords.ts';
import type { LogEvent } from '../../core/events.ts';
import { liveSends, rowKey } from './findSend.ts';
import { leftOf, unitKey, type GoneUnits, type RowUnits, type Take } from './hoardUnits.ts';
import { leftWorth, pickedWorth, shareOf, thingPieces, thingWorth, type CoinRow, type HoardRow, type ThingRow } from './hoard.ts';

interface StackBase {
  id: string;
  /** How many are still at the place. */
  left: number;
}
export interface ThingStack extends StackBase {
  kind: 'thing';
  row: ThingRow;
  units: RowUnits;
}
export interface CoinStack extends StackBase {
  kind: 'coin';
  row: CoinRow;
  units: RowUnits;
  /** The coin's words for a count ("34 herons"). */
  wordsOf: (n: number) => string;
}
/** Coin the setting has no word for: it stays on the list, in the book's words, and can't be given. */
export interface UnknownCoinStack extends StackBase {
  kind: 'unknownCoin';
  row: CoinRow;
}
export type TreasureStack = ThingStack | CoinStack | UnknownCoinStack;
export type GivableStack = ThingStack | CoinStack;

const NOTHING_GONE: GoneUnits = { units: new Map(), whole: new Set() };

/**
 * The stacks of these rows, in the pack's order, each with what is left; one with none left is not here. `keyOf` is a
 * row's key in the log: a hoard's own (`rowKey`) unless said (an encounter's treasure, #1679).
 */
export function stacksLeft(rows: readonly HoardRow[], gone: GoneUnits, coins: readonly Denomination[], keyOf: (row: HoardRow) => string = rowKey): TreasureStack[] {
  const left = leftOf(gone);
  return rows.flatMap((row): TreasureStack[] => {
    const key = keyOf(row);
    if (row.kind === 'thing') {
      const of = thingPieces(row);
      const units = { key, qty: of, of };
      return left(units) > 0 ? [{ kind: 'thing', id: key, row, units, left: left(units) }] : [];
    }
    const known = row.amounts.filter((a) => a.amount > 0);
    if (known.length === 0) return row.notCoins.length > 0 && !gone.whole.has(key) ? [{ kind: 'unknownCoin', id: key, row, left: 1 }] : [];
    return known.flatMap((a): TreasureStack[] => {
      const units = { key, coin: a.key, qty: a.amount, of: a.amount };
      return left(units) > 0 ? [{ kind: 'coin', id: unitKey(units), row, units, left: left(units), wordsOf: (n) => priceWords(coins, { [a.key]: n }) }] : [];
    });
  });
}

export const canGive = (stack: TreasureStack): stack is GivableStack => stack.kind !== 'unknownCoin';

/** Takes `qty` of this one stack and nothing of any other: a coin row's other coins stay. */
export const takeOf = (stack: GivableStack, qty: number): Take => (units) => (unitKey(units) === unitKey(stack.units) ? qty : 0);

const lowerFirst = (text: string): string => (text ? text[0]!.toLowerCase() + text.slice(1) : text);
/** A thing's own words inside a sentence: "A rag doll." reads "a rag doll". */
export const inSentence = (text: string): string => lowerFirst(text.replace(/\.$/, ''));

/**
 * Some of a stack in words, as the find toasts say it: "silver ring", "5 storm flasks", "34 herons". A bundle counts its
 * single pieces (KG-6), which the book's words don't name: "torches (6) ×7", and all of it by the pack's own count.
 */
export function stackWords(stack: TreasureStack, n: number = stack.left): string {
  if (stack.kind === 'unknownCoin') return stack.row.text;
  if (stack.kind === 'coin') return stack.wordsOf(n);
  const { row, units } = stack;
  const text = inSentence(row.text);
  if (row.pieces !== undefined && n !== units.of) return `${text} ×${n}`;
  const count = row.pieces !== undefined ? row.qty : units.of > 1 ? n : 1;
  return count > 1 || (units.of > 1 && row.pieces === undefined) ? `${count} ${text}` : text;
}

/**
 * The Give sheet's title: "Give the silver ring", "Give 5 storm flasks", "Give a rag doll". A bundle goes by its single
 * pieces, all of it too, since the title's stepper counts them (pk-5): "Give 7 from a quiver of reed arrows".
 */
export function giveTitle(stack: GivableStack, n: number): string {
  if (stack.kind === 'thing' && stack.row.pieces !== undefined && stack.left > 1) return `Give ${n} from ${inSentence(stack.row.text)}`;
  return `Give ${theStack(stack, n)}`;
}

/** Some of a stack as a sentence takes it: "the silver ring", "5 storm flasks", "a rag doll". */
export function theStack(stack: GivableStack, n: number = stack.left): string {
  const said = stackWords(stack, n);
  return /^(\d|an? |the |some )/i.test(said) ? said : `the ${said}`;
}

/**
 * What a stack is worth, the GM's alone (pg-1), in the setting's coin words (#2360): one thing, its worth; two or more,
 * each one's and then all that is left, "50 herons each, 400 herons in all". Each is what the stack's words count
 * (`stackWords`): a bundle while it is whole, a single piece once it is broken. A lot whose price does not divide says
 * only what all of it was worth, so no wrong price is told. Null when the pack gives none.
 */
export function stackWorth(stack: TreasureStack, coins: readonly Denomination[]): string | null {
  if (stack.kind !== 'thing') return null;
  const { row, left } = stack;
  const all = thingWorth(row);
  const said = all && priceWords(coins, all);
  if (!said) return null;
  const pieces = thingPieces(row);
  const worth = leftWorth(row, left, coins);
  if (!worth) return `${pieces} of them were worth ${said}`;
  const whole = left === pieces;
  const count = whole ? row.qty : left;
  if (count === 1) return priceWords(coins, worth);
  const each = shareOf(all, whole ? row.qty : pieces, 1, coins);
  return `${each ? `${priceWords(coins, each)} each, ` : ''}${priceWords(coins, worth)} in all`;
}

/** What `n` picked of a stack are worth ("150 herons"; #2384), the GM's alone; null for coin, and where one's worth is not known. */
export function someWorth(stack: TreasureStack, n: number, coins: readonly Denomination[]): string | null {
  const worth = stack.kind === 'thing' ? pickedWorth(stack.row, n, coins) : null;
  return (worth && priceWords(coins, worth)) || null;
}

/** One live send from this place, in words: what went, to whom (null: the party stash), and its line, for Take it back. */
export interface SendHere {
  eventId: string;
  seq: number;
  to: string | null;
  /** What it carried: "12 storm flasks, 34 herons". */
  words: string;
}

/** What went of these rows from a place: its live sends, oldest first, and the rows with nothing left. */
export interface TreasureGone {
  sends: SendHere[];
  /** Each row with nothing left, by `rowKey`: who got it, each once (null: the party stash); `none` when some of it was destroyed or given outside the party, which has no taker here. */
  gone: ReadonlyMap<string, readonly (string | null)[] | 'none'>;
  /** The rows of which something went to the party, by `rowKey`, whatever is left of them. */
  toParty: ReadonlySet<string>;
}

/**
 * What a tap in the book's words can give (#2383): something now; nothing more, and some of it went to the party (`given`);
 * or nothing, and none of it did. `unread`: what went from the place is not read yet.
 */
export type Giving = 'toGive' | 'given' | 'none' | 'unread';

/** What these rows can give: `left` the place's stacks still here. Coin the setting has no word for can't be given. */
export function givingOf(rows: readonly HoardRow[], left: readonly TreasureStack[], { toParty }: Pick<TreasureGone, 'toParty'>): Giving {
  const keys = new Set(rows.map(rowKey));
  const here = left.filter((stack) => keys.has(rowKey(stack.row)));
  if (here.some(canGive)) return 'toGive';
  return here.length === 0 && [...keys].some((key) => toParty.has(key)) ? 'given' : 'none';
}

/** Reads what went of these rows, from the GM's log of sends. A row the book writes with nothing in it is never "gone". */
export function treasureGone(rows: readonly HoardRow[], gone: GoneUnits, coins: readonly Denomination[], events: readonly LogEvent[], placeId: string): TreasureGone {
  const all = new Map(stacksLeft(rows, NOTHING_GONE, coins).map((s) => [s.id, s]));
  const here = new Set(stacksLeft(rows, gone, coins).map((s) => rowKey(s.row)));
  const takers = new Map<string, Set<string | null>>();
  const sentOf = new Map<string, number>();
  const sends: SendHere[] = [];
  for (const send of liveSends(events)) {
    if (send.placeId !== placeId) continue;
    const counted = new Set(send.units.map((u) => u.key));
    // A row named without a count went whole (every send before M5).
    const whole = [...all.values()].filter((s) => send.rows.includes(rowKey(s.row)) && !counted.has(rowKey(s.row))).map((s) => ({ id: s.id, qty: s.left }));
    const went = [...send.units.map((u) => ({ id: unitKey(u), qty: u.qty })), ...whole].filter((u) => all.has(u.id));
    if (went.length === 0) continue;
    for (const { id, qty } of went) {
      const key = rowKey(all.get(id)!.row);
      takers.set(key, (takers.get(key) ?? new Set()).add(send.to));
      sentOf.set(id, (sentOf.get(id) ?? 0) + qty);
    }
    sends.push({ eventId: send.eventId, seq: send.seq, to: send.to, words: went.map(({ id, qty }) => stackWords(all.get(id)!, qty)).join(', ') });
  }
  const out = new Map<string, readonly (string | null)[] | 'none'>();
  for (const stack of all.values()) {
    const key = rowKey(stack.row);
    if (here.has(key)) continue;
    const allSent = (sentOf.get(stack.id) ?? 0) >= stack.left;
    out.set(key, allSent && out.get(key) !== 'none' ? [...takers.get(key)!] : 'none');
  }
  return { sends, gone: out, toParty: new Set(takers.keys()) };
}
