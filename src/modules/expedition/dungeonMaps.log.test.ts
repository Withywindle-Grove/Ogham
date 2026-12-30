// The dungeon maps' log lines (DM-C, #955; docs/specs/dungeon-maps.md, DM3 to DM6), moved from
// src/core/events.dungeonMaps.test.ts with the sentences (nit 4 of the PR 972 review): each command's line now comes
// from the expedition module's describe, read through the registry. Invented names ("Old mill", "3. The Larder").
//   Purpose: each command's line says what changed in plain words from the event alone: a grid kept for a place, the
//   players' view sent or taken off, a group moved (with its feet) or placed, a room or a whole level revealed and
//   hidden again.
import { describe, expect, it } from 'vitest';
import { createRegistry } from '../../core/commands.ts';
import { describeEntry, groupEntries, type LogEvent } from '../../core/events.ts';
import { event, gmReads } from '../../testing/logRecordParts.ts';
import { registerExpedition } from './index.ts';

const registry = createRegistry();
registerExpedition(registry);
const say = (events: LogEvent[]) => describeEntry(groupEntries(events)[0]!, gmReads, registry);
const move = (rest: Record<string, unknown>) => ({ group_number: 1, grid_id: 'grid-mill', kind: 'step', path: [[1, 1], [2, 1]], at_col: 2, at_row: 1, feet: 10, explored: [[1, 1], [2, 1]], ...rest });

describe("a level's grid in the log (DM3)", () => {
  it('names the place it was kept for, and reads as one line when it replaced an older grid', () => {
    const made = { place_id: 'place-mill', width: 10, height: 8, feet: 5 };
    expect(say([event('place.addGrid', 'level_grids', 'grid-mill', null, made)])).toBe('You added the map file’s grid to Old mill.');
    const request = { requestId: 'request-swap' };
    expect(say([
      event('place.addGrid', 'level_grids', 'grid-old', { replaced: false }, { replaced: true }, request),
      event('place.addGrid', 'level_grids', 'grid-mill', null, made, request),
    ])).toBe('You added the map file’s grid to Old mill.');
  });

  // Purpose (#2429): a new size of the squares says the feet.
  it('the feet in one square changed', () => {
    expect(say([event('place.setGridFeet', 'level_grids', 'grid-mill', { feet: 5 }, { feet: 10 })])).toBe('You set the squares of a level’s map to 10 ft.');
  });

  it("the players' view sent and taken off", () => {
    expect(say([event('map.setView', 'level_grids', 'grid-mill', { view_asset_id: null }, { view_asset_id: 'asset-view' })])).toBe('You sent players a new view of a level’s map.');
    expect(say([event('map.setView', 'level_grids', 'grid-mill', { view_asset_id: 'asset-view' }, { view_asset_id: null })])).toBe('You took the players’ view off a level’s map.');
  });

  it("a group's players' view tied and taken off (HO-2: the group's own row)", () => {
    // Purpose: since one copy is a group's, map.setView's line comes from the group's row (its first tie a making);
    // it reads as the line before did.
    expect(say([event('map.setView', 'level_grid_views', 'view-mill-2', null, { grid_id: 'grid-mill', group_number: 2, asset_id: 'asset-view-2' })])).toBe('You sent players a new view of a level’s map.');
    expect(say([event('map.setView', 'level_grid_views', 'view-mill-2', { asset_id: 'asset-view-2' }, { asset_id: null })])).toBe('You took the players’ view off a level’s map.');
  });
});

describe('the party on the grid (DM4)', () => {
  it('a step says its feet; a split group is named', () => {
    expect(say([event('party.step', 'grid_moves', 'move-1', null, move({}))])).toBe('You moved the party 10 ft on the map.');
    expect(say([event('party.step', 'grid_moves', 'move-2', null, move({ group_number: 2, feet: 0 }))])).toMatch(/^You moved .+ 0 ft on the map\.$/);
    expect(say([event('party.step', 'grid_moves', 'move-3', null, move({ group_number: 2 }))])).not.toContain('the party');
  });

  it('a placing has no feet', () => {
    expect(say([event('party.place', 'grid_moves', 'move-4', null, move({ kind: 'place', feet: 0, path: [[4, 4]] }))])).toBe('You placed the party on the map.');
  });
});

describe('reveals (DM6)', () => {
  it('a room by its key, a whole level, and hidden again', () => {
    expect(say([event('map.reveal', 'grid_reveals', 'reveal-1', null, { grid_id: 'grid-mill', label: '3. The Larder', squares: [[1, 1]], hidden: false })])).toBe('You revealed 3. The Larder to players.');
    expect(say([event('map.reveal', 'grid_reveals', 'reveal-2', null, { grid_id: 'grid-mill', label: null, squares: null, hidden: false })])).toBe('You revealed a whole level to players.');
    expect(say([event('map.reveal', 'grid_reveals', 'reveal-3', null, { grid_id: 'grid-mill', label: null, squares: [[1, 1]], hidden: false })])).toBe('You revealed a room to players.');
    expect(say([event('map.hide', 'grid_reveals', 'reveal-1', { hidden: false }, { hidden: true })])).toBe('You hid a revealed part of the map from players again.');
  });
});
