// An inn in a town, in the app (#2269): what the two reads become, what each answer of the database becomes, and the words
// of its lines in the log. The rooms and payments themselves are in townInn.scenario.ts and its two sisters. Invented
// names and coins.
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { describeEntry, type LogEvent, type LogNames } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import { buyAtInn, leaveRoom, loadGmInn, loadOpenInn, readGmInn, readOpenInn, shareRoom, takeRoom, type InnAsk } from './townInn.ts';

const asked: InnAsk = { buyer: { id: 'wren', campaignId: 'c', ownerUserId: 'sam' }, key: 'place:heron-rest', ref: 'item:reed-bed', price: { heron: 1 } };
const user = { id: 'sam', roles: { c: 'player' as const } };

describe('what an inn sends', () => {
  // Purpose: none is none, and a part that is missing reads as nothing rather than breaking the pop-up.
  it('reads none, and an inn with parts missing', () => {
    for (const read of [readOpenInn, readGmInn]) for (const none of [null, undefined, 'words', []]) expect(read(none)).toBeNull();
    expect(readOpenInn({ name: 'The Heron Rest' })).toEqual({ name: 'The Heron Rest', rooms: [], food: [], pay: [], mine: null, shared: null });
    expect(readGmInn({ sleepers: [{ actor_id: 'wren', pay: 'byDay' }] })).toEqual({ rooms: [], food: [], pay: [], sleepers: [{ id: '', actorId: 'wren', sharerIds: [], ref: '', name: '', pay: 'byDay', price: {}, nightsAhead: 0, nightsSlept: 0 }] });
  });
  // Purpose: an inn that could not be read is told apart from one that is not there.
  it('tells a failed read from no inn', async () => {
    const db = (error: object | null) => ({ rpc: async () => ({ data: null, error }) }) as unknown as Db;
    for (const load of [(d: Db) => loadOpenInn(d, { campaignId: 'c', who: 'wren', key: 'k' }), (d: Db) => loadGmInn(d, { campaignId: 'c', townId: 't', key: 'k' })]) {
      expect(await load(db(null))).toEqual({ inn: null });
      expect(await load(db({ message: 'offline' }))).toBeNull();
    }
  });
});

describe('a shared room', () => {
  const wren = asked.buyer;
  const ask = { payer: wren, roomId: 'room-1', sharerIds: ['ash'] };
  // Purpose: the one who shares gets the room, who pays and who else is there, and a room of an inn not named to them has no words.
  it('reads who shares the room, and the room that they share', () => {
    const read = readOpenInn({ mine: { id: 'room-1', here: true, pay: 'byDay', sharers: ['ash', 7] }, shared: { id: 'room-2', here: false, ref: null, name: null, payer: 'cy', sharers: ['moss'] } })!;
    expect([read.mine?.sharerIds, read.shared]).toEqual([['ash'], { id: 'room-2', here: false, ref: null, name: null, payerId: 'cy', sharerIds: ['moss'] }]);
  });
  // Purpose: the whole set goes in one request, a set that is so already has no Undo, and a refusal is an error with its words.
  it('sends the set, and names the row that an Undo is on', async () => {
    const sent: unknown[] = [];
    const db = (data: unknown, error: object | null) => ({ rpc: async (name: string, args: unknown) => (sent.push([name, args]), { data, error }) }) as unknown as Db;
    expect(await shareRoom.run(db('share-1', null), user, ask)).toMatchObject({ ok: true, value: 'share-1' });
    expect(await leaveRoom.run(db('share-1', null), user, { sharer: { ...wren, id: 'ash' }, roomId: 'room-1' })).toMatchObject({ ok: true, value: 'share-1' });
    expect(sent).toEqual([['share_town_room', { campaign: 'c', room: 'room-1', sharers: ['ash'] }], ['leave_town_room', { campaign: 'c', actor: 'ash', room: 'room-1' }]]);
    expect([shareRoom.wrote!(ask, 'share-1'), shareRoom.wrote!(ask, null)]).toEqual([{ table: 'town_room_shares', id: 'share-1' }, null]);
    const none = { code: 'P0001', message: "There aren't enough beds in that room: it has 2." };
    expect(await shareRoom.run(db(null, none), user, ask)).toMatchObject({ ok: false, message: none.message });
    expect((await leaveRoom.run(db(null, none), user, { sharer: wren, roomId: 'room-1' })).ok).toBe(false);
  });
});

describe('the answer to a room and to a meal', () => {
  const answered = (data: unknown, error: { code: string; message: string; details?: string } | null) => {
    const sent: unknown[] = [];
    const db = { rpc: async (_name: string, args: unknown) => (sent.push(args), { data, error }) } as unknown as Db;
    return { sent, db };
  };
  // Purpose: each refusal of its own is an answer the pop-up can act on, and any other stays an error.
  it.each([
    [{ code: 'GR427', message: 'Gone.' }, { bought: false, why: 'stock', message: 'Gone.' }],
    [{ code: 'GR426', message: 'Asked.', details: '{"price": null}' }, { bought: false, why: 'price', price: null, message: 'Asked.' }],
    [{ code: 'GR425', message: 'Short.', details: '{"missing": {"heron": 1}}' }, { bought: false, why: 'coins', missing: { heron: 1 }, message: 'Short.' }],
  ])('%j', async (error, value) => {
    expect(await takeRoom.run(answered(null, error).db, user, { ...asked, pay: 'byDay' })).toEqual({ ok: true, value });
    expect(await buyAtInn.run(answered(null, error).db, user, { ...asked, count: 1 })).toEqual({ ok: true, value });
  });
  it('is an error for anything else', async () => {
    const other = { code: 'P0001', message: "A room isn't paid that way here." };
    expect((await takeRoom.run(answered(null, other).db, user, { ...asked, pay: 'afterwards' })).ok).toBe(false);
    expect((await buyAtInn.run(answered(null, other).db, user, { ...asked, count: 1 })).ok).toBe(false);
  });
  // Purpose: only a room in advance sends a number of nights, and a meal of no price has nothing to undo.
  it('sends the nights in advance alone, and names the row that an Undo is on', async () => {
    const ahead = answered('room-1', null);
    expect(await takeRoom.run(ahead.db, user, { ...asked, pay: 'inAdvance', nights: 3 })).toMatchObject({ ok: true, value: { bought: true, roomId: 'room-1' } });
    expect(ahead.sent).toMatchObject([{ pay_way: 'inAdvance', nights: 3 }]);
    const byDay = answered('room-1', null);
    await takeRoom.run(byDay.db, user, { ...asked, pay: 'byDay' });
    expect(byDay.sent[0]).not.toHaveProperty('nights');
    expect(takeRoom.wrote!({ ...asked, pay: 'byDay' }, { bought: true, roomId: 'room-1' })).toEqual({ table: 'town_rooms', id: 'room-1' });
    expect(buyAtInn.wrote!({ ...asked, count: 1 }, { bought: true, purseId: 'purse-1' })).toEqual({ table: 'purses', id: 'purse-1' });
    expect(buyAtInn.wrote!({ ...asked, count: 1 }, { bought: true, purseId: null })).toBeNull();
  });
});

describe('the log of an inn', () => {
  const registry = createAppRegistry();
  const names = {
    me: 'sam', people: new Map([['sam', 'Sam']]), characters: new Map([['wren', 'Wren']]), companies: new Map(), fields: new Map(), packs: new Map(), items: new Map(),
    eventTypes: new Map([['room', 'lodging.takeRoom'], ['meal', 'lodging.buy']]),
  } as unknown as LogNames;
  const line = (type: string, table: string, before: LogEvent['before'], after: LogEvent['after'], more: Partial<LogEvent> = {}): string => {
    const main: LogEvent = { id: 'e', seq: 1, type, level: 'simple', actorUserId: 'sam', targetTable: table, targetId: 'row', before, after, fiat: false, reason: null, revertsEventId: null, requestId: null, createdAt: '2026-12-29T12:00:00Z', ...more };
    return describeEntry({ main, events: [main] }, names, registry);
  };
  const paid = (name: string, count: number, sum: Record<string, number>) => JSON.stringify({ paid: { who: 'wren', name, count, sum } });

  // Purpose: a room's line says who sleeps where, how it is paid, and the sum when coins went.
  it('says a room, each way to pay', () => {
    const room = (pay: string, nights: number, sum: Record<string, number>) => line('lodging.takeRoom', 'town_rooms', null, { actor_id: 'wren', name: 'Reed bed', pay, nights_ahead: nights }, { reason: paid('Reed bed', nights, sum) });
    expect(room('byDay', 0, { heron: 0 })).toBe('You took a room for Wren: Reed bed, to pay by the day.');
    expect(room('afterwards', 0, { heron: 0 })).toBe('You took a room for Wren: Reed bed, to pay afterwards.');
    expect(room('inAdvance', 1, { heron: 1 })).toBe('You took a room for Wren: Reed bed, 1 night in advance (1 heron).');
    expect(room('inAdvance', 3, { heron: 3 })).toBe('You took a room for Wren: Reed bed, 3 nights in advance (3 heron).');
  });
  // Purpose: a line whose record can't be read still says what its row says.
  it('says what the row says without that record', () => {
    expect(line('lodging.takeRoom', 'town_rooms', null, { actor_id: 'wren', name: 'Reed bed', pay: 'byDay' }, { reason: 'words' })).toBe('You took a room for Wren: Reed bed, to pay by the day.');
    expect(line('lodging.buy', 'purses', { coins: { heron: 2 } }, { coins: {} })).toBe('You bought something at an inn for a character.');
  });
  it('says a meal, its count and its sum', () => {
    expect(line('lodging.buy', 'purses', { coins: {} }, { coins: {} }, { reason: paid('Eel stew', 2, { heron: 4 }) })).toBe('You bought Eel stew ×2 for Wren (4 heron).');
  });
  // Purpose: who shares a room is said by name, from each line's own record: who joined, who was taken out, or both.
  it('says who shares a room, and who left it', () => {
    const own = { ...names, characters: new Map([['wren', 'Wren'], ['ash', 'Ash'], ['moss', 'Moss'], ['cy', 'Cy']]) };
    const said = (type: string, lines: [who: string, joined: boolean][]) => {
      const events = lines.map(([who, joined], i): LogEvent => ({
        id: `e${i}`, seq: i, type, level: 'simple', actorUserId: 'sam', targetTable: 'town_room_shares', targetId: who, before: joined ? null : { ended_by: null }, after: joined ? { actor_id: who } : { ended_by: 'out' },
        fiat: false, reason: JSON.stringify({ shared: { payer: 'wren', who } }), revertsEventId: null, requestId: 'r', createdAt: '2026-12-29T12:00:00Z',
      }));
      return describeEntry({ main: events[0]!, events }, own, registry);
    };
    expect(said('lodging.shareRoom', [['ash', true]])).toBe("You shared Wren's room with Ash.");
    expect(said('lodging.shareRoom', [['ash', true], ['cy', true], ['moss', true]])).toBe("You shared Wren's room with Ash, Cy and Moss.");
    expect(said('lodging.shareRoom', [['moss', false], ['ash', true]])).toBe("You shared Wren's room with Ash, and took Moss out of it.");
    expect(said('lodging.shareRoom', [['moss', false]])).toBe("You took Moss out of Wren's room.");
    expect(said('lodging.leaveRoom', [['ash', false]])).toBe("You ended Ash's stay in Wren's room.");
    expect(line('lodging.leaveRoom', 'town_room_shares', { ended_by: null }, { ended_by: 'left' })).toBe("You ended a character's stay in a character's room.");
  });
  // Purpose: each Undo has words of its own.
  it('says each Undo', () => {
    expect(line('event.undo', 'town_rooms', { undone: false }, { undone: true }, { revertsEventId: 'room' })).toBe('You undid taking a room.');
    expect(line('event.undo', 'purses', { coins: {} }, { coins: { heron: 4 } }, { revertsEventId: 'meal' })).toBe('You undid buying at an inn.');
  });
});
