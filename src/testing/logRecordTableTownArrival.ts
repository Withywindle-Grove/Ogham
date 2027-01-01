// The log's record, the arrival in a town (#2252; src/modules/expedition/townArrival.ts), added after the record's base.
// Never edited to pass. Invented names only (hard rule 2). Both lines are the GM's alone.
import { event, gmReads, type LogRecordRow } from './logRecordParts.ts';

const row = (label: string, sentence: string, answered: boolean): LogRecordRow => ({ label, names: gmReads, sentence, events: [event(label, 'town_arrivals', 'arrival-1', null, { answered })] });

export const LOG_RECORD: LogRecordRow[] = [
  row('arrival.notNow', 'You went on with the expedition in the town.', true),
  row('arrival.addPicture', 'You showed players the picture of the town.', false),
];
