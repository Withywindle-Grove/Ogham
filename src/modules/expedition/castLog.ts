// The log's words for the statuses a cast put on people (MGT3, #1002). Here and not beside the cast's own sentence
// (characters/characterLog.ts), because no file of a folder that works out a character's numbers reads statuses (kpg-7,
// secretEffectNumbers.test.ts).
import type { LogEntry, LogSentence, LogWords } from '../../core/events.ts';

/** Whom a cast's changes of statuses are about (#1002): those it put on, added to or started again, the caster's own ring and what it ended left out. */
export function castOn(entry: LogEntry, { names, named }: LogWords): string[] {
  const rows = entry.events.filter((e) => e.targetTable === 'character_statuses' && e.type === 'character.castSpell' && !e.after?.ended_at && !(e.after?.concentration_id && e.after.concentration_id === e.targetId));
  // A status already on logs only what changed: its wearer comes from its row (names.statuses).
  return [...new Set(rows.map((e) => (e.after?.actor_id ? named(names.characters, e.after.actor_id, 'a character') : names.statuses?.get(e.targetId ?? '')?.who || 'a character')))];
}

/** The Undo of a cast that put statuses on people, or a ring on its caster (#1002): one line for all it took back. */
export const castUndoneSentence: LogSentence = (entry, { by, names, named }) => {
  const play = entry.events.find((e) => e.targetTable === 'character_play' && !!e.after && 'spells_cast' in e.after);
  const cast = play && entry.events.some((e) => e.targetTable === 'character_statuses');
  return cast ? by(`undid a cast for ${named(names.characters, play.targetId, 'a character')}`) : null;
};
