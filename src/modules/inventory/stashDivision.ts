// The division of the Party stash, the pure reader (MG-6, #1036; spec docs/specs/pack-tab-make-give-reveal.md, The
// readers, "The division" and "Who shares"; pt-1, pt-46, pt-48 ⚑ 6, B4; page 85, 85-E1, approved 2026-12-10): from the
// stash's coin, who shares and each thing's person, the table's rows, the sheet's words and what `stash.divide` is sent.
// Each coin is divided by the number who share and rounded down; the rest stays in the stash; no coin is changed into
// another (pt-1). A thing with no person, or whose person no longer shares, stays in the stash (B4). The database does
// the same sums itself (public.divide_stash): these only show them. Pure.
import { isDown } from '../characters/hp.ts';
import { amountWords, type Denomination } from './coinWords.ts';
import type { Coins } from './purse.ts';
import type { DividedThing } from './stashDivide.ts';

/** One row of the coin table (pt-46): the coin, what the stash holds, each share and what is left. */
export interface CoinShare {
  key: string;
  /** The coin's name as a row heads it ("Gold"): the setting's label with its first letter raised, else its key. */
  name: string;
  inStash: number;
  each: number;
  left: number;
}

/** One of the party's characters under "Who shares". */
export interface Sharer {
  actorId: string;
  name: string;
  /** At or under the rules' Down mark: shares, and says so ("Pell, Down"; ⚑ 6, pt-48). */
  down: boolean;
}

/** Why Divide does nothing: no coin goes round and every thing stays. */
export const NOTHING_TO_DIVIDE = 'Nothing would move: there is too little coin to go round, and every thing stays in the stash.';
/** Offline, Divide waits, as Take does (`stashTake.ts`, ⚑ 7 of #66). */
export const DIVIDE_OFFLINE_WHY = 'Dividing the stash needs the party’s latest, so it waits until you’re back.';

const raised = (words: string) => words.charAt(0).toLocaleUpperCase() + words.slice(1);
const listWords = (parts: readonly string[]) => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`);

/** The table's rows: the setting's coins in its order, then any other coin by its key; a coin at none has no row. */
export function coinShares(coins: Coins, denominations: readonly Denomination[], sharers: number): CoinShare[] {
  const keys = [...denominations.map((d) => d.key), ...Object.keys(coins).filter((k) => !denominations.some((d) => d.key === k))];
  return [...new Set(keys)].flatMap((key) => {
    const inStash = coins[key] ?? 0;
    if (!Number.isInteger(inStash) || inStash <= 0) return [];
    const each = sharers > 0 ? Math.floor(inStash / sharers) : 0;
    const label = denominations.find((d) => d.key === key)?.label ?? key;
    return [{ key, name: raised(label), inStash, each, left: inStash - each * sharers }];
  });
}

/** One coin amount in the setting's words ("103 gold"), a coin it doesn't name by its key. */
function amount(denominations: readonly Denomination[], key: string, n: number): string {
  const coin = denominations.find((d) => d.key === key);
  return (coin && amountWords(coin, n)) ?? `${n.toLocaleString('en')} ${key}`;
}

/** "103 gold and 7 silver each"; null when no coin goes round. */
export function eachWords(shares: readonly CoinShare[], denominations: readonly Denomination[]): string | null {
  const parts = shares.filter((s) => s.each > 0).map((s) => amount(denominations, s.key, s.each));
  return parts.length > 0 ? `${listWords(parts)} each` : null;
}

/** "2 silver left over stays in the stash"; null when it all goes. */
export function leftWords(shares: readonly CoinShare[], denominations: readonly Denomination[]): string | null {
  const parts = shares.filter((s) => s.left > 0).map((s) => amount(denominations, s.key, s.left));
  return parts.length > 0 ? `${listWords(parts)} left over stays in the stash` : null;
}

/** What each gets on the next Pack tab's Divide (100-P20): "6 herons, 2 bits"; null when no coin goes round. */
export function eachGets(shares: readonly CoinShare[], denominations: readonly Denomination[]): string | null {
  const parts = shares.filter((s) => s.each > 0).map((s) => amount(denominations, s.key, s.each));
  return parts.length > 0 ? parts.join(', ') : null;
}

/** What stays there (100-P20): "7 herons and 4 bits stay.", "1 heron stays."; null when it all goes. */
export function whatStays(shares: readonly CoinShare[], denominations: readonly Denomination[]): string | null {
  const left = shares.filter((s) => s.left > 0);
  if (left.length === 0) return null;
  const one = left.length === 1 && left[0]!.left === 1;
  return `${listWords(left.map((s) => amount(denominations, s.key, s.left)))} ${one ? 'stays' : 'stay'}.`;
}

/** The toast (spec, Divide): "Divided: 103 gold and 7 silver each, 3 things given."; the part with nothing left out. */
export function divideToast(each: string | null, given: number): string {
  const things = given > 0 ? `${given} ${given === 1 ? 'thing' : 'things'} given` : null;
  return `Divided: ${[each, things].filter(Boolean).join(', ')}.`;
}

/**
 * What `stash.divide` is sent for the things: each thing still in the stash whose person shares, in the stash's order;
 * any other stays (B4).
 */
export function givenThings(lineIds: readonly string[], chosen: ReadonlyMap<string, string | null>, sharers: readonly string[]): DividedThing[] {
  return lineIds.flatMap((lineId) => {
    const to = chosen.get(lineId) ?? null;
    return to !== null && sharers.includes(to) ? [{ lineId, to }] : [];
  });
}

/** The party's characters as "Who shares" lists them, each marked Down by the rules' mark (`downAtOf`). */
export function sharersOf(rows: readonly { id: string; name: string; hp_current: number | null }[], downAt: number | null): Sharer[] {
  return rows.map((r) => ({ actorId: r.id, name: r.name, down: isDown(r.hp_current, downAt) }));
}
