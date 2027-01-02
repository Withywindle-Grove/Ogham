// A thing asked for at a shop of a town, in the app (#2261): what the reads become, what each command sends and who may give
// it, and the words of its lines in the log. The steps themselves are in townOrders.scenario.ts and its two sisters.
// Invented names and coins.
import { describe, expect, it } from 'vitest';
import type { LogEvent, LogNames } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import { answerShopAsk, askInShop, dropShopAsk, loadGmShopAsks, orderShopAsk, readGmShopAsks, readShopAsks, waitingShopAsks, type ShopAsking } from './townOrders.ts';

const asking: ShopAsking = { buyer: { id: 'wren', campaignId: 'c', ownerUserId: 'sam' }, key: 'place:smithy', trade: 'blades', make: 'plain', ref: 'knife', count: 2 };
const ask = { id: 'ask-1', campaignId: 'c', ownerUserId: 'sam', version: 4 };
const sam = { id: 'sam', roles: { c: 'player' as const } };
const gm = { id: 'gm', roles: { c: 'gm' as const } };
/** A database that answers every function with this, and keeps what it was asked. */
const answering = (data: unknown, error: { code?: string; message: string } | null = null) => {
  const calls: unknown[] = [];
  return { calls, db: { rpc: async (name: string, args: unknown) => (calls.push([name, args]), { data, error }) } as unknown as Db };
};

describe('what the reads send', () => {
  // Purpose: none is none; a shop that is closed since is null and not a shop without a name; a state that this app does not
  // know waits, so nobody is offered to order it; a price of nothing (free) is not the same as no price yet.
  it('reads none, a closed shop, an unknown state and a free offer apart', () => {
    for (const read of [readShopAsks, readGmShopAsks]) for (const none of [null, undefined, 'words', {}]) expect(read(none)).toEqual([]);
    const row = { id: 'ask-1', version: 2, actor_id: 'wren', name: 'Gutting knife', count: 2 };
    expect(readShopAsks([{ ...row, key: null, state: 'later' }, 'words'])).toEqual([
      { id: 'ask-1', version: 2, actorId: 'wren', make: null, name: 'Gutting knife', words: null, thing: null, count: 2, state: 'waiting', price: null, days: null, readyAt: null, ready: false, at: null, here: false },
    ]);
    const at = { key: 'place:smithy', shop: 'The Reed Smithy', trade: 'blades', ref: 'knife' };
    const offer = { ...row, ...at, make: { id: 'plain', name: 'Plain' }, state: 'offer', price: { heron: 0 }, days: 0, ready_at: 0, ready: true, here: true };
    expect(readShopAsks([offer])[0]).toMatchObject({ at, make: { id: 'plain', name: 'Plain' }, state: 'offer', price: { heron: 0 }, days: 0, readyAt: 0, ready: true, here: true });
    expect(readGmShopAsks([{ ...offer, town_id: 'market', item: 'knife', true_name: 'Eel knife', special_work: 'A week', usual: { heron: 3 } }, row]).map((r) => [r.townId, r.itemId, r.trueName, r.specialWork, r.usualPrice]))
      .toEqual([['market', 'knife', 'Eel knife', 'A week', { heron: 3 }], ['', '', null, '', null]]);
  });
  // Purpose: the GM's notice holds what waits for them alone, the first asked first, and no other kind of request.
  it('gives the GM what waits, the first asked first', () => {
    const row = { kind: 'shopAsk', status: 'waiting', actor_id: 'wren', prompt: { name: 'Gutting knife', count: 2, shop: 'The Reed Smithy', make: 'Plain' } };
    const said = waitingShopAsks([{ ...row, id: 'late' }, { ...row, id: 'answered', status: 'answered' }, { ...row, id: 'other', kind: 'purchase' }, { ...row, id: 'early' }]);
    expect(said).toEqual(['early', 'late'].map((id) => ({ id, actorId: 'wren', name: 'Gutting knife', words: null, count: 2, shop: 'The Reed Smithy', make: 'Plain' })));
  });
  // Purpose (#2262): an ask in words with no offer has no name and no thing; a made thing is read with its figures, and a thing
  // with parts missing is still a whole one, known by its name; what the GM made is in the GM's read alone.
  it('reads an ask in words, and the thing that was made for it', () => {
    const row = { id: 'ask-1', version: 2, actor_id: 'wren', name: null, words: 'A key', thing: null, count: 1 };
    expect(readShopAsks([row])[0]).toMatchObject({ name: '', words: 'A key', thing: null });
    const shown = { name: 'Green key', identified: false, noticed: 'It is cold.', category: 'gear', weight_coin: 0, slots: null, stack: 1, item_data: { looks: 'Green' }, conditions: [{ name: 'Dented' }] };
    const made = { name: 'Vault key', category: 'gear', weightCoin: 0, slots: null, stack: 1, details: { startsUnidentified: true } };
    const thing = { libraryEntryId: null, name: 'Green key', identified: false, noticed: 'It is cold.', category: 'gear', weightCoin: 0, slots: null, stack: 1, details: { looks: 'Green' }, conditions: [{ name: 'Dented' }] };
    expect(readShopAsks([{ ...row, thing: shown, made }])[0]).toEqual(expect.not.objectContaining({ made: expect.anything() }));
    expect(readGmShopAsks([{ ...row, thing: shown, made }, { ...row, thing: { name: 'Tin cup' } }]).map((r) => [r.thing, r.made])).toEqual([
      [thing, { libraryEntryId: null, ...made }],
      [{ libraryEntryId: null, name: 'Tin cup', identified: true, noticed: '', category: '', weightCoin: null, slots: null, stack: 1, details: {}, conditions: [] }, null],
    ]);
  });
  // Purpose: a read that failed says so with null, never with "nobody asks".
  it('says null for a failed read', async () => {
    expect([await loadGmShopAsks(answering(null, { message: 'down' }).db, 'c'), await loadGmShopAsks(answering(null).db, 'c'), await loadGmShopAsks(answering([]).db, 'c')]).toEqual([null, null, []]);
  });
});

describe('the commands', () => {
  // Purpose: each step names the version that was read, so nobody orders another price than the one they saw; Not available
  // goes as no price, never as a price of nothing.
  it('send what was read', async () => {
    const { calls, db } = answering('ask-1');
    expect(await askInShop.run(db, sam, asking)).toEqual({ ok: true, value: 'ask-1' });
    await answerShopAsk.run(db, gm, { ask, answer: { price: { heron: 9 }, days: 3 } });
    await answerShopAsk.run(db, gm, { ask, answer: null });
    // In words, and answered with a thing: the form's own copy, without the id of an entry that a made thing has not.
    await askInShop.run(db, sam, { buyer: asking.buyer, key: 'place:smithy', words: 'A key' });
    await answerShopAsk.run(db, gm, { ask, answer: { price: { heron: 9 }, days: 0, made: { libraryEntryId: null, name: 'Tin key', category: 'gear', weightCoin: 1, slots: null, stack: 1 } } });
    await orderShopAsk.run(db, sam, { ask });
    await dropShopAsk.run(db, sam, { ask });
    const step = { ask: 'ask-1', seen_version: 4 };
    expect(calls).toEqual([
      ['ask_in_town_shop', { campaign: 'c', actor: 'wren', entry_key: 'place:smithy', trade: 'blades', make: 'plain', ref: 'knife', how_many: 2 }],
      ['answer_shop_ask', { ...step, price: { heron: 9 }, days: 3 }],
      ['answer_shop_ask', { ...step, price: null, days: 0 }],
      ['ask_town_shop_in_words', { campaign: 'c', actor: 'wren', entry_key: 'place:smithy', words: 'A key' }],
      ['answer_shop_ask', { ...step, price: { heron: 9 }, days: 0, made: { name: 'Tin key', category: 'gear', weightCoin: 1, slots: null, stack: 1, details: {} } }],
      ['order_shop_ask', step],
      ['drop_shop_ask', step],
    ]);
    expect((await orderShopAsk.run(answering(null, { code: 'P0001', message: 'There is no offer to order.' }).db, sam, { ask })).ok).toBe(false);
  });
  // Purpose: the character's player alone asks; the GM alone answers; both order and let go.
  it('say who may', () => {
    const other = { id: 'kit', roles: { c: 'player' as const } };
    const outsider = { id: 'sam', roles: {} };
    const may = (user: typeof sam | typeof gm) => [askInShop.allowed(user, asking.buyer), answerShopAsk.allowed(user, ask), orderShopAsk.allowed(user, ask), dropShopAsk.allowed(user, ask)];
    expect([may(sam), may(gm), may(other), may(outsider as typeof sam)]).toEqual([[true, false, true, true], [false, true, true, true], [false, false, false, false], [false, false, false, false]]);
  });
});

describe('its words in the log', () => {
  const names = { characters: new Map([['wren', 'Wren']]), coins: new Map() } as unknown as LogNames;
  const said = (command: { describe?: unknown }, asked: object | null): string => {
    const events = [{ reason: asked && JSON.stringify({ asked }) }] as unknown as LogEvent[];
    return (command.describe as (entry: unknown, words: unknown) => string)({ events }, { by: (what: string) => what, names, named: (map: Map<string, string>, id: string, none: string) => map.get(id) ?? none, counted: (name: string, count: number) => (count > 1 ? `${name} ×${count}` : name) });
  };
  const told = { who: 'wren', name: 'Gutting knife', count: 2, sum: { heron: 0 }, days: 1 };

  // Purpose: a letting go says which of the three it was, one day is not "1 days", and Not available names no price.
  it.each([
    [answerShopAsk, { ...told, step: 'answer' }, 'offered Gutting knife ×2 to Wren, ready in 1 day'],
    [answerShopAsk, { ...told, sum: null, days: null, step: 'answer' }, 'told Wren that Gutting knife ×2 is not available'],
    [dropShopAsk, { ...told, step: 'takeBack' }, 'took back the ask for Gutting knife ×2 for Wren'],
    [dropShopAsk, { ...told, step: 'leave' }, "left a shop's answer for Gutting knife ×2 for Wren"],
    [dropShopAsk, { ...told, step: 'cancel' }, 'cancelled the order for Gutting knife ×2 for Wren'],
    // A line whose record is missing still makes a sentence.
    [askInShop, null, 'asked a shop for an item for a character'],
    [orderShopAsk, null, 'ordered an item for a character, ready now'],
  ] as const)('case %#', (command, asked, words) => {
    expect(said(command, asked)).toBe(words);
  });
});
