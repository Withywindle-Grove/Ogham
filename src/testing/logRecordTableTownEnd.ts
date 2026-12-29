// The log's record, End expedition at a town (#2251; src/modules/expedition/play.ts), added after the record's base. Never
// edited to pass. Invented names only (hard rule 2). A player's line: the place's own events never reach them; the GM's
// words, with the place, are in clockLog.test.ts.
import { bySam, event, playerReads, type LogRecordRow } from './logRecordParts.ts';

export const LOG_RECORD: LogRecordRow[] = [
  {
    label: 'expedition.endAt',
    names: playerReads,
    sentence: 'You ended the expedition after 2 days.',
    events: [event('expedition.endAt', 'expeditions', 'expedition-1', { ended_at: null }, { ended_at: 172800, summary: { seconds: 172800 } }, bySam)],
  },
];
