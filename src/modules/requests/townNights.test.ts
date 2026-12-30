// The nights of a room in a town, in the app (#2271): what the read of what is due becomes, what each answer to the night
// paid late becomes, and the words of the lines in the log. The nights themselves are in townDawn.scenario.ts and its two
// sisters. Invented names and coins.
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { describeEntry, type LogEvent, type LogNames } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import { loadNightsDue, payNight, readNightsDue } from './townNights.ts';

const asked = { buyer: { id: 'wren', campaignId: 'c', ownerUserId: 'sam' }, price: { heron: 1 } };
const user = { id: 'sam', roles: { c: 'player' as const } };
const answered = (data: unknown, error: { code: string; message: string; details?: string } | null) => {
  const sent: unknown[] = [];
  const db = { rpc: async (name: string, args: unknown) => (sent.push([name, args]), { data, error }) } as unknown as Db;
  return { sent, db };
};

describe('the nights due', () => {
  // Purpose: the notice gets who pays, for which room, how much and until when; anything that is no list is no notice.
  it('reads each night, and none from what is no list', () => {
    expect(readNightsDue([{ actor_id: 'wren', room_id: 'room-1', name: 'Reed bed', price: { heron: 1 }, dusk: 64800 }, 'words'])).toEqual([
      { actorId: 'wren', roomId: 'room-1', name: 'Reed bed', price: { heron: 1 }, dusk: 64800 },
    ]);
    for (const none of [null, undefined, 'words', {}]) expect(readNightsDue(none)).toEqual([]);
  });
  // Purpose: a read that failed is told apart from nothing due, so the notice isn't taken away by a lost connection.
  it('tells a failed read from nothing due, and asks as a player only when told to', async () => {
    const none = answered([], null);
    expect(await loadNightsDue(none.db, 'c')).toEqual([]);
    expect(await loadNightsDue(none.db, 'c', 'sam')).toEqual([]);
    expect(none.sent).toEqual([['town_nights_due', { campaign: 'c' }], ['town_nights_due', { campaign: 'c', as_player: 'sam' }]]);
    expect(await loadNightsDue(answered(null, { code: 'P0001', message: 'offline' }).db, 'c')).toBeNull();
  });
});

describe('the answer to a night paid late', () => {
  // Purpose: the sum the player read goes with the payment, and the toast's Undo is on the night's own row.
  it('sends the sum shown, and names the row that an Undo is on', async () => {
    const paid = answered('night-1', null);
    expect(await payNight.run(paid.db, user, asked)).toMatchObject({ ok: true, value: { bought: true, nightId: 'night-1' } });
    expect(paid.sent).toEqual([['pay_town_night', { campaign: 'c', actor: 'wren', seen_price: { heron: 1 } }]]);
    expect(payNight.wrote!(asked, { bought: true, nightId: 'night-1' })).toEqual({ table: 'town_nights', id: 'night-1' });
    expect(payNight.wrote!(asked, { bought: false, why: 'stock', message: 'Gone.' })).toBeNull();
  });
  // Purpose: too little coin, another sum and no night due are answers the notice can act on; any other stays an error.
  it.each([
    [{ code: 'GR427', message: 'Gone.' }, { bought: false, why: 'stock', message: 'Gone.' }],
    [{ code: 'GR426', message: 'Asked.', details: '{"price": {"heron": 2}}' }, { bought: false, why: 'price', price: { heron: 2 }, message: 'Asked.' }],
    [{ code: 'GR425', message: 'Short.', details: '{"missing": {"heron": 1}}' }, { bought: false, why: 'coins', missing: { heron: 1 }, message: 'Short.' }],
  ])('%j', async (error, value) => {
    expect(await payNight.run(answered(null, error).db, user, asked)).toEqual({ ok: true, value });
  });
  it('is an error for anything else', async () => {
    expect((await payNight.run(answered(null, { code: '42501', message: 'No.' }).db, user, asked)).ok).toBe(false);
  });
});

describe('the log of a night', () => {
  const registry = createAppRegistry();
  const names = {
    me: 'sam', people: new Map([['sam', 'Sam']]), characters: new Map([['wren', 'Wren'], ['moss', 'Moss']]), companies: new Map(), fields: new Map(), packs: new Map(), items: new Map(),
    eventTypes: new Map([['late', 'lodging.payNight']]),
  } as unknown as LogNames;
  const line = (type: string, before: LogEvent['before'], after: LogEvent['after'], reason: object | null, more: Partial<LogEvent> = {}): string => {
    const main: LogEvent = { id: 'e', seq: 1, type, level: 'simple', actorUserId: 'sam', targetTable: 'town_nights', targetId: 'row', before, after, fiat: false, reason: reason && JSON.stringify(reason), revertsEventId: null, requestId: null, createdAt: '2026-12-29T12:00:00Z', ...more };
    return describeEntry({ main, events: [main] }, names, registry);
  };
  // Purpose: each thing that a dawn or a dusk does has its own sentence, about the character and never "You": the clock did it.
  it.each([
    [{ what: 'paid', name: 'Reed bed', sum: { heron: 3 } }, 'Wren paid a night: Reed bed (3 heron).'],
    [{ what: 'due', name: 'Reed bed', sum: { heron: 3 } }, 'Wren could not pay a night: Reed bed (3 heron). It is due before dusk.'],
    [{ what: 'counted', name: 'Reed bed', sum: null }, 'Wren slept a night: Reed bed.'],
    [{ what: 'over', name: 'Reed bed', sum: null }, 'The nights that Wren paid for in advance are over: Reed bed.'],
    [{ what: 'lost', name: 'Reed bed', sum: null }, 'Wren lost a room with a night not paid: Reed bed.'],
    [{ who: 'moss', what: 'ended' }, 'The room that Moss shared is over.'],
  ])('%j', (night, sentence) => {
    expect(line('lodging.night', null, { what: night.what }, { night: { who: 'wren', ...night } })).toBe(sentence);
  });
  // Purpose: a line whose record can't be read still says something true.
  it('says little when the record can not be read', () => {
    expect(line('lodging.night', null, {}, null)).toBe('A character slept a night: a room.');
  });
  it('says the night paid late, and its Undo', () => {
    const told = { paid: { who: 'wren', name: 'Reed bed', count: 1, sum: { heron: 3 } } };
    expect(line('lodging.payNight', { what: 'due' }, { what: 'paidLate' }, told)).toBe('You paid the night due for Wren: Reed bed (3 heron).');
    expect(line('event.undo', { what: 'paidLate' }, { what: 'due' }, null, { revertsEventId: 'late' })).toBe('You undid paying the night due.');
  });
  // Purpose: the log says whose room was given up and why it matters: a night in it was not paid.
  it('says a room given up, and little when its record can not be read', () => {
    const told = { gaveUp: { who: 'wren', name: 'Reed bed' } };
    expect(line('lodging.giveUpRoom', { ended_by: null }, { ended_by: 'unpaid' }, told, { targetTable: 'town_rooms' })).toBe('You gave up a room for Wren, with a night not paid: Reed bed.');
    expect(line('lodging.giveUpRoom', { ended_by: null }, { ended_by: 'unpaid' }, null, { targetTable: 'town_rooms' })).toBe('You gave up a room for a character, with a night not paid: a room.');
  });
  it("says the GM's hours, and that they were taken away", () => {
    const hours = { settings: { dawnAndDusk: { dawn: 18000, dusk: 72000 } } };
    const said = (before: object, after: object) => line('time.setDawnAndDusk', before as never, after as never, null, { targetTable: 'campaigns' });
    expect(said({ settings: {} }, hours)).toBe('You set the hours of dawn and dusk.');
    expect(said(hours, { settings: {} })).toBe("You set dawn and dusk back to the setting's hours.");
  });
});
