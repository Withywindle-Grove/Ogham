// The parts of the log's record (spec log-words-trial, LW1; arch1-7): one row per case label of describeEntry's main
// switch, each with one real log entry, the reader's names and the sentence it reads today. The rows are in the
// tables beside this file (logRecordTable*.ts); src/testing/logRecordReads.test.ts reads every table. Invented names
// only (hard rule 2).
import type { LogEvent, LogNames } from '../core/events.ts';

/** One row of the record: a case label, the entry's events (grouped as the log groups them), who reads it, and what. */
export interface LogRecordRow {
  /** The case label of describeEntry's main switch this row reads through: the entry's main event's type. */
  label: string;
  /** The events of one log entry (one request), as the log loads them; the test groups them with groupEntries. */
  events: LogEvent[];
  /** The reader's names. */
  names: LogNames;
  /** The sentence as describeEntry reads it at the record's base, never edited to pass. */
  sentence: string;
  /** The one row that reads through the fallback after the switch: its label is a kind no case names. */
  fallback?: true;
}

// The campaign every row is in: its people, characters and things, by invented ids.
const people = new Map([
  ['user-sam', 'Sam'],
  ['user-priya', 'Priya'],
  ['user-tess', 'Tess'],
]);

function reader(me: string): LogNames {
  return {
    me,
    people,
    characters: new Map([
      ['actor-wren', 'Wren'],
      ['actor-moss', 'Moss'],
      ['actor-sedge', 'Sedge'],
    ]),
    companies: new Map([['company-lantern', 'Lantern Wardens']]),
    fields: new Map(),
    packs: new Map(),
    items: new Map([
      ['line-lantern', 'Hooded lantern'],
      ['line-sack', 'Grain sack'],
      ['line-rope', 'Rope'],
      ['line-mail', 'Scale coat'],
      ['line-shield', 'Oak shield'],
      ['line-wand', 'Thorn wand'],
      ['line-ring', 'Bronze ring'],
    ]),
    itemKinds: new Map([['line-wand', { category: 'magic', details: {}, stack: 1 }]]),
    itemPlaces: new Map([['line-ring', { actor_id: 'actor-wren', location_id: null, container_line_id: null }]]),
    places: new Map([['place-stash', 'Party stash']]),
    stashIds: new Set(['place-stash']),
    placeNames: new Map([
      ['place-mill', 'Old mill'],
      ['place-weirs', 'Eel Weirs'],
      ['place-fenwick', 'Fenwick'],
    ]),
    groupPlaces: new Map([['group-place-1', 'place-mill']]),
    pieces: new Map([
      ['piece-door', 'A door of black oak'],
      ['piece-well', 'A dry well'],
      ['piece-seal', 'The ring is the Lantern Warden’s seal'],
    ]),
    pieceShows: new Map([['show-1', { piece: 'piece-door', group: 1 }]]),
    spells: new Map([
      ['spell-glow', 'Glow ward'],
      ['spell-mist', 'Reed mist'],
    ]),
    gms: new Set(['user-priya']),
    modeNames: new Map([['mode-fen', 'Fen walking']]),
  };
}

/** Sam, a player, reads the line. */
export const playerReads = reader('user-sam');
/** Priya, the GM, reads the line (a GM's own line says "You"). */
export const gmReads = reader('user-priya');

let seq = 0;

/** One event of an entry. Every event of one row shares its request, so the row is one entry. */
export function event(
  type: string,
  targetTable: string,
  targetId: string | null,
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
  more: Partial<LogEvent> = {},
): LogEvent {
  seq += 1;
  return {
    id: `event-${seq}`,
    seq,
    type,
    level: 'simple',
    actorUserId: 'user-priya',
    targetTable,
    targetId,
    before,
    after,
    fiat: false,
    reason: null,
    revertsEventId: null,
    requestId: 'request-1',
    createdAt: '2026-12-11T19:30:00Z',
    ...more,
  };
}

/** Sam's own action (a player's). */
export const bySam: Partial<LogEvent> = { actorUserId: 'user-sam' };
