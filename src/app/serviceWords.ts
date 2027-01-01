// The words of a town's services (#2264; docs/specs/town.md, TWN9), beside those they share with a shop (shopRows.ts).
import { priceWords, type Denomination } from '../modules/inventory/coinWords.ts';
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
