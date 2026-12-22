// KG-2 (#968; spec docs/specs/keep-pack-gaps.md, "Who reads what"): a log line players read names a status from a
// secret condition by the name they see; the GM's line names the truth. The database gives the truth only to the GM
// (public.log_names' `status_truths`, read under the GM table's own rule: supabase/tests/kg2-secret-statuses.test.ts);
// these tests check the words made from what each device gets. Invented: "Fen lure", which players see as "Restless".
import { describe, expect, it } from 'vitest';
import type { Db } from '../../core/supabase.ts';
import { describeEntry, groupEntries, loadLogNames, type LogEvent, type LogNames } from '../../core/events.ts';
import { createAppRegistry } from '../../app/commandRegistry.ts';

// The app's registry, as the log screen reads with it: a status's put-on line is the expedition module's (LW6, #1521).
const registry = createAppRegistry();

const base: LogNames = {
  me: 'user-sam',
  people: new Map([['user-priya', 'Priya']]),
  characters: new Map([['actor-wren', 'Wren']]),
  companies: new Map(),
  fields: new Map(),
  packs: new Map(),
  items: new Map(),
  places: new Map(),
  statuses: new Map([['status-fen', { who: 'Wren', name: 'Restless' }]]),
};

const putOn: LogEvent = {
  id: 'event-1',
  seq: 1,
  type: 'status.add',
  level: 'simple',
  actorUserId: 'user-priya',
  targetTable: 'character_statuses',
  targetId: 'status-fen',
  before: null,
  after: { name: 'Restless', actor_id: 'actor-wren' },
  fiat: false,
  reason: null,
  revertsEventId: null,
  requestId: 'request-1',
  createdAt: '2026-12-11T18:30:00Z',
};
const say = (names: LogNames) => describeEntry(groupEntries([putOn])[0]!, names, registry);

/** A stand-in for public.log_names' one read. */
const dbAnswering = (data: Record<string, unknown>) => ({ rpc: async () => ({ data, error: null }) }) as unknown as Db;

describe('the log names a secret status as each reader may see it (KG-2)', () => {
  // Purpose: a player's line names the status by the name players see, never the truth.
  it("a player's line names it as players see it", () => {
    expect(say(base)).toBe('Priya put Restless on Wren.');
  });

  // Purpose: the GM's line names the truth.
  it("the GM's line names the truth", () => {
    expect(say({ ...base, statusTruths: new Map([['status-fen', 'Fen lure']]) })).toBe('Priya put Fen lure on Wren.');
  });

  // Purpose: the names read from the database take the truth's level at the level the status is at now, and a reader
  // who gets no truths (a player) has none.
  it('reads the truths from log_names, at the level the status is at', async () => {
    const statuses = [{ id: 'status-fen', actor_id: 'actor-wren', name: 'Restless', levels: [{}, {}], level: 1 }];
    const truths = [{ id: 'status-fen', name: 'Fen lure', levels: [{ id: 'a', name: 'Fen lure' }, { id: 'b', name: 'Fen lure, deep' }] }];
    const gm = await loadLogNames(dbAnswering({ character_statuses: statuses, status_truths: truths }), 'campaign', 'user-gm');
    expect(gm.statusTruths?.get('status-fen')).toBe('Fen lure, deep');
    expect(gm.statuses?.get('status-fen')?.name).toBe('Restless');
    const player = await loadLogNames(dbAnswering({ character_statuses: statuses }), 'campaign', 'user-a');
    expect(player.statusTruths?.size).toBe(0);
  });
});
