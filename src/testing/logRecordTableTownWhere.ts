// The log's record, Move on in a town (#2245; src/modules/expedition/townWhere.ts), added after the record's base. Never
// edited to pass. Invented names only (hard rule 2). One row for one label: the other words are in townWhere.scenario.ts.
import { bySam, event, playerReads, type LogRecordRow } from './logRecordParts.ts';

export const LOG_RECORD: LogRecordRow[] = [
  {
    label: 'town.moveTo',
    names: playerReads,
    sentence: 'You moved Wren to another place in the town.',
    events: [event('town.moveTo', 'character_settlements', 'move-1', null, { actor_id: 'actor-wren', place_id: 'place-not-shown', spot: 'place:tar-yard' }, bySam)],
  },
];
