// The encounter loop's Undo lines in the log (EN2, #639; docs/specs/encounter-loop.md, the EN2 table; page 65's 65-8
// and 65-9). The commands' own lines moved to the module with their tests (src/modules/expedition/encounterLog.test.ts;
// LW6, #1521); core still words an Undo. Invented names ("Lurkers", "Encounters in the harbour").
//   Purpose: an undone answer or dismissal reads as every undo does.
import { describe, expect, it } from 'vitest';
import { describeEntry, groupEntries, type LogEvent, type LogNames } from './events.ts';

const names: LogNames = {
  me: 'user-gm',
  people: new Map([['user-gm', 'Fen'], ['user-ana', 'Ana']]),
  characters: new Map(),
  companies: new Map(),
  fields: new Map(),
  packs: new Map(),
  items: new Map(),
  places: new Map(),
};

let seq = 0;
function event(type: string, after: Record<string, unknown> | null, extra: Partial<LogEvent> = {}): LogEvent {
  seq += 1;
  return {
    id: `event-${seq}`,
    seq,
    type,
    level: 'simple',
    actorUserId: 'user-gm',
    targetTable: 'encounter_answers',
    targetId: `answer-${seq}`,
    before: null,
    after,
    fiat: false,
    reason: null,
    revertsEventId: null,
    requestId: `request-${seq}`,
    createdAt: '2026-12-05T18:30:00Z',
    ...extra,
  };
}
const say = (e: LogEvent, reader: LogNames = names) => describeEntry(groupEntries([e])[0]!, reader);

describe('Undo (hard rule 4)', () => {
  it('an undone answer or dismissal reads as every undo does', () => {
    expect(say(event('event.undo', { undone: true }, { before: { undone: false }, revertsEventId: 'event-1' }))).toBe('You undid a change to an encounter’s answer.');
    expect(say(event('event.undo', { undone: true }, { before: { undone: false }, targetTable: 'check_dismissals', revertsEventId: 'event-2' }))).toBe('You undid a change to a dismissed check.');
  });
});
