// What a night gave each character, in the log's words: a group's morning (groupNights.ts), and Next day after a camp
// (clockLog.ts). Its lines are `night.slept`, each its player's and the GM's, so a reader gets their own alone.
import { statusRowName, type LogEntry, type LogWords } from '../../core/events.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** A good night took a bad night's marks off a status that the GM's own mark keeps on (#2425): no news to the table. */
const stillOn = ({ before, after }: LogEntry['events'][number]): boolean =>
  !!before && !!after && ['stacks', 'level'].some((key) => key in after && Number(after[key]) < Number(before[key]));

/** What each character got, as this reader's own events of the entry hold it: "Wren: spells ready, 1 HP back, Weary". */
export const resultWords = (entry: LogEntry, { names }: LogWords): string[] => {
  const got = new Map<string, string[]>();
  const add = (who: string, what: string) => got.set(who, [...(got.get(who) ?? []), what]);
  for (const e of entry.events.filter((x) => x.type === 'night.slept')) {
    const nameOf = (id: unknown) => (typeof id === 'string' ? names.characters.get(id) : undefined) ?? 'someone';
    if (e.targetTable === 'character_play') {
      if (e.after && ['prepared', 'chosen', 'spells_cast'].some((key) => key in e.after!)) add(nameOf(e.targetId), 'spells ready');
      const [was, now] = [e.before?.uses_spent, e.after?.uses_spent].map((v) => (isRecord(v) ? v : {}));
      const back = Object.keys(was!).filter((name) => !(name in now!));
      if (back.length > 0) add(nameOf(e.targetId), `${back.join(', ')} back`);
    } else if (e.targetTable === 'actors') {
      add(nameOf(e.targetId), `${Number(e.after?.hp_current ?? 0) - Number(e.before?.hp_current ?? 0)} HP back`);
    } else if (e.targetTable === 'character_statuses' && !stillOn(e)) {
      const known = typeof e.targetId === 'string' ? names.statuses?.get(e.targetId) : undefined;
      const made = e.before === null && e.after ? e.after : null;
      const name = (made ? statusRowName(made) : '') || known?.name || 'a status';
      add(made ? nameOf(made.actor_id) : (known?.who ?? 'someone'), e.after?.ended_at != null ? `${name} ended` : name);
    }
  }
  // By name: the lines come in the order of the characters' ids, which says nothing to a reader.
  return [...got].sort(([a], [b]) => a.localeCompare(b)).map(([who, what]) => `${who}: ${what.join(', ')}`);
};

/** " Wren: spells ready.", to follow a sentence; empty where the entry gave this reader's characters nothing. */
export const gaveWords = (entry: LogEntry, words: LogWords): string => {
  const results = resultWords(entry, words);
  return results.length > 0 ? ` ${results.join('. ')}.` : '';
};
