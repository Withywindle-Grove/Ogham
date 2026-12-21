// The log sentences of a division (#1438) and of a hide (review of PR 1060, nit: inventory.untell had none, cs-42),
// each written in its command's module. Invented names only (hard rule 2). Purposes, in plain words:
//   1. A division reads "Sam divided the party stash and gave out 2 things."; with only coin moved, no things; a chest
//      given with its contents is one thing.
//   2. A hide reads what was hidden, of which item, from whom: the spark, the true name, or several facts; the party
//      for a thing in the stash.
//   3. Through the registry, describeEntry asks each command's own sentence, not core's default.
import { describe, expect, it } from 'vitest';
import { describeEntry, type LogEntry, type LogEvent, type LogNames, type LogWords } from '../../core/events.ts';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { untellSentence } from './inventory.ts';
import { divideSentence } from './stashDivide.ts';

const none = new Map<string, string>();
const names = (over: Partial<LogNames> = {}): LogNames => ({
  me: 'user-gm',
  people: new Map([['user-sam', 'Sam'], ['user-gm', 'Priya']]),
  characters: new Map([['actor-wren', 'Wren']]),
  companies: none,
  fields: none,
  packs: none,
  items: none,
  places: none,
  ...over,
});

let seq = 0;
const ev = (part: Partial<LogEvent>): LogEvent => {
  seq += 1;
  return {
    id: `event-${seq}`,
    seq,
    type: 'stash.divide',
    level: 'simple',
    actorUserId: 'user-sam',
    targetTable: 'inventory_lines',
    targetId: `line-${seq}`,
    before: null,
    after: null,
    fiat: false,
    reason: null,
    revertsEventId: null,
    requestId: 'req-1',
    createdAt: '2026-12-19T10:00:00.000Z',
    ...part,
  };
};
const entry = (events: LogEvent[]): LogEntry => ({ main: events[0]!, events });
const registry = createAppRegistry();

describe('a division’s log line (#1438)', () => {
  it('says who divided and how many things they gave out', () => {
    const purse = ev({ targetTable: 'purses', targetId: 'purse-stash', before: { coins: { crown: 41 } }, after: { coins: { crown: 2 } } });
    const ewer = ev({ before: { actor_id: null, location_id: 'stash' }, after: { actor_id: 'actor-wren', location_id: null } });
    const opal = ev({ before: { actor_id: null, location_id: 'stash' }, after: { actor_id: 'actor-moss', location_id: null } });
    expect(describeEntry(entry([purse, ewer, opal]), names(), registry)).toBe('Sam divided the party stash and gave out 2 things.');
    expect(describeEntry(entry([purse, ewer]), names(), registry)).toBe('Sam divided the party stash and gave out 1 thing.');
    expect(describeEntry(entry([purse]), names(), registry)).toBe('Sam divided the party stash.');
    expect(divideSentence(entry([purse]), { names: names(), who: 'You', by: (s: string) => `You ${s}.`, gm: 'You', named: () => '' } as unknown as LogWords)).toBe('You divided the party stash.');
  });

  // Purpose (delta review of PR 1060, nit): a chest given with three things in it, which follow it in the same change,
  // is one thing given, as the toast says: a content is known by where it is now, or by the container its change records.
  it('counts a container given with its contents as one thing', () => {
    const chest = ev({ targetId: 'line-chest', before: { actor_id: null, location_id: 'stash' }, after: { actor_id: 'actor-wren', location_id: null } });
    const inside = ['line-cup', 'line-comb', 'line-pin'].map((targetId) => ev({ targetId, before: { actor_id: null, location_id: 'stash' }, after: { actor_id: 'actor-wren', location_id: null } }));
    const places = new Map([
      ['line-chest', { actor_id: 'actor-wren', location_id: null, container_line_id: null }],
      ['line-cup', { actor_id: 'actor-wren', location_id: null, container_line_id: 'line-chest' }],
      ['line-comb', { actor_id: 'actor-wren', location_id: null, container_line_id: 'line-chest' }],
    ]);
    const pin = inside[2]!;
    pin.before = { ...pin.before, container_line_id: 'line-chest' };
    pin.after = { ...pin.after, container_line_id: 'line-chest' };
    expect(describeEntry(entry([chest, ...inside]), names({ itemPlaces: places }), registry)).toBe('Sam divided the party stash and gave out 1 thing.');
  });
});

describe('a hide’s log line (the GM’s alone)', () => {
  const hide = (before: string[], after: string[], name = 'Ring of the still pool') =>
    ev({ type: 'inventory.untell', actorUserId: 'user-gm', targetId: 'line-ring', before: { revealed_fields: before, name }, after: { revealed_fields: after, name: 'Plain silver ring' } });
  const at = (place: { actor_id: unknown; location_id: unknown }) => names({ itemPlaces: new Map([['line-ring', { ...place, container_line_id: null }]]) });

  it('names what was hidden, of which item, from whom', () => {
    const wren = at({ actor_id: 'actor-wren', location_id: null });
    expect(describeEntry(entry([hide(['magic', 'name'], ['name'])]), wren, registry)).toBe('You hid the spark on the Ring of the still pool from Wren again.');
    expect(describeEntry(entry([hide(['magic', 'name'], ['magic'])]), wren, registry)).toBe('You hid the Ring of the still pool’s true name from Wren again.');
    expect(describeEntry(entry([hide(['magic', 'name', 'cursed'], [])]), wren, registry)).toBe('You hid 3 facts about the Ring of the still pool from Wren again.');
    expect(describeEntry(entry([hide(['cursed'], [])]), wren, registry)).toBe('You hid a fact about the Ring of the still pool from Wren again.');
  });

  it('says the party for a thing in the stash, and a name ending in s takes the mark alone', () => {
    const stash = at({ actor_id: null, location_id: 'stash' });
    expect(describeEntry(entry([hide(['magic', 'name'], ['magic'], 'Lantern of the Reeds')]), stash, registry)).toBe('You hid the Lantern of the Reeds’ true name from the party again.');
    expect(untellSentence(entry([hide(['magic'], [])]), { names: names(), who: 'You', by: (s: string) => `You ${s}.`, gm: 'You', named: (_m: Map<string, string>, _id: unknown, f: string) => f } as unknown as LogWords)).toBe('You hid the spark on the Ring of the still pool from the players again.');
  });
});
