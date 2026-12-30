// A thing sold at a shop of a town, in the app (#2263): what the reads become, what each command sends and who may give it,
// what a refusal becomes, and the words of its lines in the log. The steps themselves are in townSell.scenario.ts and its two
// sisters. Invented names and coins.
import { describe, expect, it } from 'vitest';
import type { LogEvent, LogNames } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import { answerSale, askSale, dropSale, loadGmSaleAsks, loadShopSale, readSaleAsks, saleAsksIn, salePrice, sellInShop, waitingSaleAsks, type Sale } from './townSell.ts';

const seller = { id: 'wren', campaignId: 'c', ownerUserId: 'sam' };
const sale: Sale = { seller, key: 'place:smithy', lineId: 'line-1', count: 2, price: { heron: 5 } };
const ask = { id: 'ask-1', campaignId: 'c', ownerUserId: 'sam', version: 4 };
const sam = { id: 'sam', roles: { c: 'player' as const } };
const gm = { id: 'gm', roles: { c: 'gm' as const } };
/** A database that answers every function with this, and keeps what it was asked. */
const answering = (data: unknown, error: { code?: string; message: string; details?: string } | null = null) => {
  const calls: unknown[] = [];
  return { calls, db: { rpc: async (name: string, args: unknown) => (calls.push([name, args]), { data, error }) } as unknown as Db };
};

describe('what the reads send', () => {
  const row = { id: 'ask-1', version: 2, actor_id: 'wren', line: 'line-1', name: 'Odd stone', count: 2 };
  const read = { id: 'ask-1', version: 2, actorId: 'wren', lineId: 'line-1', name: 'Odd stone', count: 2 };

  // Purpose: none is none; a shop that is closed since is null and not a shop without a name; a state that this app does not
  // know waits, so nobody is offered to take it; the Scene's town sends the asks to buy too, and those are left out.
  it('reads none, a closed shop, an unknown state and an offer apart', () => {
    for (const none of [null, undefined, 'words', {}]) expect(readSaleAsks(none)).toEqual([]);
    expect(readSaleAsks([{ ...row, key: null, state: 'later' }, 'words'])).toEqual([{ ...read, state: 'waiting', price: null, at: null, here: false }]);
    const offer = { ...row, key: 'place:smithy', shop: 'The Reed Smithy', state: 'offer', price: { heron: 5 }, here: true };
    const said = { ...read, state: 'offer', price: { heron: 5 }, at: { key: 'place:smithy', shop: 'The Reed Smithy' }, here: true };
    expect(saleAsksIn([{ ...offer, id: 'other' }, { ...offer, sale: true }])).toEqual([said]);
  });

  // Purpose: a count whose sum is less than one least coin is an Ask while another count has a price; a count past the list
  // is an Ask, never the price of another count.
  it('gives the price of the count that is asked about', () => {
    const some = { prices: [null, { bit: 1 }] };
    expect([salePrice(some, 1), salePrice(some, 2), salePrice(some, 3), salePrice({ prices: null }, 1)]).toEqual([null, { bit: 1 }, null, null]);
  });

  // Purpose: a read that failed is not a shut shop, and a shut shop is not one that buys nothing.
  it('tells a failed read, a shut shop and an empty one apart', async () => {
    const at = { campaignId: 'c', who: 'wren', key: 'place:smithy' };
    expect(await loadShopSale(answering(null, { message: 'down' }).db, at)).toBeNull();
    expect(await loadShopSale(answering(null).db, at)).toEqual({ shop: null });
    expect(await loadShopSale(answering({ rows: [], asks: [] }).db, at)).toEqual({ shop: { rows: [], asks: [] } });
    const { calls, db } = answering({ rows: [{ line: 'line-1', name: 'Odd stone', count: 3, prices: [null, { heron: 1 }] }, { line: 'line-2', name: 'Dull ring', count: 1, prices: null }], asks: [] });
    expect((await loadShopSale(db, { ...at, asPlayer: 'sam' }))!.shop!.rows).toEqual([
      { lineId: 'line-1', name: 'Odd stone', count: 3, prices: [null, { heron: 1 }] },
      { lineId: 'line-2', name: 'Dull ring', count: 1, prices: null },
    ]);
    expect(calls).toEqual([['shop_sale_for_players', { campaign: 'c', who: 'wren', entry_key: 'place:smithy', as_player: 'sam' }]]);
    expect([await loadGmSaleAsks(answering(null, { message: 'down' }).db, 'c'), await loadGmSaleAsks(answering(null).db, 'c'), await loadGmSaleAsks(answering([]).db, 'c')]).toEqual([null, null, []]);
  });

  // Purpose: what the thing is and what it is worth are in the GM's read alone, and a sum that is not known is null.
  it('gives the GM the true name and the usual price', async () => {
    const sent = { ...row, key: 'place:smithy', shop: 'The Reed Smithy', town_id: 'market', state: 'waiting', price: null };
    const asks = await loadGmSaleAsks(answering([{ ...sent, true_name: 'Eel stone', usual: { heron: 3 } }, { ...sent, true_name: null, usual: null }]).db, 'c');
    expect(asks!.map((a) => [a.townId, a.trueName, a.usualPrice, a.state])).toEqual([['market', 'Eel stone', { heron: 3 }, 'waiting'], ['market', null, null, 'waiting']]);
    expect(readSaleAsks([{ ...sent, true_name: 'Eel stone', usual: { heron: 3 } }])[0]).toEqual(expect.not.objectContaining({ trueName: expect.anything() }));
  });

  // Purpose: the GM's notice holds what waits for them alone, the first asked first, and no other kind of request.
  it('gives the GM what waits, the first asked first', () => {
    const request = { kind: 'shopSell', status: 'waiting', actor_id: 'wren', prompt: { name: 'Odd stone', count: 2, shop: 'The Reed Smithy' } };
    const said = waitingSaleAsks([{ ...request, id: 'late' }, { ...request, id: 'answered', status: 'answered' }, { ...request, id: 'other', kind: 'shopAsk' }, { ...request, id: 'early' }]);
    expect(said).toEqual(['early', 'late'].map((id) => ({ id, actorId: 'wren', name: 'Odd stone', count: 2, shop: 'The Reed Smithy' })));
  });
});

describe('the commands', () => {
  // Purpose: a sale sends the price that was read, so that another one is told and not taken; each step on an ask names the
  // version that was read; Not available goes as no price.
  it('send what was read', async () => {
    const { calls, db } = answering('id-1');
    expect(await sellInShop.run(db, sam, sale)).toEqual({ ok: true, value: { sold: true, purseId: 'id-1' } });
    await sellInShop.run(db, sam, { ask: 'ask-1', seller, price: { heron: 5 } });
    expect(await askSale.run(db, sam, sale)).toEqual({ ok: true, value: 'id-1' });
    for (const price of [{ heron: 9 }, null]) await answerSale.run(db, gm, { ask, price });
    await dropSale.run(db, sam, { ask });
    const at = { campaign: 'c', actor: 'wren', entry_key: 'place:smithy', line: 'line-1', how_many: 2 };
    expect(calls).toEqual([
      ['sell_in_town_shop', { ...at, seen_price: { heron: 5 } }],
      ['sell_shop_offer', { ask: 'ask-1', seen_price: { heron: 5 } }],
      ['ask_town_shop_to_buy', at],
      ['answer_shop_sale', { ask: 'ask-1', price: { heron: 9 }, seen_version: 4 }],
      ['answer_shop_sale', { ask: 'ask-1', price: null, seen_version: 4 }],
      ['drop_shop_sale', { ask: 'ask-1', seen_version: 4 }],
    ]);
  });
  // Purpose: each refusal of a sale's own is an answer the screen can act on, and any other stays an error.
  it.each([
    [{ code: 'GR426', message: 'Other.', details: '{"price": {"heron": 3}}' }, { sold: false, why: 'price', price: { heron: 3 }, message: 'Other.' }],
    [{ code: 'GR426', message: 'Asked.', details: '{"price": null}' }, { sold: false, why: 'price', price: null, message: 'Asked.' }],
    [{ code: 'GR427', message: 'Gone.' }, { sold: false, why: 'gone', message: 'Gone.' }],
  ])('%j', async (error, value) => {
    expect(await sellInShop.run(answering(null, error).db, sam, sale)).toEqual({ ok: true, value });
  });
  it('is an error for anything else', async () => {
    const failing = answering(null, { code: 'P0001', message: "It's lit." }).db;
    const done = await Promise.all([sellInShop.run(failing, sam, sale), askSale.run(failing, sam, sale), answerSale.run(failing, gm, { ask, price: null }), dropSale.run(failing, sam, { ask })]);
    expect(done.map((d) => d.ok)).toEqual([false, false, false, false]);
  });
  // Purpose: the character's player alone asks; the GM alone answers; both sell and let go.
  it('say who may', () => {
    const other = { id: 'kit', roles: { c: 'player' as const } };
    const outsider = { id: 'sam', roles: {} } as unknown as typeof sam;
    const may = (user: typeof sam | typeof gm) => [askSale.allowed(user, seller), answerSale.allowed(user, ask), sellInShop.allowed(user, seller), dropSale.allowed(user, ask)];
    expect([may(sam), may(gm), may(other), may(outsider)]).toEqual([[true, false, true, true], [false, true, true, true], [false, false, false, false], [false, false, false, false]]);
  });
});

describe('its words in the log', () => {
  const names = { characters: new Map([['wren', 'Wren']]), coins: new Map() } as unknown as LogNames;
  const said = (command: { describe?: unknown }, record: object | null): string => {
    const events = [{ reason: record && JSON.stringify(record) }] as unknown as LogEvent[];
    return (command.describe as (entry: unknown, words: unknown) => string)({ events }, { by: (what: string) => what, names, named: (map: Map<string, string>, id: string, none: string) => map.get(id) ?? none, counted: (name: string, count: number) => (count > 1 ? `${name} ×${count}` : name) });
  };
  const told = { who: 'wren', name: 'Odd stone', count: 2, sum: { heron: 5 }, days: null };

  // Purpose: a letting go says which of the two it was, Not available names no price, and a line whose record is missing
  // still makes a sentence.
  it.each([
    [sellInShop, { sold: { who: 'wren', name: 'Odd stone', count: 2, sum: { heron: 5 } } }, 'sold Odd stone ×2 for Wren (5 heron)'],
    [sellInShop, null, 'sold an item for a character'],
    [askSale, { asked: { ...told, sum: null, step: 'ask' } }, 'asked a shop to buy Odd stone ×2 from Wren'],
    [askSale, null, 'asked a shop to buy an item from a character'],
    [answerSale, { asked: { ...told, step: 'answer' } }, 'offered to buy Odd stone ×2 from Wren (5 heron)'],
    [answerSale, { asked: { ...told, sum: null, step: 'answer' } }, 'told Wren that the shop does not buy Odd stone ×2'],
    [dropSale, { asked: { ...told, step: 'takeBack' } }, 'took back the ask to sell Odd stone ×2 for Wren'],
    [dropSale, { asked: { ...told, step: 'leave' } }, "left a shop's answer for Odd stone ×2 for Wren"],
  ] as const)('case %#', (command, record, words) => {
    expect(said(command, record)).toBe(words);
  });
});
