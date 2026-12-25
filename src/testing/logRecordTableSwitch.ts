// The log's record, a request to switch characters (PM4 of the Player tab, #1827): one row for each of its commands
// (characterSwitch.ts), read through the app's registry. The ask's own words, and the Undos':
// src/modules/characters/characterSwitchLog.test.ts. Invented names only (hard rule 2).
import { bySam, event, gmReads, type LogRecordRow } from './logRecordParts.ts';
import type { LogEvent } from '../core/events.ts';

const row = (label: string, sentence: string, ...events: LogEvent[]): LogRecordRow => ({ label, names: gmReads, sentence, events });
const TABLE = 'character_switches';

export const LOG_RECORD: LogRecordRow[] = [
  row('characterSwitch.takeBack', 'Sam took back a request to switch characters.',
    event('characterSwitch.takeBack', TABLE, 'switch-1', { status: 'waiting' }, { status: 'takenBack' }, bySam)),
  row('characterSwitch.refuse', 'You refused a request to switch characters.',
    event('characterSwitch.refuse', TABLE, 'switch-1', { status: 'waiting' }, { status: 'refused' })),
  row('characterSwitch.approve', 'You approved a switch to Moss.',
    event('characterSwitch.approve', 'members', 'member-sam', { active_actor_id: 'actor-wren' }, { active_actor_id: 'actor-moss' }),
    event('characterSwitch.approve', TABLE, 'switch-1', { status: 'waiting' }, { status: 'approved' })),
];
