// Items at a service of a town, in the app (#2265): what the three reads become, what each answer of the database becomes,
// the row each command answers, and the words of its lines in the log. The steps themselves are in townLeft.scenario.ts and
// its two sisters. Invented names and coins.
import { describe, expect, it } from 'vitest';
import type { LogEvent, LogNames } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import { collectLeftItem, leaveItem, loadGmLeftItems, loadLeftAnswers, loadLeftItems, readGmLeftItems, readLeftItems, refuseLeftItem, setReady, type LeaveAsk } from './townLeftItems.ts';

const asked: LeaveAsk = { buyer: { id: 'wren', campaignId: 'c', ownerUserId: 'sam' }, key: 'place:quill-house', ref: 'service:scribe:mend', price: { heron: 2 }, line: { id: 'map', version: 4 } };
const item = { id: 'left-1', campaignId: 'c', ownerUserId: 'sam' };
const sam = { id: 'sam', roles: { c: 'player' as const } };
const gm = { id: 'gm', roles: { c: 'gm' as const } };
/** A database that answers every function with this, and keeps what it was asked. */
const answering = (data: unknown, error: { code?: string; message: string } | null = null) => {
  const calls: unknown[] = [];
  return { calls, db: { rpc: async (name: string, args: unknown) => (calls.push([name, args]), { data, error }) } as unknown as Db };
};

describe('what the reads send', () => {
  // Purpose: none is none, and a part that is missing reads as nothing rather than breaking the notice: no ready day, no answer.
  it('reads none, and items with parts missing', () => {
    for (const read of [readLeftItems, readGmLeftItems]) for (const none of [null, undefined, 'words', {}]) expect(read(none)).toEqual([]);
    const empty = { id: '', key: '', ref: '', service: '', item: '', readyAt: null, ready: false };
    expect(readLeftItems([{}, 'words'])).toEqual([{ ...empty, here: false, answer: null }]);
    expect(readGmLeftItems([{ left_seconds: 5 }])).toEqual([{ ...empty, actorId: '', townId: '', note: '', price: {}, trueName: null, entry: null, lineId: '', leftSeconds: 5, readyDays: null, answer: '' }]);
  });
  // Purpose: an answer of '' (the GM wrote none) is not the same as no answer yet; an entry needs its pack too.
  it('keeps an empty answer apart from none, and an entry only with its pack', () => {
    expect(readLeftItems([{ ready: true, ready_at: 0, answer: '' }])[0]).toMatchObject({ ready: true, readyAt: 0, answer: '' });
    expect(readGmLeftItems([{ pack: 'p', entry: 'map', ready_days: 0 }, { entry: 'map' }]).map((row) => [row.entry, row.readyDays])).toEqual([[{ packId: 'p', id: 'map' }, 0], [null, null]]);
  });
  // Purpose: a read that failed says so with null, never with "nothing waits"; the GM's view as a player says whose.
  it('says null for a failed read, and passes on whose view it is', async () => {
    const down = answering(null, { message: 'down' });
    expect([await loadLeftItems(down.db, { campaignId: 'c', who: 'wren' }), await loadGmLeftItems(down.db, 'c'), await loadLeftAnswers(down.db, 'c')]).toEqual([null, null, null]);
    const up = answering([]);
    await loadLeftItems(up.db, { campaignId: 'c', who: 'wren' }, 'sam');
    await loadLeftAnswers(up.db, 'c', 'sam');
    expect(up.calls).toEqual([['left_items_for_players', { campaign: 'c', who: 'wren', as_player: 'sam' }], ['left_item_answers', { campaign: 'c', as_player: 'sam' }]]);
  });
});

describe('the commands', () => {
  // Purpose: the database gets the price and the line as the player saw them; a refusal in words is an answer, any other an error.
  it('leaves an item with what the player saw, and says why it was refused', async () => {
    const { calls, db } = answering('left-1');
    expect(await leaveItem.run(db, sam, asked)).toEqual({ ok: true, value: { bought: true, leftId: 'left-1' } });
    expect(calls).toEqual([['leave_at_town_service', { campaign: 'c', actor: 'wren', entry_key: 'place:quill-house', ref: 'service:scribe:mend', line: 'map', seen_price: { heron: 2 }, seen_version: 4 }]]);
    expect((await leaveItem.run(answering(null, { code: '40001', message: 'could not serialize' }).db, sam, asked)).ok).toBe(false);
  });
  // Purpose: the GM alone sets the days, writes the answer and says Not available; a player leaves and collects their own.
  it('says who may', () => {
    const other = { id: 'kit', roles: { c: 'player' as const } };
    const may = (user: typeof sam | typeof gm) => [leaveItem.allowed(user, asked.buyer), collectLeftItem.allowed(user, item), setReady.allowed(user, item), refuseLeftItem.allowed(user, item)];
    expect([may(sam), may(other), may(gm)]).toEqual([[true, true, false, false], [false, false, false, false], [true, true, true, true]]);
  });
  // Purpose: Undo finds the step by the row the command answers; a refusal answers none, and no row tells the GM's words apart.
  it('answers its own row, and none for a refusal or for the GM’s days', () => {
    const row = { table: 'town_left_items', id: 'left-1' };
    expect([leaveItem.wrote!(asked, { bought: true, leftId: 'left-1' }), collectLeftItem.wrote!({ item }, 'map'), refuseLeftItem.wrote!({ item }, null)]).toEqual([row, row, row]);
    expect([leaveItem.wrote!(asked, { bought: false, why: 'coins', message: 'x' } as never), setReady.wrote]).toEqual([null, undefined]);
  });
});

describe('its words in the log', () => {
  const names: LogNames = { people: new Map([['sam', 'Sam'], ['gm', 'Mara']]), characters: new Map([['wren', 'Wren']]) } as unknown as LogNames;
  const line = (type: string, targetTable: string, after: Record<string, unknown> | null, reason: object | null, actorUserId = 'gm'): LogEvent =>
    ({ id: '1', seq: 1, type, actorUserId, targetTable, targetId: 'left-1', before: null, after, reason: reason && JSON.stringify(reason), undone: false, at: '2026-12-29T10:00:00Z', audience: 'owner' }) as unknown as LogEvent;
  const told = { left: { who: 'wren', item: 'Torn map', service: 'A page mended' } };

  // Purpose: each sentence of the GM's one command says what changed and nothing that did not: the day, the words, or both.
  it.each([
    [[line('service.setReady', 'town_left_items', { ready_days: 1 }, told)], 'set 1 day for Torn map at a service'],
    [[line('service.setReady', 'town_left_items', { ready_days: null }, told)], 'took the ready day off Torn map at a service'],
    [[line('service.setReady', 'town_left_answers', { answer: 'words' }, told)], 'wrote the answer for Torn map at a service'],
    [[line('service.setReady', 'town_left_answers', { answer: '' }, told)], 'took the answer away for Torn map at a service'],
    [[line('service.setReady', 'town_left_items', { ready_days: 3 }, told), line('service.setReady', 'town_left_answers', { answer: '' }, told)], 'set 3 days for Torn map at a service, and took the answer away'],
  ])('setReady, case %#', (events, words) => {
    const said = setReady.describe!({ events } as never, { by: (what: string) => what, names, named: () => 'Wren' } as never);
    expect(said).toBe(words);
  });
  // Purpose: lines whose record is missing (an older one, or one this person reads in part) still make a sentence.
  it.each([[leaveItem, 'left an item at a service for Wren: a service'], [refuseLeftItem, 'gave an item back to Wren: a service is not available'], [collectLeftItem, 'collected an item for Wren: a service']] as const)('a line with no record, %#', (command, words) => {
    const said = (command as typeof collectLeftItem).describe!({ events: [line(command.name, 'town_left_items', null, null)] } as never, { by: (what: string) => what, names, named: () => 'Wren' } as never);
    expect(said).toBe(words);
  });
});
