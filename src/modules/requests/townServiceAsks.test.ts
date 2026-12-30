// A service of a town that a player asks for, in the app (#2680): what the reads become, what each command sends and who may
// give it, and the words of its lines in the log. The steps themselves are in townServiceAsks.scenario.ts and its two sisters.
// Invented names and coins.
import { describe, expect, it } from 'vitest';
import type { LogEvent, LogNames } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import { leaveItem } from './townLeftItems.ts';
import { answerServiceAsk, askForService, dropServiceAsk, loadGmServiceAsks, readServiceAsks, serviceAsksIn, waitingServiceAsks } from './townServiceAsks.ts';
import { payForService } from './townServices.ts';
import { buyInShop } from './townShopBuy.ts';

const buyer = { id: 'wren', campaignId: 'c', ownerUserId: 'sam' };
const ask = { id: 'ask-1', campaignId: 'c', ownerUserId: 'sam', version: 4 };
const sam = { id: 'sam', roles: { c: 'player' as const } };
const gm = { id: 'gm', roles: { c: 'gm' as const } };
/** A database that answers every function with this, and keeps what it was asked. */
const answering = (data: unknown, error: { code?: string; message: string; details?: string } | null = null) => {
  const calls: unknown[] = [];
  return { calls, db: { rpc: async (name: string, args: unknown) => (calls.push([name, args]), { data, error }) } as unknown as Db };
};

describe('what the reads send', () => {
  const row = { id: 'ask-1', version: 2, actor_id: 'wren', name: 'A map copied', words: null, thing: false, on_item: true };
  const read = { id: 'ask-1', version: 2, actorId: 'wren', name: 'A map copied', words: null, thing: false, onItem: true };

  // Purpose: none is none; a place that is closed since is null and not a place without a name; a state that this app does
  // not know waits, so nobody is offered to pay; the Scene's town sends the asks at its shops too, and those are left out.
  it('reads none, a closed place, an unknown state and an offer apart', () => {
    for (const none of [null, undefined, 'words', {}]) expect(readServiceAsks(none)).toEqual([]);
    expect(readServiceAsks([{ ...row, key: null, state: 'later' }, 'words'])).toEqual([{ ...read, state: 'waiting', price: null, at: null, here: false }]);
    const offer = { ...row, key: 'place:quill', place: 'The Quill House', ref: 'service:scribe:map', state: 'offer', price: { heron: 0 }, here: true };
    expect(serviceAsksIn([{ ...offer, id: 'other' }, { ...offer, id: 'sale', sale: true }, { ...offer, service: true }])).toEqual([
      { ...read, state: 'offer', price: { heron: 0 }, at: { key: 'place:quill', place: 'The Quill House', ref: 'service:scribe:map' }, here: true },
    ]);
  });

  // Purpose: the GM's answer starts at the lower end of a price with two ends, and at nothing for any other: words, one end
  // alone at the top, an end in words, or none.
  it.each([
    [{ from: { gp: 20 }, to: { gp: 60 } }, { gp: 20 }],
    [{ from: { gp: 1, sp: 5 } }, { gp: 1, sp: 5 }],
    [{ to: { gp: 60 } }, null],
    [{ from: 'a crust', to: { gp: 1 } }, null],
    [{ from: {}, to: { gp: 1 } }, null],
    ['Ask the scribe', null],
    [null, null],
  ])('starts the price of %j', async (said, startsAt) => {
    const sent = { ...row, key: 'place:quill', place: 'The Quill House', ref: '', town_id: 'market', note: 'In ink.', per: 'page', ask: said };
    expect((await loadGmServiceAsks(answering([sent]).db, 'c'))![0]).toMatchObject({ townId: 'market', note: 'In ink.', per: 'page', startsAt });
  });

  // Purpose: a read that failed is not "nobody asks".
  it('tells a failed read from none', async () => {
    expect([await loadGmServiceAsks(answering(null, { message: 'down' }).db, 'c'), await loadGmServiceAsks(answering(null).db, 'c'), await loadGmServiceAsks(answering([]).db, 'c')]).toEqual([null, null, []]);
  });

  // Purpose: the GM's notice holds what waits for them alone, the first asked first, and no other kind of request.
  it('gives the GM what waits, the first asked first', () => {
    const request = { kind: 'serviceAsk', status: 'waiting', actor_id: 'wren', text: '', prompt: { name: 'A map copied', count: 1 } };
    const said = waitingServiceAsks([{ ...request, id: 'late', text: 'A song', prompt: { count: 1 } }, { ...request, id: 'answered', status: 'answered' }, { ...request, id: 'other', kind: 'shopAsk' }, { ...request, id: 'early' }]);
    expect(said).toEqual([{ id: 'early', actorId: 'wren', name: 'A map copied', words: null }, { id: 'late', actorId: 'wren', name: '', words: 'A song' }]);
  });
});

describe('the commands', () => {
  // Purpose: a line goes by its ref and words go as words, never both; each step names the version that was read; Not
  // available goes as no price; and each way to pay sends the ask and the price that was read.
  it('send what was read', async () => {
    const { calls, db } = answering('id-1');
    expect(await askForService.run(db, sam, { buyer, key: 'place:quill', ref: 'map' })).toEqual({ ok: true, value: 'id-1' });
    await askForService.run(db, sam, { buyer, key: 'place:quill', words: 'A song' });
    for (const price of [{ heron: 9 }, null]) await answerServiceAsk.run(db, gm, { ask, price });
    await dropServiceAsk.run(db, sam, { ask });
    const price = { heron: 9 };
    expect(await payForService.run(db, sam, { ask: 'ask-1', buyer, price })).toEqual({ ok: true, value: { bought: true, purseId: null } });
    expect(await buyInShop.run(db, sam, { serviceAsk: 'ask-1', buyer, price, containerLineId: 'sack' })).toEqual({ ok: true, value: { bought: true, lineId: 'id-1' } });
    expect(await leaveItem.run(db, sam, { ask: 'ask-1', buyer, price, line: { id: 'page', version: 3 } })).toEqual({ ok: true, value: { bought: true, leftId: 'id-1' } });
    const at = { campaign: 'c', actor: 'wren', entry_key: 'place:quill' };
    expect(calls).toEqual([
      ['ask_town_service', { ...at, ref: 'map' }],
      ['ask_town_service', { ...at, words: 'A song' }],
      ['answer_service_ask', { ask: 'ask-1', price, seen_version: 4 }],
      ['answer_service_ask', { ask: 'ask-1', price: null, seen_version: 4 }],
      ['drop_service_ask', { ask: 'ask-1', seen_version: 4 }],
      ['pay_service_ask', { ask: 'ask-1', seen_price: price }],
      ['buy_service_ask', { ask: 'ask-1', seen_price: price, container: 'sack' }],
      ['leave_for_service_ask', { ask: 'ask-1', seen_price: price, line: 'page', seen_version: 3 }],
    ]);
  });
  // Purpose: Undo of a free service has no purse line to start from: the ask's own row leads to it. A refusal wrote nothing.
  it('name the row that a payment changed', () => {
    const paid = { ask: 'ask-1', buyer, price: { heron: 0 } };
    expect([payForService.wrote!(paid, { bought: true, purseId: null }), payForService.wrote!(paid, { bought: false, why: 'stock', message: '' })]).toEqual([{ table: 'requests', id: 'ask-1' }, null]);
  });
  it('are errors when the database refuses', async () => {
    const failing = answering(null, { code: 'P0001', message: 'Nobody asks for that any more.' }).db;
    const done = await Promise.all([askForService.run(failing, sam, { buyer, key: 'k', words: 'A song' }), answerServiceAsk.run(failing, gm, { ask, price: null }), dropServiceAsk.run(failing, sam, { ask })]);
    expect(done.map((d) => d.ok)).toEqual([false, false, false]);
  });
  // Purpose: the character's player alone asks; the GM alone answers; both let go.
  it('say who may', () => {
    const other = { id: 'kit', roles: { c: 'player' as const } };
    const outsider = { id: 'sam', roles: {} } as unknown as typeof sam;
    const may = (user: typeof sam | typeof gm) => [askForService.allowed(user, buyer), answerServiceAsk.allowed(user, ask), dropServiceAsk.allowed(user, ask)];
    expect([may(sam), may(gm), may(other), may(outsider)]).toEqual([[true, false, true], [false, true, true], [false, false, false], [false, false, false]]);
  });
});

describe('its words in the log', () => {
  const names = { characters: new Map([['wren', 'Wren']]), coins: new Map() } as unknown as LogNames;
  const said = (command: { describe?: unknown }, record: object | null): string => {
    const events = [{ reason: record && JSON.stringify(record) }] as unknown as LogEvent[];
    return (command.describe as (entry: unknown, words: unknown) => string)({ events }, { by: (what: string) => what, names, named: (map: Map<string, string>, id: string, none: string) => map.get(id) ?? none, counted: (name: string, count: number) => (count > 1 ? `${name} ×${count}` : name) });
  };
  const told = { who: 'wren', name: 'A map copied', count: 1, sum: { heron: 5 }, days: null };

  // Purpose: the player's own words have no name, and are "a service", never "an item"; a letting go says which of the two it
  // was; Not available names no price; and a line whose record is missing still makes a sentence.
  it.each([
    [askForService, { asked: { ...told, sum: null, step: 'ask' } }, 'asked for A map copied for Wren'],
    [askForService, { asked: { ...told, name: null, sum: null, step: 'ask' } }, 'asked for a service for Wren'],
    [askForService, null, 'asked for a service for a character'],
    [answerServiceAsk, { asked: { ...told, step: 'answer' } }, 'offered A map copied to Wren (5 heron)'],
    [answerServiceAsk, { asked: { ...told, sum: { heron: 0 }, step: 'answer' } }, 'offered A map copied to Wren'],
    [answerServiceAsk, { asked: { ...told, sum: null, step: 'answer' } }, 'told Wren that A map copied is not available'],
    [dropServiceAsk, { asked: { ...told, step: 'takeBack' } }, 'took back the ask for A map copied for Wren'],
    [dropServiceAsk, { asked: { ...told, step: 'leave' } }, 'left the answer for A map copied for Wren'],
    [payForService, { paid: { who: 'wren', name: '', count: 1, sum: { heron: 5 } } }, 'paid for a service for Wren (5 heron)'],
  ] as const)('case %#', (command, record, words) => {
    expect(said(command, record)).toBe(words);
  });
});
