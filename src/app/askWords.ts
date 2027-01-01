// The words of asking, ordering and selling at a town's shop (#2261 to #2263; docs/specs/town.md, TWN8; pictures M43, M45,
// M46, M49, M52, M53, M114, M138 and M140), and which of a character's asks stand at a shop. Pure.
import { readClock, type TimeUnits } from '../modules/expedition/clock.ts';
import type { ShopAsk } from '../modules/requests/townOrders.ts';
import type { SaleAsk } from '../modules/requests/townSell.ts';
import { daysWords } from './leftItemWords.ts';
import { OFFLINE_AGAIN } from './shopRows.ts';

/** A name inside a sentence: "A map copied" is written "a map copied"; any other name stays as it is. */
const within = (name: string) => name.replace(/^(?:An?|Some) /, (first) => first.toLowerCase());
const times = (name: string, count: number) => (count > 1 ? `${name} ×${count}` : name);

export const ASK_WORDS = {
  ask: 'Ask',
  another: 'Ask for another item',
  what: 'What are you looking for?',
  writeFirst: 'Write what you look for first.',
  waiting: 'Waiting for the GM',
  notAvailable: 'Not available',
  ready: 'Ready',
  payLater: 'Pay when you collect it',
  offline: OFFLINE_AGAIN,
  asked: (name: string, count = 1) => `Asked for ${name ? times(name, count) : 'an item'}`,
  ordered: (name: string) => `Ordered ${name}`,
  /** Letting go: an ask that waits, an answer, or an order. */
  dropped: (state: ShopAsk['state'] | SaleAsk['state'], name: string) => (state === 'waiting' ? 'Took back the ask' : state === 'order' ? `Cancelled the order for ${name}` : `Left ${name}`),
  canGet: (shop: string) => `${shop} can get it for you.`,
  hasNot: (shop: string) => `${shop} can’t get it.`,
  answers: (shop: string, name: string) => `${shop} answers: ${name}.`,
} as const;

export const SELL_WORDS = {
  sell: 'Sell',
  youGet: 'You get',
  reading: 'Reading what you carry',
  nothing: 'You carry nothing to sell.',
  noCoin: 'Nothing',
  tooFew: 'So few bring nothing.',
  pickMore: 'Pick more of them.',
  offline: 'You’re offline. Sell when you’re back.',
  sold: (name: string, count: number) => `Sold ${times(name, count)}`,
  asked: (name: string, count: number) => `Asked about ${times(name, count)}`,
  buys: (shop: string) => `${shop} buys it from you.`,
  buysNot: (shop: string) => `${shop} doesn’t buy it.`,
  kept: (name: string) => `Kept ${name}`,
  tookBack: 'Took back the ask',
} as const;

/** The GM's side: the notice, and the pop-up that answers. */
export const ANSWER_WORDS = {
  offline: 'You’re offline. Answer when you’re back.',
  asks: (who: string, shop: string) => `${who} asks at ${shop}.`,
  asksFor: (who: string, shop: string, name: string, count: number) => `${who} asks at ${shop} for ${times(within(name), count)}.`,
  asksInWords: (who: string, shop: string, words: string) => `${who} asks at ${shop}: ${quoted(words, 80)}`,
  sells: (who: string, shop: string) => `${who} sells at ${shop}.`,
  sellsIt: (who: string, shop: string, name: string, count: number) => `${who} sells ${times(name, count)} at ${shop}.`,
  usual: (price: string) => `The shop’s price: ${price}`,
  offered: (name: string, count: number) => `Offered ${times(name, count)}`,
  refused: (name: string) => (name ? `${name}: not available` : 'Not available'),
  numberFirst: 'Write a number first.',
  wholeNumber: (most: number) => `Write a whole number, 0 to ${most.toLocaleString('en')}.`,
} as const;

/** What someone wrote, in quotation marks; cut at a word where it is longer than `most`. */
export function quoted(words: string, most = Infinity): string {
  const line = words.replace(/\s+/g, ' ').trim();
  if (line.length <= most) return `“${line}”`;
  const cut = line.slice(0, most);
  return `“${(cut.includes(' ') ? cut.slice(0, cut.lastIndexOf(' ')) : cut).trimEnd()} …”`;
}
/** What an ask is called: the thing's name, or the player's own words while nobody named one. */
export const askName = (ask: Pick<ShopAsk, 'name' | 'words'>, most = 60): string => ask.name || quoted(ask.words ?? '', most);

/** When it is there: "Ready", "Ready day 21" for an order, "Ready in 7 days" for an offer. */
export function readyLine(ask: Pick<ShopAsk, 'state' | 'ready' | 'readyAt' | 'days'>, units: TimeUnits | null): string {
  if (ask.ready || (ask.state === 'offer' && !ask.days)) return ASK_WORDS.ready;
  if (ask.state === 'offer') return `Ready in ${daysWords(ask.days!)}`;
  return units && ask.readyAt !== null ? `Ready day ${readClock(ask.readyAt, units).day}` : 'Ordered';
}
/** The day alone, for the offer's own line: "Day 21". */
export const readyDay = (ask: Pick<ShopAsk, 'readyAt'>, units: TimeUnits | null): string => (units && ask.readyAt !== null ? `Day ${readClock(ask.readyAt, units).day}` : '');

/** Whether an ask of this character stands at the shop, or the place of services, at `key`: asked there, or at one that is closed to players since. */
export const standsAt = (ask: { actorId: string; at: { key: string } | null; here: boolean }, actorId: string, key: string): boolean => ask.actorId === actorId && (ask.at ? ask.at.key === key : ask.here);
/** What can be bought or sold now, at its agreed price. */
export const paysNow = (ask: Pick<ShopAsk, 'state' | 'ready' | 'days' | 'price'>): boolean => ask.price !== null && ((ask.state === 'offer' && !ask.days) || (ask.state === 'order' && ask.ready));
