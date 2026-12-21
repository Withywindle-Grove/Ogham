// The stash toast reads its line through the app's registry (LW4, spec log-words-rest): once `find.give`'s sentence
// moves to its module (LW7), the toast must still find it there. The registry here is a stand-in that gives
// `find.give` a sentence of its own, so the toast reads that sentence only if it asks the registry.
import { describe, expect, it, vi } from 'vitest';
import type { LogEvent } from '../core/events.ts';
import { stashToastWords } from './stashWords.ts';

vi.mock('./services.ts', () => ({
  registry: {
    sentenceOf: (kind: string) => (kind === 'find.give' ? () => 'Your GM put a Bog lurker’s tooth in the party stash.' : undefined),
  },
}));

const give: LogEvent = {
  id: 'event-1',
  seq: 1,
  type: 'find.give',
  level: 'simple',
  actorUserId: 'user-gm',
  targetTable: 'inventory_lines',
  targetId: 'line-tooth',
  before: null,
  after: { name: 'Lantern Warden’s tooth', qty: 1, location_id: 'stash' },
  fiat: false,
  reason: null,
  revertsEventId: null,
  requestId: 'req-1',
  createdAt: '2026-12-21T10:00:00.000Z',
};

describe('the stash toast’s words', () => {
  // Purpose: the toast's sentence is the one the registry gives for the line's kind, not core's own case.
  it('reads the line through the app’s registry', () => {
    expect(stashToastWords({ main: give, events: [give] })).toBe('Your GM put a Bog lurker’s tooth in the party stash.');
  });
});
