// The log's record, Fast travel (#2255; src/modules/expedition/play.ts), added after the record's base. Never edited to
// pass. Invented names only (hard rule 2). A player's line: the place's own events never reach them; the GM's words, with
// the place, are in clockPartyLog.test.ts.
import { bySam, event, playerReads, type LogRecordRow } from './logRecordParts.ts';

export const LOG_RECORD: LogRecordRow[] = [
  {
    label: 'expedition.fastTravel',
    names: playerReads,
    sentence: 'You started an expedition (2 characters went), after 2 days on the road.',
    events: [
      event('expedition.fastTravel', 'expeditions', 'expedition-1', null, { who_went: ['actor-wren', 'actor-moss'] }, bySam),
      event('expedition.fastTravel', 'campaign_clocks', 'clock-1', { seconds: 3600 }, { seconds: 176400 }, bySam),
    ],
  },
];
