// The log's lines for a condition put on a thing and taken off it (KM1, #1869). Each reads the change of the line's
// `conditions` in the entry's own request, whichever of its lines is the main one: part of a stack is split off first, and
// a thing whose last condition ends joins its stack after.
import type { LogEntry, LogSentence } from '../../core/events.ts';
import { readThingMarks } from './thingConditions.ts';

/** The conditions the entry put on and took off, by name, and the marked line's change. */
function conditionsChanged(entry: LogEntry) {
  const change = entry.events.find((e) => e.before && e.after && 'conditions' in e.after);
  const had = readThingMarks(change?.before?.conditions);
  const has = readThingMarks(change?.after?.conditions);
  const names = (some: typeof had, others: typeof had) => some.filter((m) => !others.some((o) => o.id === m.id)).map((m) => `“${m.name}”`);
  return { change, on: names(has, had), off: names(had, has) };
}

export const markConditionSentence: LogSentence = (entry, { by, item, counted, listWords }) => {
  const { change, on, off } = conditionsChanged(entry);
  // Part of a stack: the line made for it has its name and count.
  const part = entry.events.find((e) => e.before === null && e.after)?.after;
  const what = part ? counted(item(part), part.qty) : item({}, change?.targetId ?? entry.main.targetId);
  if (on.length === 0) return by(`changed the conditions of ${what}`);
  return by(`marked ${what} ${listWords(on)}${off.length > 0 ? `, no longer ${listWords(off)}` : ''}`);
};

export const endConditionSentence: LogSentence = (entry, { by, item, counted, listWords }) => {
  const { change, off } = conditionsChanged(entry);
  // Joined its stack: the line that went has its name and count.
  const gone = entry.events.find((e) => e.before && e.after === null)?.before;
  const what = gone ? counted(item(gone), gone.qty) : item({}, change?.targetId ?? entry.main.targetId);
  return by(off.length === 0 ? `changed the conditions of ${what}` : `took ${listWords(off)} off ${what}`);
};
