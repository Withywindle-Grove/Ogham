// Services in a town, in the app (#2264): what the two reads become, what each answer of the database becomes, and the
// words of its lines in the log. The payments themselves are in townServices.scenario.ts and its two sisters. Invented
// names and coins.
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { describeEntry, type LogEvent, type LogNames } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import { loadGmServices, loadOpenServices, payForService, readGmServices, readOpenServices, type ServicePayment } from './townServices.ts';

const asked: ServicePayment = { buyer: { id: 'wren', campaignId: 'c', ownerUserId: 'sam' }, key: 'place:quill-house', ref: 'service:scribe:letter', price: { heron: 2 }, count: 2 };
const user = { id: 'sam', roles: { c: 'player' as const } };

describe('what the services send', () => {
  // Purpose: none is none, and a part that is missing reads as nothing rather than breaking the pop-up.
  it('reads none, and services with parts missing', () => {
    for (const read of [readOpenServices, readGmServices]) for (const none of [null, undefined, 'words', []]) expect(read(none)).toBeNull();
    const empty = { ref: '', item: null, name: '', note: '', per: '', price: null, ask: '', onItem: false, thing: false };
    expect(readOpenServices({ name: 'The Quill House', rows: [{}, 'words'] })).toEqual({ name: 'The Quill House', rows: [empty], asks: [] });
    expect(readGmServices({ rows: [{}] })).toEqual({ own: false, rows: [{ ...empty, special: false, shown: false, eye: false, face: null }] });
  });
  // Purpose (#571): an Ask keeps the book's price as the pack wrote it, for the screen to word; a price says no Ask.
  it.each([
    [{ ask: 'Ask the scribe' }, 'Ask the scribe'], [{ ask: { from: { heron: 2 }, to: { heron: 9 } } }, { from: { heron: 2 }, to: { heron: 9 } }],
    [{ ask: { shell: 3 } }, { shell: 3 }], [{ ask: null }, ''], [{ price: { heron: 0 }, ask: 'words' }, ''],
  ])('%j asks with %j', (sent, kept) => {
    expect(readOpenServices({ rows: [sent] })!.rows[0]!.ask).toEqual(kept);
  });
  // Purpose: the GM has an eye on a hidden line that names an item, and on no other.
  it('gives an eye to a hidden line with an item alone', () => {
    const eyes = [{ special: true, item: 'seal' }, { special: true, item: null }, { special: false, item: 'seal' }];
    expect(readGmServices({ own: true, rows: eyes })!.rows.map((r) => r.eye)).toEqual([true, false, false]);
  });
  // Purpose: services that could not be read are told apart from none.
  it('tells a failed read from no services', async () => {
    const db = (error: object | null) => ({ rpc: async () => ({ data: null, error }) }) as unknown as Db;
    for (const load of [(d: Db) => loadOpenServices(d, { campaignId: 'c', who: 'wren', key: 'k' }), (d: Db) => loadGmServices(d, { campaignId: 'c', townId: 't', key: 'k' })]) {
      expect(await load(db(null))).toEqual({ services: null });
      expect(await load(db({ message: 'offline' }))).toBeNull();
    }
  });
});

describe('the answer to a payment', () => {
  const answered = (data: unknown, error: { code: string; message: string; details?: string } | null) => payForService.run({ rpc: async () => ({ data, error }) } as unknown as Db, user, asked);
  // Purpose: each refusal of its own is an answer the pop-up can act on, and any other stays an error.
  it.each([
    [{ code: 'GR427', message: 'Gone.' }, { bought: false, why: 'stock', message: 'Gone.' }],
    [{ code: 'GR426', message: 'Asked.', details: '{"price": null}' }, { bought: false, why: 'price', price: null, message: 'Asked.' }],
    [{ code: 'GR425', message: 'Short.', details: '{"missing": {"heron": 1}}' }, { bought: false, why: 'coins', missing: { heron: 1 }, message: 'Short.' }],
  ])('%j', async (error, value) => {
    expect(await answered(null, error)).toEqual({ ok: true, value });
  });
  it('is an error for anything else', async () => {
    expect((await answered(null, { code: 'P0001', message: 'Not yet.' })).ok).toBe(false);
  });
  // Purpose: a price of 0 moved no coin, so there is no row for an Undo.
  it('names the purse that an Undo is on, or none', async () => {
    expect(await answered('purse-1', null)).toEqual({ ok: true, value: { bought: true, purseId: 'purse-1' } });
    expect(payForService.wrote!(asked, { bought: true, purseId: 'purse-1' })).toEqual({ table: 'purses', id: 'purse-1' });
    expect(payForService.wrote!(asked, { bought: true, purseId: null })).toBeNull();
  });
});

describe('the log of a service', () => {
  const registry = createAppRegistry();
  const names = {
    me: 'sam', people: new Map([['sam', 'Sam']]), characters: new Map([['wren', 'Wren']]), companies: new Map(), fields: new Map(), packs: new Map(), items: new Map(), eventTypes: new Map([['paid', 'service.pay']]),
  } as unknown as LogNames;
  const line = (type: string, more: Partial<LogEvent> = {}): string => {
    const main: LogEvent = {
      id: 'e', seq: 1, type, level: 'simple', actorUserId: 'sam', targetTable: 'purses', targetId: 'row', before: { coins: { heron: 4 } }, after: { coins: {} }, fiat: false, reason: null, revertsEventId: null, requestId: null,
      createdAt: '2026-12-29T12:00:00Z', ...more,
    };
    return describeEntry({ main, events: [main] }, names, registry);
  };
  // Purpose: a line says what was paid for, how many times, for whom and the sum, and still something with no record.
  it('says the service, its count and its sum, and its Undo', () => {
    const paid = (count: number) => ({ reason: JSON.stringify({ paid: { who: 'wren', name: 'A letter written', count, sum: { heron: 2 * count } } }) });
    expect(line('service.pay', paid(2))).toBe('You paid for A letter written ×2 for Wren (4 heron).');
    expect(line('service.pay', paid(1))).toBe('You paid for A letter written for Wren (2 heron).');
    expect(line('service.pay', { reason: 'words' })).toBe('You paid for a service for a character.');
    expect(line('event.undo', { revertsEventId: 'paid' })).toBe('You undid paying for a service.');
  });
});
