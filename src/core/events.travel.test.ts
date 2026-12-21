import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../app/commandRegistry.ts';
import { describeEntry, groupEntries, type LogEvent, type LogNames } from './events.ts';

// An answer to a request that moved the group's travel row, in plain words. Invented names only. Travel's own lines
// moved to the expedition module with their cases (src/modules/expedition/travelLog.test.ts; LW7, #1522). The
// answer's line moved to the requests module (LW11, #1526), so these read the app's registry, as the log does; the
// file moves beside the module at LW12 (a cloud thread cannot delete a test file).
const registry = createAppRegistry();
const names: LogNames = {
  me: 'user-sam',
  people: new Map([
    ['user-sam', 'Sam'],
    ['user-priya', 'Priya'],
  ]),
  characters: new Map(),
  companies: new Map(),
  fields: new Map(),
  packs: new Map(),
  items: new Map(),
  places: new Map(),
  placeNames: new Map([['place-landing', 'Moss Landing']]),
};

let seq = 0;
function event(type: string, targetTable: string, before: Record<string, unknown> | null, after: Record<string, unknown> | null, extra: Partial<LogEvent> = {}): LogEvent {
  seq += 1;
  return {
    id: `event-${seq}`,
    seq,
    type,
    level: 'simple',
    actorUserId: 'user-priya',
    targetTable,
    targetId: `row-${seq}`,
    before,
    after,
    fiat: false,
    reason: null,
    revertsEventId: null,
    requestId: `request-${seq}`,
    createdAt: '2026-11-03T18:30:00Z',
    ...extra,
  };
}
const travel = (type: string, before: Record<string, unknown> | null, after: Record<string, unknown>, extra: Partial<LogEvent> = {}) => event(type, 'travel_groups', before, after, extra);

describe('answering a request in the log', () => {
  const answer = (yes: boolean) => ({ kind: 'secretActivity', text: 'Scout ahead', actor_id: 'actor-reed', answer: { kind: 'yesNo', yes, turns: 0, note: '' } });
  const withNames = { ...names, characters: new Map([['actor-reed', 'Reed']]) };
  const sayNamed = (...events: LogEvent[]) => describeEntry(groupEntries(events)[0]!, withNames, registry);

  // Purpose: a Yes to a secret activity names the activity and the points it cost, from the travel row's change.
  it('a Yes to a secret activity reads the activity and its cost', () => {
    const req = event('request.answer', 'requests', { status: 'waiting' }, answer(true));
    const row = travel('request.answer', { group_number: 1, spent: 2 }, { group_number: 1, spent: 5 }, { requestId: req.requestId });
    expect(sayNamed(req, row)).toBe("Priya answered Reed Scout ahead: Yes, 3 points.");
  });

  // Purpose: a No names the activity and costs nothing.
  it('a No to a secret activity reads without a cost', () => {
    const req = event('request.answer', 'requests', { status: 'waiting' }, answer(false));
    expect(sayNamed(req)).toBe("Priya answered Reed Scout ahead: No.");
  });

  // Purpose: a plain describe answer keeps its old words (no activity name, no cost).
  it('a plain yes answer keeps its old words', () => {
    const req = event('request.answer', 'requests', { status: 'waiting' }, { kind: 'describe', actor_id: 'actor-reed', answer: { kind: 'yesNo', yes: true, turns: 2, note: 'Take the left path' } });
    expect(sayNamed(req)).toBe("Priya answered Reed: Yes, 2 turns, Take the left path.");
  });
});
