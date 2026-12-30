// A purchase in a town's shop, in the app (#2259): what each answer of the database becomes, and the words of its lines
// in the log. The purchase itself is in townBuy.scenario.ts and its two sisters. Invented names and coins.
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { describeEntry, type LogEvent, type LogNames } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import { buyInShop, type Purchase } from './townShopBuy.ts';

const asked: Purchase = { buyer: { id: 'wren', campaignId: 'c', ownerUserId: 'sam' }, key: 'service:general', trade: 'goods', make: '', ref: 'twine', count: 2, price: { heron: 2 } };
const user = { id: 'sam', roles: { c: 'player' as const } };
const answered = (error: { code?: string; message: string; details?: string } | null) =>
  buyInShop.run({ rpc: async () => ({ data: error ? null : 'line-1', error }) } as unknown as Db, user, asked);

describe('the answer to a purchase', () => {
  // Purpose: each refusal of its own is an answer the screen can act on, and any other stays an error.
  it.each([
    [null, { bought: true, lineId: 'line-1' }],
    [{ code: 'GR427', message: 'Out.' }, { bought: false, why: 'stock', message: 'Out.' }],
    [{ code: 'GR426', message: 'Other.', details: '{"price": {"heron": 3}}' }, { bought: false, why: 'price', price: { heron: 3 }, message: 'Other.' }],
    [{ code: 'GR426', message: 'Asked.', details: '{"price": null}' }, { bought: false, why: 'price', price: null, message: 'Asked.' }],
    [{ code: 'GR425', message: 'Short.', details: '{"missing": {"heron": 1}}' }, { bought: false, why: 'coins', missing: { heron: 1 }, message: 'Short.' }],
    [{ code: 'GR425', message: 'Short.', details: 'no JSON' }, { bought: false, why: 'coins', missing: {}, message: 'Short.' }],
  ])('%j', async (error, value) => {
    expect(await answered(error)).toEqual({ ok: true, value });
  });
  it('is an error for anything else', async () => {
    expect((await answered({ code: 'P0001', message: "That isn't for sale here." })).ok).toBe(false);
  });
  // Purpose: a purchase from a shop's lists, one of a merchant's service line (#2264) and one of an offer or order (#2261)
  // each ask their own function.
  it('asks the function of the line that is bought', async () => {
    const sent: unknown[] = [];
    const db = { rpc: async (name: string, args: unknown) => (sent.push([name, args]), { data: 'line-1', error: null }) } as unknown as Db;
    const { buyer, key, count, price } = asked;
    await buyInShop.run(db, user, { ...asked, equipped: true });
    await buyInShop.run(db, user, { buyer, key, count, price, service: 'service:scribe:ink', containerLineId: 'sack' });
    await buyInShop.run(db, user, { buyer, price, ask: 'ask-1', equipped: true });
    const all = { campaign: 'c', actor: 'wren', entry_key: 'service:general', how_many: 2, seen_price: { heron: 2 } };
    expect(sent).toEqual([
      ['buy_in_town_shop', { ...all, trade: 'goods', make: '', ref: 'twine', equipped: true }],
      ['buy_service_thing', { ...all, ref: 'service:scribe:ink', container: 'sack' }],
      ['buy_shop_ask', { ask: 'ask-1', seen_price: { heron: 2 }, equipped: true }],
    ]);
  });
});

describe('the log of a purchase', () => {
  const registry = createAppRegistry();
  const names = {
    me: 'sam', people: new Map([['sam', 'Sam']]), characters: new Map([['wren', 'Wren']]), companies: new Map(), fields: new Map(), packs: new Map(), items: new Map(),
    itemPlaces: new Map([['line', { actor_id: 'wren', location_id: null, container_line_id: null }]]), eventTypes: new Map([['bought', 'shop.buy']]),
  } as unknown as LogNames;
  const line = (type: string, before: LogEvent['before'], after: LogEvent['after'], more: Partial<LogEvent> = {}): string => {
    const main: LogEvent = { id: 'e', seq: 1, type, level: 'simple', actorUserId: 'sam', targetTable: 'inventory_lines', targetId: 'line', before, after, fiat: false, reason: null, revertsEventId: null, requestId: null, createdAt: '2026-12-29T12:00:00Z', ...more };
    return describeEntry({ main, events: [main] }, names, registry);
  };
  const reason = (sum: Record<string, number>, count = 1) => JSON.stringify({ bought: { who: 'wren', count, name: 'Reed torches (6)', sum } });

  // Purpose: a line says what was bought, how many times, for whom and for what sum, and a price of 0 names no sum.
  it('says the thing, the count, the buyer and the sum', () => {
    expect(line('shop.buy', null, { name: 'Reed torch', qty: 12, actor_id: 'wren' }, { reason: reason({ heron: 2, bit: 4 }, 2) })).toBe('You bought Reed torches (6) ×2 for Wren (4 bit, 2 heron).');
    expect(line('shop.buy', { qty: 6 }, { qty: 12 }, { reason: reason({ heron: 0 }) })).toBe('You bought Reed torches (6) for Wren.');
  });
  // Purpose: a thing that a merchant's service line sold (#2264) says the line's own name, from the payment's record.
  it('says a thing from a service line', () => {
    const paid = JSON.stringify({ paid: { who: 'wren', count: 2, name: 'A pot of ink', sum: { heron: 2 } } });
    expect(line('shop.buy', null, { name: 'Oak ink', qty: 2, actor_id: 'wren' }, { reason: paid })).toBe('You bought A pot of ink ×2 for Wren (2 heron).');
  });
  // Purpose: a line whose record can't be read still says what its row says.
  it('says what the row says without that record', () => {
    expect(line('shop.buy', null, { name: 'Reed torch', qty: 12, actor_id: 'wren' }, { reason: 'words' })).toBe('You bought Reed torch ×12 for Wren.');
  });
  // Purpose: the Undo has words of its own, for a line that goes and for a stack that gets smaller; another Undo keeps core's.
  it('says its Undo', () => {
    expect(line('event.undo', { name: 'Reed torch', qty: 12, actor_id: 'wren' }, null, { revertsEventId: 'bought' })).toBe('You undid buying Reed torch ×12.');
    expect(line('event.undo', { name: 'Reed torch', qty: 12 }, { name: 'Reed torch', qty: 6 }, { revertsEventId: 'bought' })).toBe('You undid buying Reed torch ×6.');
    expect(line('event.undo', { name: 'Reed torch', qty: 12, actor_id: 'wren' }, null, { revertsEventId: 'other' })).not.toContain('buying');
  });
});
