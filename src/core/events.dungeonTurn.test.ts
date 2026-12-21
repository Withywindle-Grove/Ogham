// The dungeon turn's log lines (DT-A, #944; docs/specs/dungeon-turn.md, DT1 to DT4). The Player Actions, Next turn's
// line and the familiar mark moved to the module with their cases (src/modules/expedition/dungeonTurnLog.test.ts; LW6,
// #1521). Invented names ("Wenna", "The strongroom door", "11. The Bolt Hole").
//   Purpose: each command's line still in core says what changed in plain words from the event alone: a hidden way
//   shown and hidden again, a door's new state; and each made row's Undo reads as an undo of that thing, never
//   "something".
import { describe, expect, it } from 'vitest';
import { describeEntry, groupEntries, type LogEvent, type LogNames } from './events.ts';

const names: LogNames = {
  me: 'user-gm',
  people: new Map([['user-gm', 'Fen'], ['user-ana', 'Ana']]),
  characters: new Map([['actor-wenna', 'Wenna']]),
  companies: new Map(),
  fields: new Map(),
  packs: new Map(),
  items: new Map(),
  places: new Map(),
};

let seq = 0;
function event(type: string, table: string, before: Record<string, unknown> | null, after: Record<string, unknown> | null, extra: Partial<LogEvent> = {}): LogEvent {
  seq += 1;
  return {
    id: `event-${seq}`,
    seq,
    type,
    level: 'simple',
    actorUserId: 'user-ana',
    targetTable: table,
    targetId: `row-${seq}`,
    before,
    after,
    fiat: false,
    reason: null,
    revertsEventId: null,
    requestId: `request-${seq}`,
    createdAt: '2026-12-11T18:30:00Z',
    ...extra,
  };
}
const say = (events: LogEvent[]) => describeEntry(groupEntries(events)[0]!, names);

describe("the GM's dungeon lines (DT3, DT4)", () => {
  const gm = { actorUserId: 'user-gm' };

  it('a hidden way shown, by where it leads, and hidden again', () => {
    expect(say([event('way.reveal', 'way_reveals', null, { route_entry_id: 'bolt-way', label: '11. The Bolt Hole', shown: true }, gm)])).toBe('You showed players the way to 11. The Bolt Hole.');
    expect(say([event('way.reveal', 'way_reveals', { shown: true }, { shown: false }, gm)])).toBe('You hid a hidden way from players again.');
  });

  it("a door's new state, by the door's name on its first change", () => {
    expect(say([event('door.setState', 'door_states', null, { route_entry_id: 'strongroom-door', label: 'The strongroom door', state: 'open' }, gm)])).toBe('You set The strongroom door to open.');
    expect(say([event('door.setState', 'door_states', { state: 'open' }, { state: 'spiked' }, gm)])).toBe('You set a door to spiked.');
  });

  it("each made row's Undo names what it undid", () => {
    const undo = (table: string) => say([event('event.undo', table, { undone: false }, { undone: true }, { ...gm, revertsEventId: 'event-0' })]);
    expect(undo('turn_actions')).toBe('You undid a change to a choice for the turn.');
    expect(undo('turn_states')).toBe('You undid a change to the turn’s familiar ground mark.');
    expect(undo('way_reveals')).toBe('You undid a change to a hidden way.');
    expect(undo('door_states')).toBe('You undid a change to a door.');
  });
});

