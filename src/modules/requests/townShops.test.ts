// A town's shop in the app (#2257; docs/specs/town.md, TWN7): which price the readers of a pack call an Ask, by the one
// table of cases the database is held to as well (src/testing/townPriceCases.ts; townShops.scenario.ts runs it there);
// a shop as the database sends it; and the lines of the log. Invented names and coins.
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { describeEntry, type LogEntry, type LogEvent, type LogNames } from '../../core/events.ts';
import { CURRENCY, TOWN_PRICE_CASES, type TownPriceCase } from '../../testing/townPriceCases.ts';
import { readTownPrice, shopTrades } from '../library/packShops.ts';
import { readOpenShop, readTownShop } from './townShops.ts';

const COINS = new Set(CURRENCY.map((coin) => coin.key));

/** Whether the readers call the case's price an Ask: the make's own price, or its wrong factor; else the line's, else the item's. */
function readAsAsk({ item, line, make }: TownPriceCase): boolean {
  const [trade] = shopTrades({ trades: [{ name: 'Case', goods: [{ itemId: 'thing', ...line }], ...(make ? { makes: [{ name: 'Make', ...make }] } : {}) }] }, COINS);
  const cost = trade!.makes[0]?.cost ?? null;
  const price = trade!.goods[0]!.price ?? readTownPrice(item, COINS);
  return 'ask' in (cost && !('factor' in cost) ? cost : price);
}

describe("a price in a town's shop", () => {
  // Purpose: the app's readers and the database agree which price is an Ask, on one table.
  it.each(TOWN_PRICE_CASES.map((c) => [c.says, c] as const))('%s', (_says, c) => {
    expect(readAsAsk(c)).toBe(c.price === null);
  });
});

describe('a shop as the database sends it', () => {
  // Purpose: an Ask, a price of 0, a cleared share and a thing with no availability each arrive as what they are.
  it('is read with its trades, makes and rows', () => {
    const row = { item: 'knife', name: 'Gutting knife', make: 'plain', note: 'Bone grip', price: { heron: 0 }, price_usual: null, price_set: true, in_stock: true, stock_usual: false, stock_set: true, sold: false, availability: null, added: false, made: null };
    const make = { id: 'plain', name: 'Plain', note: '', condition_id: 'dull', shown: true };
    expect(readTownShop({ shop: 'shop:marl', name: 'Marl', rule: '', buys: false, share: 0, share_usual: null, trades: [{ id: 'blades', name: 'Blades', icon: 'sword', special_work: 'A week', makes: [make], rows: [row] }] })).toEqual({
      name: 'Marl', rule: '', buys: false, share: 0, usualShare: null,
      trades: [{
        id: 'blades', name: 'Blades', icon: 'sword', specialWork: 'A week',
        makes: [{ id: 'plain', name: 'Plain', note: '', conditionId: 'dull', shown: true }],
        rows: [{ itemId: 'knife', name: 'Gutting knife', make: 'plain', note: 'Bone grip', price: { heron: 0 }, usualPrice: null, priceSet: true, inStock: true, usualStock: false, stockSet: true, sold: false, availability: null, added: false, made: null }],
      }],
    });
    expect(readTownShop(null)).toBeNull();
  });

  // Purpose: a player's shop holds its own fields alone, an Ask and a price of 0 stay apart, and no shop is null.
  it('is read as a player has it', () => {
    const row = { ref: 'knife', name: 'Gutting knife', make: 'plain', note: 'Bone grip', price: { heron: 0 }, in_stock: true };
    const trade = { id: 'blades', name: 'Blades', icon: 'sword', special_work: 'A week', makes: [{ id: 'plain', name: 'Plain', note: '', condition_id: 'dull' }], rows: [row, { ...row, ref: 'entry:1', price: null, in_stock: false }] };
    const read = { ref: 'knife', name: 'Gutting knife', make: 'plain', note: 'Bone grip', price: { heron: 0 }, inStock: true };
    expect(readOpenShop({ name: 'The Reed Smithy', rule: 'Tolls.', buys: true, trades: [trade] })).toEqual({
      name: 'The Reed Smithy', rule: 'Tolls.', buys: true,
      trades: [{ id: 'blades', name: 'Blades', icon: 'sword', specialWork: 'A week', makes: [{ id: 'plain', name: 'Plain', note: '', conditionId: 'dull' }], rows: [read, { ...read, ref: 'entry:1', price: null, inStock: false }] }],
      orders: [],
    });
    expect(readOpenShop({ orders: [{ id: 'ask-1', state: 'order' }] })?.orders).toMatchObject([{ id: 'ask-1', state: 'order' }]);
    expect(readOpenShop(null)).toBeNull();
  });
});

describe('the log of a shop', () => {
  const registry = createAppRegistry();
  const names = { me: 'gm', people: new Map([['gm', 'Priya']]), characters: new Map(), companies: new Map(), fields: new Map(), packs: new Map(), items: new Map() } as unknown as LogNames;
  const line = (type: string, value: unknown): string => {
    const main: LogEvent = { id: 'e', seq: 1, type, level: 'simple', actorUserId: 'gm', targetTable: 'town_shop_marks', targetId: 'm', before: { value: 1 }, after: { value }, fiat: false, reason: null, revertsEventId: null, requestId: null, createdAt: '2026-12-28T12:00:00Z' };
    const entry: LogEntry = { main, events: [main] };
    return describeEntry(entry, names, registry);
  };
  // Purpose: each command's line says what it left, a clearing too, so no line reads as a plain "changed".
  it.each([
    ['shop.setStock', true, 'You put an item in stock at a shop.'],
    ['shop.setStock', false, 'You took an item out of stock at a shop.'],
    ['shop.setStock', null, 'You put an item back to its usual stock at a shop.'],
    ['shop.setPrice', { heron: 2 }, 'You set a price at a shop.'],
    ['shop.setPrice', null, 'You put a price at a shop back to the usual one.'],
    ['shop.showMake', true, 'You showed players a make at a shop.'],
    ['shop.showMake', false, 'You hid a make at a shop from players.'],
    ['shop.setBuying', true, 'You let a shop buy used items.'],
    ['shop.setBuying', false, 'You stopped a shop buying used items.'],
    ['shop.setBuying', 0, 'You set the share a shop pays for used items to 0%.'],
    ['shop.setBuying', null, 'You put the share a shop pays for used items back to the usual one.'],
    ['shop.addItem', true, 'You added an item to a shop.'],
    ['shop.addItem', { name: 'Bent hook' }, 'You added Bent hook to a shop.'],
  ])('%s left at %j', (type, value, says) => {
    expect(line(type, value)).toBe(says);
  });
});
