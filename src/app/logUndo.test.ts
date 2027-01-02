// Whom the Log offers an Undo (#2152; Francis, 2026-12-30): only where the database accepts it. The database's own
// answers are checked in supabase/tests/commands.test.ts, which taps each Undo offered here. Purposes, in plain words:
//   1. A line whose Undo the database always refuses to this person offers them none.
//   2. The same line still offers its Undo to whom the database lets undo it.
//   3. An Undo that the database never undoes offers none, to nobody; one that it undoes keeps its own.
import { describe, expect, it } from 'vitest';
import type { LogEntry, LogEvent } from '../core/events.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { logOffersUndo } from './logUndo.ts';

type Values = Record<string, unknown> | null;
type Change = [table: string, before: Values, after: Values];

const kinds = createAppRegistry().undoKinds();

/** A line of the log that this person wrote, with its changes; the first is the line's main one. */
function line(by: 'gm' | 'player', type: string, ...changes: Change[]): LogEntry {
  const events = changes.map(
    ([targetTable, before, after], i): LogEvent => ({
      ...{ id: `e${i}`, seq: i + 1, type, level: 'simple', actorUserId: by, targetTable, targetId: `row-${i}`, before, after },
      ...{ fiat: false, reason: null, revertsEventId: type === 'event.undo' ? 'older' : null, requestId: 'r', createdAt: '2026-12-31T10:00:00Z' },
    }),
  );
  return { main: events[0]!, events };
}
const offered = (entry: LogEntry, to: 'gm' | 'player', retired = false) => logOffersUndo(entry, { gm: to === 'gm', userId: to, retired }, kinds);

const madeUndone = (table: string): Change => [table, { undone: false }, { undone: true }];
const REST: Change = ['character_rests', { called_at: null }, { called_at: 60 }];

describe("the Undo on a player's own line", () => {
  const onlyGm: [string, LogEntry][] = [
    ['an approved character removed', line('player', 'character.archive', ['actors', { status: 'active' }, { status: 'archived' }])],
    ['a first roll of charges', line('player', 'inventory.setCharges', ['inventory_lines', { charges_left: null }, { charges_left: 7 }])],
    ['the Undo of a forced march', line('player', 'event.undo', ['travel_groups', { forced: 1 }, { forced: 0 }])],
    ['the Undo of an activity', line('player', 'activity.undo', ['activity_runs', { undone: false }, { undone: true }])],
    ['a rest called for a group', line('player', 'rest.call', REST, REST)],
    ["the Undo of a group's answer to a rest", line('player', 'event.undo', REST, REST)],
    ['the Undo of a spell picked', line('player', 'event.undo', ['actors', { spell_book: ['glow', 'mist'] }, { spell_book: ['glow'] }])],
    ['the Undo of a spell list picked', line('player', 'event.undo', ['actors', { creation: { spellList: 'marsh-rites' } }, { creation: {} }])],
  ];
  // Purposes 1 and 2.
  it.each(onlyGm)('is offered to the GM alone: %s', (_what, entry) => {
    expect(offered(entry, 'player')).toBe(false);
    expect(offered(entry, 'gm')).toBe(true);
  });

  const onlyPlayer: [string, LogEntry][] = [
    ['a request to switch taken back', line('player', 'characterSwitch.takeBack', ['character_switches', { status: 'waiting' }, { status: 'takenBack' }])],
    ['a vote called', line('player', 'sceneVote.call', ['scene_votes', null, { undone: false }])],
    ['a picture put away', line('player', 'picture.putAway', ['picture_put_aways', null, { undone: false }])],
    ['a message sent', line('player', 'message.send', ['messages', null, { undone: false }])],
    ['a notice put away', line('player', 'notice.putAway', ['player_marks', null, { undone: false }])],
    ['the Undo of a notice put away', line('player', 'event.undo', madeUndone('player_marks'))],
  ];
  // Purposes 1 and 2.
  it.each(onlyPlayer)('is offered to the player alone: %s', (_what, entry) => {
    expect(offered(entry, 'player')).toBe(true);
    expect(offered(entry, 'gm')).toBe(false);
  });

  // Purpose 2: beside each refused line, the one like it that the database accepts.
  it.each<[string, LogEntry]>([
    ['charges set again', line('player', 'inventory.setCharges', ['inventory_lines', { charges_left: 7 }, { charges_left: 6 }])],
    ['a forced march', line('player', 'travel.forceMarch', ['travel_groups', { forced: 0 }, { forced: 1 }], ['scene_suggestions', { ended_at: null }, { ended_at: 'now' }])],
    ['a rest called for their one character', line('player', 'rest.call', REST)],
    ['a patron picked in play, with the garb it made (#2681)', line('player', 'character.pickPatron', ['actors', { creation: {} }, { creation: { patron: { id: 'circle-ombrey' } } }], ['inventory_lines', null, { name: 'Dusk hood' }])],
    ['a spell picked', line('player', 'character.pickOwed', ['actors', { spell_book: ['glow'] }, { spell_book: ['glow', 'mist'] }])],
    ['the Undo of another part of the creation record', line('player', 'event.undo', ['actors', { creation: { spellList: 'marsh-rites', motto: 'x' } }, { creation: { spellList: 'marsh-rites' } }])],
  ])('is offered to both: %s', (_what, entry) => {
    expect(offered(entry, 'player')).toBe(true);
    expect(offered(entry, 'gm')).toBe(true);
  });
});

describe('the Undo that nobody is offered', () => {
  // Purpose 1.
  it.each<[string, Change]>([
    ['company.answer', ['company_invitations', { status: 'open' }, { status: 'accepted' }]],
    ['company.cancel', ['company_invitations', { status: 'open' }, { status: 'cancelled' }]],
    ['message.read', ['messages', { read_at: null }, { read_at: 'now' }]],
    ['character.undoPickPatron', ['actors', { creation: { patron: { id: 'circle-ombrey' } } }, { creation: {} }]],
  ])('%s', (type, change) => {
    for (const by of ['gm', 'player'] as const) expect(offered(line(by, type, change), by)).toBe(false);
  });

  // Purpose 3.
  it.each<[string, Change]>([
    ['a place made', madeUndone('places')],
    ['a session started', madeUndone('sessions')],
    ['a message sent', madeUndone('messages')],
    ['a death', ['actors', { status: 'dead' }, { status: 'active' }]],
    ['coin spent', ['purses', { coins: { reed: 2 } }, { coins: { reed: 5 } }]],
    ['a night in a town paid', ['town_nights', { what: 'paidLate' }, { what: 'due' }]],
    ['a day of living paid', ['lifestyle_days', { what: 'paidLate' }, { what: 'due' }]],
    ['a healing after a night in a town', ['town_rest_gains', { used: true }, { used: false }]],
    ['an answer about a room left behind', madeUndone('town_leavings')],
    ['an item collected from a service', ['town_left_items', { ended_by: 'collected' }, { ended_by: null }]],
    ["a service's answer", ['town_left_answers', { answer: 'It rings.' }, { answer: '' }]],
  ])('the Undo of the Undo of %s', (_what, change) => {
    expect(offered(line('gm', 'event.undo', change), 'gm')).toBe(false);
  });

  // Purpose 3: one change that stays undone holds the whole line, since the database undoes a line whole or not at all.
  it('the Undo of the Undo of a healing in a town, whose line holds the hit points too', () => {
    const healed = line('gm', 'event.undo', ['actors', { hp_current: 4 }, { hp_current: 1 }], ['town_rest_gains', { used: true }, { used: false }]);
    expect(offered(healed, 'gm')).toBe(false);
  });

  // Purpose 1: the app refuses every change of a retired campaign.
  it('any line of a retired campaign', () => {
    const renamed = line('gm', 'place.edit', ['places', { name: 'Fen Gate' }, { name: 'Reed Gate' }]);
    expect(offered(renamed, 'gm')).toBe(true);
    expect(offered(renamed, 'gm', true)).toBe(false);
  });

  // Purpose 3: a check's result comes back, and so does an old value of a place. A step of the clock that crossed a dawn
  // keeps its nights in lines of their own.
  it.each<[string, Change]>([
    ['a step of the clock', ['campaign_clocks', { seconds: 90_000 }, { seconds: 3_600 }]],
    ['a check recorded', madeUndone('check_results')],
    ["a place's new name", ['places', { name: 'Fen Gate' }, { name: 'Reed Gate' }]],
    ['a campaign brought back', ['campaigns', { retired_at: null }, { retired_at: 'then' }]],
  ])('but it is offered on the Undo of %s', (_what, change) => {
    expect(offered(line('gm', 'event.undo', change), 'gm')).toBe(true);
  });
});
