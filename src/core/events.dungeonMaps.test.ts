// The dungeon maps' Undo lines in the log (DM-C, #955; docs/specs/dungeon-maps.md, DM3 to DM6). The commands' own
// lines moved to the module's describe with their tests (src/modules/expedition/dungeonMaps.log.test.ts; nit 4 of the
// PR 972 review); core still words an Undo.
//   Purpose: each made row's Undo reads as an undo of that thing, never "something".
import { describe, expect, it } from 'vitest';
import { describeEntry, groupEntries, type LogEvent, type LogNames } from './events.ts';

const names: LogNames = {
  me: 'user-gm',
  people: new Map([['user-gm', 'Fen']]),
  characters: new Map(),
  companies: new Map(),
  fields: new Map(),
  packs: new Map(),
  items: new Map(),
  places: new Map(),
  placeNames: new Map([['place-cellar', 'The Lamp Cellar']]),
};

let seq = 0;
function event(type: string, table: string, before: Record<string, unknown> | null, after: Record<string, unknown> | null, extra: Partial<LogEvent> = {}): LogEvent {
  seq += 1;
  return {
    id: `event-${seq}`,
    seq,
    type,
    level: 'simple',
    actorUserId: 'user-gm',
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
describe('Undo of what the maps made', () => {
  it('names what it undid', () => {
    const undo = (table: string) => say([event('event.undo', table, { undone: false }, { undone: true }, { revertsEventId: 'event-0' })]);
    expect(undo('level_grids')).toBe('You undid a change to a map’s grid.');
    expect(undo('grid_moves')).toBe('You undid a change to a move on the map.');
    expect(undo('grid_reveals')).toBe('You undid a change to a reveal on the map.');
  });
});
