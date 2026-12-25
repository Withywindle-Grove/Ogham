// The log's record, the rows of the GM's note on what a player added (#1825; src/modules/inventory/addedNotes.ts), added
// after the record's base. Never edited to pass. Invented names only (hard rule 2).
import { bySam, event, gmReads, playerReads, type LogRecordRow } from './logRecordParts.ts';
import type { LogEvent, LogNames } from '../core/events.ts';

const row = (label: string, names: LogNames, sentence: string, ...events: LogEvent[]): LogRecordRow => ({ label, names, sentence, events });

// What the GM's screen also loads for these lines.
const gm: LogNames = { ...gmReads, purses: new Map([['purse-wren', { actorId: 'actor-wren' }]]) };

export const LOG_RECORD: LogRecordRow[] = [
  row('added.putAway', gm, 'You put away a note on what a player added.',
    event('added.putAway', 'added_note_marks', 'mark-3', null, { player_user_id: 'user-sam', through_seq: 7, undone: false })),
  row('added.takeBack', gm, 'You took back 20 heron (of 30) from Wren.',
    event('added.takeBack', 'purses', 'purse-wren', { coins: { heron: 20 } }, { coins: {} }, { reason: JSON.stringify({ added: { heron: 30 } }) })),
  // Skill points a player moved (#1826; src/modules/characters/movePoints.ts).
  row('character.movePoints', playerReads, 'You moved Wren’s skill points.',
    event('character.movePoints', 'actors', 'actor-wren', { expertise: { WL: 2 } }, { expertise: { WL: 1, SB: 1 } }, bySam)),
];
