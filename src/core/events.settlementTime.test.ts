// A character's time in a settlement: its log lines (STL9, #1146; docs/specs/town-settlement.md SM4; ts-12, ts-26).
// Invented names ("Wenna", "the Reed Market").
//   Purpose: each line says what the character did in story words, the character its subject and the part of the day
//   named, never "block"; a second visit reads as asked of the GM; the GM's Yes names the visit, the No names no one.
import { describe, expect, it } from 'vitest';
import { describeEntry, groupEntries, type LogEvent, type LogNames } from './events.ts';

const names: LogNames = {
  me: 'user-ana',
  people: new Map([['user-fen', 'Fen'], ['user-ana', 'Ana']]),
  characters: new Map([['actor-wenna', 'Wenna']]),
  companies: new Map(),
  fields: new Map(),
  packs: new Map(),
  items: new Map(),
  places: new Map(),
};

let seq = 0;
function event(type: string, table: string, before: Record<string, unknown> | null, after: Record<string, unknown> | null, actorUserId = 'user-ana'): LogEvent {
  seq += 1;
  return {
    id: `event-${seq}`, seq, type, level: 'simple', actorUserId, targetTable: table, targetId: `row-${seq}`, before, after, fiat: false, reason: null,
    revertsEventId: null, requestId: 'request-1', createdAt: '2026-12-12T18:30:00Z',
  };
}
const line = (...events: LogEvent[]) => describeEntry(groupEntries(events)[0]!, names);
const time = (after: Record<string, unknown>) => event('settlement.act', 'character_time', null, { actor_id: 'actor-wenna', part_name: 'dusk', ...after });

describe("a character's time, in the log", () => {
  it('says a custom action, a pass and a rest in story words', () => {
    expect(line(time({ kind: 'custom', words: 'Mends the eel nets' }))).toBe('Wenna spends dusk: “Mends the eel nets”.');
    expect(line(time({ kind: 'pass' }))).toBe('Wenna lets dusk pass.');
    expect(line(time({ kind: 'rest', spot_name: 'the Eel and Lantern' }))).toBe('Wenna rests through dusk at the Eel and Lantern.');
  });

  it('says a second visit as asked of the GM, with its part and place', () => {
    const asked = event('settlement.act', 'requests', null, {
      actor_id: 'actor-wenna', kind: 'askGm', text: 'Second visit at dusk: the Reed Market',
      prompt: { settlementVisit: { spotName: 'the Reed Market', partName: 'dusk' } },
    });
    expect(line(asked)).toBe('You asked for a second visit for Wenna at dusk: the Reed Market.');
  });

  it("says the GM's No without naming anyone", () => {
    const no = event('settlement.answerVisit', 'requests', { status: 'waiting' }, { status: 'answered', answer: { kind: 'yesNo', yes: false, note: '' } }, 'user-fen');
    expect(line(no)).toBe('Fen said no to a second visit.');
  });

  it("an Undo of a character's time names what it undid", () => {
    // Purpose: the log's Undo line reads as an undo of that thing, never "something".
    const undo = { ...event('event.undo', 'character_time', { undone: false }, { undone: true }, 'user-fen'), revertsEventId: 'event-0' };
    expect(line(undo)).toBe('Fen undid a change to a character’s time.');
  });

  it('never says "block"', () => {
    const lines = [line(time({ kind: 'visit', spot_name: 'the Reed Market' })), line(time({ kind: 'pass' }))];
    expect(lines.join(' ')).not.toMatch(/block/i);
  });
});
