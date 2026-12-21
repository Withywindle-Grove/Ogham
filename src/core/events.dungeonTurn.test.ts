// The dungeon turn's log lines (DT-A, #944; docs/specs/dungeon-turn.md, DT1 to DT4). The Player Actions, Next turn's
// line and the familiar mark moved to the module with their cases (src/modules/expedition/dungeonTurnLog.test.ts; LW6,
// #1521), and the hidden way and the door with theirs (LW7, #1522). Invented names ("Wenna").
//   Purpose: each made row's Undo, still worded in core, reads as an undo of that thing, never "something".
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

  it("each made row's Undo names what it undid", () => {
    const undo = (table: string) => say([event('event.undo', table, { undone: false }, { undone: true }, { ...gm, revertsEventId: 'event-0' })]);
    expect(undo('turn_actions')).toBe('You undid a change to a choice for the turn.');
    expect(undo('turn_states')).toBe('You undid a change to the turn’s familiar ground mark.');
    expect(undo('way_reveals')).toBe('You undid a change to a hidden way.');
    expect(undo('door_states')).toBe('You undid a change to a door.');
  });
});

