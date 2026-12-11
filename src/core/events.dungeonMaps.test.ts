// The dungeon maps' log lines (DM-C, #955; docs/specs/dungeon-maps.md, DM3 to DM6). Invented names ("The Lamp Cellar",
// "3. The Larder").
//   Purpose: each new command's line says what changed in plain words from the event alone: a grid kept for a place,
//   the players' view sent or taken off, a group moved (with its feet) or placed, a room or a whole level revealed and
//   hidden again; and each made row's Undo reads as an undo of that thing, never "something".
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
const move = (rest: Record<string, unknown>) => ({ group_number: 1, grid_id: 'grid-cellar', kind: 'step', path: [[1, 1], [2, 1]], at_col: 2, at_row: 1, feet: 10, explored: [[1, 1], [2, 1]], ...rest });

describe("a level's grid in the log (DM3)", () => {
  it('names the place it was kept for, and reads as one line when it replaced an older grid', () => {
    const made = { place_id: 'place-cellar', width: 10, height: 8, feet: 5 };
    expect(say([event('place.addGrid', 'level_grids', null, made)])).toBe('You added the map file’s grid to The Lamp Cellar.');
    const request = { requestId: 'request-swap' };
    expect(say([
      event('place.addGrid', 'level_grids', { replaced: false }, { replaced: true }, request),
      event('place.addGrid', 'level_grids', null, made, request),
    ])).toBe('You added the map file’s grid to The Lamp Cellar.');
  });

  it("the players' view sent and taken off", () => {
    expect(say([event('map.setView', 'level_grids', { view_asset_id: null }, { view_asset_id: 'asset-view' })])).toBe('You sent players a new view of a level’s map.');
    expect(say([event('map.setView', 'level_grids', { view_asset_id: 'asset-view' }, { view_asset_id: null })])).toBe('You took the players’ view off a level’s map.');
  });
});

describe('the party on the grid (DM4)', () => {
  it('a step says its feet; a split group is named', () => {
    expect(say([event('party.step', 'grid_moves', null, move({}))])).toBe('You moved the party 10 ft on the map.');
    expect(say([event('party.step', 'grid_moves', null, move({ group_number: 2, feet: 0 }))])).toMatch(/^You moved .+ 0 ft on the map\.$/);
    expect(say([event('party.step', 'grid_moves', null, move({ group_number: 2 }))])).not.toContain('the party');
  });

  it('a placing has no feet', () => {
    expect(say([event('party.place', 'grid_moves', null, move({ kind: 'place', feet: 0, path: [[4, 4]] }))])).toBe('You placed the party on the map.');
  });
});

describe('reveals (DM6)', () => {
  it('a room by its key, a whole level, and hidden again', () => {
    expect(say([event('map.reveal', 'grid_reveals', null, { grid_id: 'grid-cellar', label: '3. The Larder', squares: [[1, 1]], hidden: false })])).toBe('You revealed 3. The Larder to players.');
    expect(say([event('map.reveal', 'grid_reveals', null, { grid_id: 'grid-cellar', label: null, squares: null, hidden: false })])).toBe('You revealed a whole level to players.');
    expect(say([event('map.reveal', 'grid_reveals', null, { grid_id: 'grid-cellar', label: null, squares: [[1, 1]], hidden: false })])).toBe('You revealed a room to players.');
    expect(say([event('map.hide', 'grid_reveals', { hidden: false }, { hidden: true })])).toBe('You hid a revealed part of the map from players again.');
  });
});

describe('Undo of what the maps made', () => {
  it('names what it undid', () => {
    const undo = (table: string) => say([event('event.undo', table, { undone: false }, { undone: true }, { revertsEventId: 'event-0' })]);
    expect(undo('level_grids')).toBe('You undid a change to a map’s grid.');
    expect(undo('grid_moves')).toBe('You undid a change to a move on the map.');
    expect(undo('grid_reveals')).toBe('You undid a change to a reveal on the map.');
  });
});
