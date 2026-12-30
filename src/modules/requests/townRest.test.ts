// A rest in a town, in the app (#2273): what the reads become, what each answer becomes, and the words of the lines that the
// clock writes. The rests themselves are in townRest.scenario.ts and its two sisters. Invented names.
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { describeEntry, type LogEvent, type LogNames } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import { endRest, loadGmRests, loadRest, readGmRests, readOpenRest, restHere, setRestEnd } from './townRest.ts';

const user = { id: 'sam', roles: { c: 'player' as const } };
const guest = { id: 'wren', campaignId: 'c', ownerUserId: 'sam' };
const answered = (data: unknown, error: { code: string; message: string } | null) => {
  const sent: unknown[] = [];
  const db = { rpc: async (name: string, args: unknown) => (sent.push([name, args]), { data, error }) } as unknown as Db;
  return { sent, db };
};

describe('the reads', () => {
  // Purpose: the pop-up gets the rest under way, or when a sleep and a full day would end; one who is in no town gets nothing.
  it('read a rest, what can be chosen, and none', () => {
    expect(readOpenRest({ mine: { id: 'rest-1', kind: 'day', began: 10, ends: 90 }, sleep: null, day: null })).toEqual({ mine: { id: 'rest-1', kind: 'day', began: 10, ends: 90 }, sleepEnds: null, fullDay: null });
    expect(readOpenRest({ mine: null, sleep: 50, day: { ends: 90, text: 'Lie still.' } })).toEqual({ mine: null, sleepEnds: 50, fullDay: { ends: 90, text: 'Lie still.' } });
    expect(readOpenRest(null)).toBeNull();
    expect(readGmRests([{ id: 'rest-1', actor_id: 'wren', town_id: 'market', kind: 'sleep', began: 10, ends: 50 }, 'words'])).toEqual([{ id: 'rest-1', actorId: 'wren', townId: 'market', kind: 'sleep', began: 10, ends: 50 }]);
    expect(readGmRests(null)).toEqual([]);
  });
  // Purpose: a read that failed is told apart from no rest, so a lost connection doesn't take the tile away.
  it('tell a failed read from no rest', async () => {
    const none = answered(null, null);
    expect(await loadRest(none.db, { campaignId: 'c', who: 'wren' }, 'sam')).toEqual({ rest: null });
    expect(none.sent).toEqual([['town_rest_for_players', { campaign: 'c', who: 'wren', as_player: 'sam' }]]);
    const failed = answered(null, { code: 'P0001', message: 'offline' });
    expect([await loadRest(failed.db, { campaignId: 'c', who: 'wren' }), await loadGmRests(failed.db, 'c')]).toEqual([null, null]);
  });
});

describe('the answers', () => {
  // Purpose: the toast's Undo is on the rest's own row, for each of the three commands, and on nothing when nothing changed.
  it('name the row that an Undo is on', async () => {
    const db = answered('rest-1', null);
    const done = { done: true as const, restId: 'rest-1' };
    expect(await restHere.run(db.db, user, { guest, kind: 'day' })).toEqual({ ok: true, value: done });
    expect(await setRestEnd.run(db.db, user, { campaignId: 'c', restId: 'rest-1', ends: 90 })).toEqual({ ok: true, value: done });
    expect(await endRest.run(db.db, user, { campaignId: 'c', restId: 'rest-1' })).toEqual({ ok: true, value: done });
    expect(db.sent).toEqual([['rest_in_town', { campaign: 'c', actor: 'wren', how: 'day' }], ['set_town_rest_end', { campaign: 'c', rest: 'rest-1', ends: 90 }], ['end_town_rest', { campaign: 'c', rest: 'rest-1' }]]);
    expect(restHere.wrote!({ guest, kind: 'day' }, done)).toEqual({ table: 'town_rests', id: 'rest-1' });
    expect(restHere.wrote!({ guest, kind: 'day' }, { done: false, message: 'Gone.' })).toBeNull();
  });
  // Purpose: what is not possible now is an answer the pop-up can show; any other failure stays an error.
  it('give a refusal in words, and keep an error an error', async () => {
    expect(await restHere.run(answered(null, { code: 'GR427', message: 'Wren is resting already. Nothing changed.' }).db, user, { guest, kind: 'day' })).toEqual({ ok: true, value: { done: false, message: 'Wren is resting already. Nothing changed.' } });
    expect((await restHere.run(answered(null, { code: 'P0001', message: 'offline' }).db, user, { guest, kind: 'day' })).ok).toBe(false);
  });
});

describe('the lines that the clock writes', () => {
  // Purpose: a night, a full day, a rest that ended with nothing and one who left each have a sentence of their own, and a character nobody can name has one too.
  it.each([
    ['night', 'Wren slept a night in the town.'],
    ['day', 'Wren finished a full day of rest.'],
    ['over', 'Wren rests no longer.'],
    ['left', 'Wren left the town and rests no longer.'],
  ])('%s', (what, sentence) => {
    const names = {
      me: 'sam', people: new Map([['sam', 'Sam']]), characters: new Map([['wren', 'Wren']]), companies: new Map(), fields: new Map(), packs: new Map(), items: new Map(), eventTypes: new Map(),
    } as unknown as LogNames;
    const say = (who: string) => {
      const main: LogEvent = { id: 'e', seq: 1, type: 'town.restNight', level: 'simple', actorUserId: 'sam', targetTable: 'town_rest_gains', targetId: 'gain-1', before: null, after: {}, fiat: false, reason: JSON.stringify({ rest: { who, what } }), revertsEventId: null, requestId: null, createdAt: '2026-12-30T12:00:00Z' };
      return describeEntry({ main, events: [main] }, names, createAppRegistry());
    };
    expect([say('wren'), say('nobody')]).toEqual([sentence, sentence.replace('Wren', 'A character')]);
  });
});
