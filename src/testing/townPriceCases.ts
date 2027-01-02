// One table of cases for a price in a town's shop (#2257; docs/specs/town.md, TWN7). It is held to by the app's readers
// (src/modules/requests/townShops.test.ts: which price is an Ask), and by the database and the stand-in, which do the sum
// (src/testing/scenarios/townShops.scenario.ts). Invented coins and things only (hard rule 2).

/** The setting's coins: a crown is 10 herons, a heron is 10 bits. */
export const CURRENCY = [
  { key: 'crown', label: 'crowns', valueInBase: 100 },
  { key: 'heron', label: 'herons', valueInBase: 10 },
  { key: 'bit', label: 'bits', valueInBase: 1 },
];

export interface TownPriceCase {
  says: string;
  /** The item's own price in the pack. */
  item?: unknown;
  /** The item's kind (`category`); "gear" unless said. */
  kind?: string;
  /** The merchant's line for it, over the item's price. */
  line?: { price: unknown };
  /** The make it is sold in. */
  make?: { price?: unknown; factor?: unknown };
  /** The town's rule on prices (`settlement.prices`). */
  town?: Record<string, unknown>;
  /** The price in the shop; null: Ask. */
  price: Record<string, number> | null;
}

export const TOWN_PRICE_CASES: TownPriceCase[] = [
  // The pack's price as it is.
  { says: "the item's price, as the pack wrote it", item: { heron: 5 }, price: { heron: 5 } },
  { says: 'twelve herons stay twelve herons, not a crown and two', item: { heron: 12 }, price: { heron: 12 } },
  { says: "the merchant's own price wins over the item's", item: { heron: 5 }, line: { price: { crown: 1, bit: 2 } }, price: { crown: 1, bit: 2 } },
  { says: 'a price of 0 is a price', item: { heron: 0 }, price: { heron: 0 } },
  // Asks.
  { says: 'no price: Ask', price: null },
  { says: 'a price in words: Ask', item: 'by the job', price: null },
  { says: "the merchant's words over the item's coins: Ask", item: { heron: 5 }, line: { price: 'ask Marl' }, price: null },
  { says: 'two ends: Ask', item: { from: { heron: 2 }, to: { heron: 9 } }, price: null },
  { says: 'no coins: Ask', item: {}, price: null },
  { says: 'a coin the setting does not name: Ask', item: { shell: 3 }, price: null },
  { says: 'one such coin beside a known one: Ask', item: { heron: 3, shell: 3 }, price: null },
  { says: 'a part of a coin: Ask', item: { heron: 1.5 }, price: null },
  { says: 'less than nothing: Ask', item: { heron: -1 }, price: null },
  // Makes.
  { says: 'a make with no cost of its own: the price as it is', item: { heron: 5 }, make: {}, price: { heron: 5 } },
  { says: "a make's factor", item: { heron: 5 }, make: { factor: 150 }, price: { heron: 7, bit: 5 } },
  { says: "a make's factor on the merchant's own price", item: { heron: 5 }, line: { price: { heron: 8 } }, make: { factor: 200 }, price: { heron: 16 } },
  { says: 'a part of the least coin is a whole one: rounded up', item: { bit: 1 }, make: { factor: 125 }, price: { bit: 2 } },
  { says: 'a factor of 0: nothing to pay', item: { heron: 5 }, make: { factor: 0 }, price: { heron: 0 } },
  { says: "a make's own price wins over its factor", item: { heron: 5 }, make: { price: { crown: 1 }, factor: 500 }, price: { crown: 1 } },
  { says: "a make's own price stands where its factor is wrong", item: { heron: 5 }, make: { price: { crown: 1 }, factor: 'double' }, price: { crown: 1 } },
  { says: "a make's own price stands where the item has none", make: { price: { crown: 1 } }, price: { crown: 1 } },
  { says: "a make's price in words: Ask", item: { heron: 5 }, make: { price: 'by the job' }, price: null },
  { says: 'a wrong factor: Ask, never the plain price', item: { heron: 5 }, make: { factor: 'double' }, price: null },
  { says: 'a factor that is no whole number: Ask', item: { heron: 5 }, make: { factor: 12.5 }, price: null },
  { says: 'a factor on an Ask: Ask', item: 'by the job', make: { factor: 200 }, price: null },
  // The town's rule.
  { says: "the town's factor", item: { heron: 5 }, town: { factor: 110 }, price: { heron: 5, bit: 5 } },
  { says: "the town's factor on a price in more than one coin, written in its dearest coin and smaller ones", item: { crown: 1, bit: 5 }, town: { factor: 110 }, price: { crown: 1, heron: 1, bit: 6 } },
  { says: 'a coin that counts 0 is not the dearest one', item: { crown: 0, heron: 10 }, town: { factor: 110 }, price: { heron: 11 } },
  { says: "the town's factor for this kind wins over its general one", item: { heron: 5 }, kind: 'boats', town: { factor: 110, factors: { boats: 300 } }, price: { heron: 15 } },
  { says: "a factor for another kind changes nothing here", item: { heron: 5 }, town: { factors: { boats: 300 } }, price: { heron: 5 } },
  { says: "a kind's factor that is no whole percentage is left out: the general one", item: { heron: 5 }, kind: 'boats', town: { factor: 110, factors: { boats: 'lots' } }, price: { heron: 5, bit: 5 } },
  { says: "a general factor that is no whole percentage is left out: the price as it is", item: { heron: 5 }, town: { factor: 'dear' }, price: { heron: 5 } },
  { says: 'an Ask stays an Ask under any rule', item: 'by the job', town: { factor: 110 }, price: null },
  // Both: 7 bits at 150% and 110% are 11.55, so 12. Rounded after each step they would be 13.
  { says: "the make, then the town, rounded up once at the end", item: { bit: 7 }, make: { factor: 150 }, town: { factor: 110 }, price: { bit: 12 } },
  { says: "the town's factor comes on a make's own price too", item: { heron: 5 }, make: { price: { crown: 1 } }, town: { factor: 110 }, price: { crown: 1, heron: 1 } },
  { says: 'half price of a make at double: the price written out anew', item: { heron: 15 }, make: { factor: 200 }, town: { factor: 50 }, price: { heron: 15 } },
];
