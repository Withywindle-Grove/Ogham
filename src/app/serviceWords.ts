// The words of a town's services (#2264; docs/specs/town.md, TWN9), beside those they share with a shop (shopRows.ts).
import { priceWords, type Denomination } from '../modules/inventory/coinWords.ts';
import { readTownPrice } from '../modules/library/packShops.ts';
import type { Coins } from '../modules/requests/townShops.ts';

export const SERVICE_WORDS = {
  title: 'Services',
  reading: 'Reading the services',
  none: 'No services today.',
  paid: (name: string) => `Paid for ${name}`,
  /** An ask (#2680), beside the words of a shop's (askWords.ts); `one`: a service that nobody named. */
  another: 'Ask for another service',
  one: 'a service',
  bookPrice: (price: string) => `The book’s price: ${price}`,
} as const;

/** A number never parts from its coin where the words wrap (as PriceWords). */
export const unbroken = (words: string): string => words.replace(/(\d) /g, '$1\u00a0');
/** The unit under a service's name, as M77 has it: "per item". */
export const perWords = (per: string): string => (per && !/^per\b/i.test(per) ? `per ${per}` : per);
/** A price in the setting's coins; one of no coins has no coin words, and is free. */
export const priceShown = (coins: readonly Denomination[], price: Coins): string => priceWords(coins, price) || 'Free';
/** What the book says of a price that is an Ask, its coins by the setting's names ("2 herons to 9 herons", #571); '' when it says nothing. */
export const askShown = (coins: readonly Denomination[], ask: unknown): string => {
  const said = readTownPrice(ask, coins);
  return unbroken('ask' in said ? said.ask : priceWords(coins, said.coins));
};
