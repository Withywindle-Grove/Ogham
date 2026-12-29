// The ways of living in a town, in the app (#2275): what the reads become, what each answer to a pick and to a day paid late
// becomes, and the words of the lines in the log. The rules are in townLifestyle.scenario.ts and its two sisters. Invented
// names and coins.
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { describeEntry, type LogEvent, type LogNames } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import { loadDaysDue, loadGmLifestyles, loadLifestyles, payDay, pickLifestyle, readDaysDue, readGmLifestyles, readOpenLifestyles } from './townLifestyle.ts';

const buyer = { id: 'wren', campaignId: 'c', ownerUserId: 'sam' };
const user = { id: 'sam', roles: { c: 'player' as const } };
const answered = (data: unknown, error: { code: string; message: string; details?: string } | null = null) => {
  const sent: unknown[] = [];
  const db = { rpc: async (name: string, args: unknown) => (sent.push([name, args]), { data, error }) } as unknown as Db;
  return { sent, db };
};
const MODEST = { ref: 'modest', name: 'Modest', note: 'A bowl.', price: { heron: 1 }, printed: '' };
const failed = { code: 'P0001', message: 'offline' };

describe('the reads', () => {
  // Purpose: a player's read, the GM's and what is due keep every field; what is no read is none in play, or nothing due.
  it('keep each field', () => {
    expect(readOpenLifestyles({ ways: [MODEST, { ...MODEST, price: null, printed: '–' }], mine: 'modest' })).toEqual({ ways: [MODEST, { ...MODEST, price: null, printed: '–' }], mine: 'modest' });
    expect(readOpenLifestyles({ ways: [MODEST], mine: null })!.mine).toBeNull();
    expect(readGmLifestyles({ ways: [MODEST], living: [{ actor_id: 'wren', ref: 'modest' }] })).toEqual({ ways: [MODEST], living: [{ actorId: 'wren', ref: 'modest' }] });
    const due = { actor_id: 'wren', day_id: 'day-1', name: 'Modest', price: { heron: 1 }, dusk: 64800, room: null };
    expect(readDaysDue([due, { ...due, room: 'Reed bed' }]).map((d) => [d.actorId, d.dayId, d.name, d.price, d.dusk, d.room])).toEqual([['wren', 'day-1', 'Modest', { heron: 1 }, 64800, null], ['wren', 'day-1', 'Modest', { heron: 1 }, 64800, 'Reed bed']]);
    for (const none of [null, undefined, 'words']) expect([readOpenLifestyles(none), readGmLifestyles(none), readDaysDue(none)]).toEqual([null, null, []]);
  });
  // Purpose: a read that failed is told apart from no way in play, so a lost connection never reads as the switch being off.
  it('tell a failed read from none in play, and ask as a player only when told to', async () => {
    const none = answered(null);
    expect([await loadLifestyles(none.db, { campaignId: 'c', who: 'wren' }), await loadLifestyles(none.db, { campaignId: 'c', who: 'wren' }, 'sam'), await loadGmLifestyles(none.db, 'c')]).toEqual([{ living: null }, { living: null }, { living: null }]);
    expect(await loadDaysDue(none.db, 'c', 'sam')).toEqual([]);
    expect(none.sent).toEqual([
      ['lifestyles_for_players', { campaign: 'c', who: 'wren' }], ['lifestyles_for_players', { campaign: 'c', who: 'wren', as_player: 'sam' }], ['lifestyles_for_gm', { campaign: 'c' }], ['lifestyle_days_due', { campaign: 'c', as_player: 'sam' }],
    ]);
    const { db } = answered(null, failed);
    expect([await loadLifestyles(db, { campaignId: 'c', who: 'wren' }), await loadGmLifestyles(db, 'c'), await loadDaysDue(db, 'c')]).toEqual([null, null, null]);
  });
});

describe('a pick', () => {
  // Purpose: the toast's Undo is on the new pick's own row; a pick that changed nothing has none.
  it('names the row that an Undo is on, and none when they lived so already', async () => {
    const picked = answered('pick-1');
    expect(await pickLifestyle.run(picked.db, user, { buyer, ref: 'modest' })).toMatchObject({ ok: true, value: { picked: true, pickId: 'pick-1' } });
    expect(picked.sent).toEqual([['pick_lifestyle', { campaign: 'c', actor: 'wren', way: 'modest' }]]);
    expect(pickLifestyle.wrote!({ buyer, ref: 'modest' }, { picked: true, pickId: 'pick-1' })).toEqual({ table: 'lifestyle_picks', id: 'pick-1' });
    for (const done of [{ picked: true as const, pickId: null }, { picked: false as const, message: 'Gone.' }]) expect(pickLifestyle.wrote!({ buyer, ref: 'modest' }, done)).toBeNull();
  });
  // Purpose: a way switched off since the pop-up opened is an answer to show; any other fault stays an error.
  it('answers a way that is gone, and leaves any other fault an error', async () => {
    expect(await pickLifestyle.run(answered(null, { code: 'GR427', message: 'Gone.' }).db, user, { buyer, ref: 'modest' })).toMatchObject({ ok: true, value: { picked: false, message: 'Gone.' } });
    expect((await pickLifestyle.run(answered(null, failed).db, user, { buyer, ref: 'modest' })).ok).toBe(false);
  });
});

describe('a day paid late', () => {
  const asked = { buyer, price: { heron: 1 } };
  // Purpose: the sum the player read goes with the payment, and the toast's Undo is on the day's own row.
  it('sends the sum shown, and names the row that an Undo is on', async () => {
    const paid = answered('day-1');
    expect(await payDay.run(paid.db, user, asked)).toMatchObject({ ok: true, value: { bought: true, dayId: 'day-1' } });
    expect(paid.sent).toEqual([['pay_lifestyle_day', { campaign: 'c', actor: 'wren', seen_price: { heron: 1 } }]]);
    expect(payDay.wrote!(asked, { bought: true, dayId: 'day-1' })).toEqual({ table: 'lifestyle_days', id: 'day-1' });
    expect(payDay.wrote!(asked, { bought: false, why: 'stock', message: 'Gone.' })).toBeNull();
  });
  // Purpose: too little coin is an answer the notice can act on; any other fault stays an error.
  it('answers too little coin, and leaves any other fault an error', async () => {
    expect(await payDay.run(answered(null, { code: 'GR425', message: 'Short.', details: '{"missing": {"heron": 1}}' }).db, user, asked)).toMatchObject({ ok: true, value: { bought: false, why: 'coins', missing: { heron: 1 } } });
    expect((await payDay.run(answered(null, failed).db, user, asked)).ok).toBe(false);
  });
});

describe('the lines of the log', () => {
  const registry = createAppRegistry();
  const names = {
    me: 'sam', people: new Map([['sam', 'Sam']]), characters: new Map([['wren', 'Wren']]), companies: new Map(), fields: new Map(), packs: new Map(), items: new Map(),
    eventTypes: new Map([['late', 'lifestyle.payDay'], ['picked', 'lifestyle.pick']]),
  } as unknown as LogNames;
  const line = (type: string, reason: object | null, revertsEventId: string | null = null): string => {
    const main: LogEvent = { id: 'e', seq: 1, type, level: 'simple', actorUserId: 'sam', targetTable: 'lifestyle_days', targetId: 'row', before: null, after: {}, fiat: false, reason: reason && JSON.stringify(reason), revertsEventId, requestId: null, createdAt: '2026-12-29T12:00:00Z' };
    return describeEntry({ main, events: [main] }, names, registry);
  };
  // Purpose: a dawn's line says who, the way and the sum, never "You": the clock did it; a day not paid says until when.
  it.each([
    ['paid', { heron: 2 }, 'Wren paid a day of living: Modest (2 heron).'],
    ['due', { heron: 2 }, 'Wren could not pay a day of living: Modest (2 heron). It is due before dusk.'],
    ['free', null, 'Wren lived a day: Modest.'],
  ])('%s', (what, sum, sentence) => {
    expect(line('lifestyle.day', { day: { who: 'wren', name: 'Modest', what, sum } })).toBe(sentence);
  });
  // Purpose: a line whose record can't be read still says something true.
  it('say little when the record can not be read', () => {
    expect(line('lifestyle.day', null)).toBe('A character lived a day: a way of living.');
  });
  // Purpose: the Undo of a pick and of a payment say which of the two went back.
  it('say each Undo', () => {
    expect([line('event.undo', null, 'picked'), line('event.undo', null, 'late')]).toEqual(['You undid choosing a way of living.', 'You undid paying a day of living.']);
  });
});
