// The log's record, the dungeon maps' rows (spec log-words-trial, LW1): a level's grid, the players' view, the party's
// moves, reveals and a group's plan. Moved here from logRecordTableB.ts, unchanged, when the Scene build met the Magic
// tab and that file passed 400 lines (cs-10). Invented names only (hard rule 2).
import { event, gmReads, type LogRecordRow } from './logRecordParts.ts';
import type { LogEvent } from '../core/events.ts';

const row = (label: string, sentence: string, ...events: LogEvent[]): LogRecordRow => ({ label, names: gmReads, sentence, events });

export const LOG_RECORD: LogRecordRow[] = [
  // The dungeon maps (DM-C, #955). Added when main (the log's record) met dungeon-maps (DM-E, #957); the sentences are
  // describeEntry's at that merge, as src/core/events.dungeonMaps.test.ts has them.
  row('place.addGrid', 'You added the map file’s grid to Old mill.',
    event('place.addGrid', 'level_grids', 'grid-mill', null, { place_id: 'place-mill', width: 10, height: 8, feet: 5 })),
  row('place.setGridFeet', 'You set the squares of a level’s map to 10 ft.',
    event('place.setGridFeet', 'level_grids', 'grid-mill', { feet: 5 }, { feet: 10 })),
  row('map.setView', 'You sent players a new view of a level’s map.',
    event('map.setView', 'level_grids', 'grid-mill', { view_asset_id: null }, { view_asset_id: 'asset-view' })),
  row('party.step', 'You moved the party 10 ft on the map.',
    event('party.step', 'grid_moves', 'move-1', null, { group_number: 1, grid_id: 'grid-mill', kind: 'step', path: [[1, 1], [2, 1]], at_col: 2, at_row: 1, feet: 10, explored: [[1, 1], [2, 1]] })),
  row('party.place', 'You placed the party on the map.',
    event('party.place', 'grid_moves', 'move-2', null, { group_number: 1, grid_id: 'grid-mill', kind: 'place', path: [[4, 4]], at_col: 4, at_row: 4, feet: 0, explored: [[4, 4]] })),
  row('map.reveal', 'You revealed 3. The Larder to players.',
    event('map.reveal', 'grid_reveals', 'reveal-1', null, { grid_id: 'grid-mill', label: '3. The Larder', squares: [[1, 1]], hidden: false })),
  row('map.hide', 'You hid a revealed part of the map from players again.',
    event('map.hide', 'grid_reveals', 'reveal-1', { hidden: false }, { hidden: true })),
  // A group's plan (M10 of the Scene build, #1790): the log shows neither line (`shownInLog`).
  row('plan.set', 'You drew a plan for the party on the map.',
    event('plan.set', 'group_plans', 'plan-1', null, { group_number: 1, grid_id: 'grid-mill', path: [[2, 1], [3, 1]], way: null })),
  row('plan.clear', 'You cleared the plan of Group 2 on the map.',
    event('plan.clear', 'group_plans', 'plan-2', null, { group_number: 2, grid_id: 'grid-mill', path: [], way: null })),
];
