// What happened to people, in the log's words (M14 of the Scene build, #1911; the database's private.harm_people,
// …_m14_1911_rule_hits.sql). A place's rule and a sprung trap (#1796) both take hit points and put conditions on inside
// their own request, and the database files those lines under one neutral name, character.harmed. Hard rule 5: a player
// never learns that a rule or a trap did it, so these sentences say who lost what and nothing of why, and only from what
// their reader's own events hold.
import { statusRowName, type LogEntry, type LogEvent, type LogSentence, type LogWords } from '../../core/events.ts';

export const HARMED = 'character.harmed';

/** "lost 4 HP", "lost 4 HP (3 of it temporary HP)"; with hit points that read as full before, how many are left. */
const lostWords = ({ before, after }: LogEvent): string => {
  const fromBonus = 'bonus_hp' in (after ?? {}) ? Number(before?.bonus_hp ?? 0) - Number(after?.bonus_hp ?? 0) : 0;
  if (typeof before?.hp_current !== 'number' && 'hp_current' in (after ?? {})) {
    return `${fromBonus > 0 ? `lost ${fromBonus} temporary HP and ` : ''}has ${String(after!.hp_current)} HP left (was full)`;
  }
  const fromHp = 'hp_current' in (after ?? {}) ? Number(before!.hp_current) - Number(after!.hp_current) : 0;
  if (fromBonus <= 0) return `lost ${fromHp} HP`;
  return fromHp > 0 ? `lost ${fromBonus + fromHp} HP (${fromBonus} of it temporary HP)` : `lost ${fromBonus} temporary HP`;
};

/** Whose line it is: a character's own, or the one a status is on. */
const whoseOf = (e: LogEvent, { names }: LogWords): string => {
  const id = typeof e.targetId === 'string' ? e.targetId : '';
  if (e.targetTable === 'actors') return names.characters.get(id) ?? 'Someone';
  const actor = typeof e.after?.actor_id === 'string' ? e.after.actor_id : '';
  return names.characters.get(actor) ?? (names.statuses?.get(id)?.who || 'Someone');
};

const statusWords = (e: LogEvent, { names }: LogWords): string => {
  const id = typeof e.targetId === 'string' ? e.targetId : '';
  // KG-2: the GM reads a secret status's true name; `statusTruths` is empty on a player's device.
  const name = names.statusTruths?.get(id) || (e.before === null && e.after ? statusRowName(e.after) : '') || names.statuses?.get(id)?.name || 'a condition';
  return e.before !== null && typeof e.after?.stacks === 'number' ? `has ${name} again (×${e.after.stacks})` : `has ${name}`;
};

/** What each person lost and got, one short sentence each, by name: "Ash lost 4 HP. Wren lost 2 HP and has On fire." */
export const harmWords = (entry: LogEntry, words: LogWords): string => {
  const got = new Map<string, { who: string; what: string[] }>();
  for (const e of entry.events) {
    if (e.type !== HARMED || !(e.targetTable === 'actors' || e.targetTable === 'character_statuses')) continue;
    const who = whoseOf(e, words);
    const one = got.get(who) ?? { who, what: [] };
    one.what.push(e.targetTable === 'actors' ? lostWords(e) : statusWords(e, words));
    got.set(who, one);
  }
  // By name: the lines come in the order of the characters' ids, which says nothing to a reader.
  return [...got.values()].sort((a, b) => a.who.localeCompare(b.who)).map(({ who, what }) => `${who} ${words.listWords(what)}.`).join(' ');
};

/** The players' whole line, and the GM's where nothing of the cause is on it. */
export const harmedSentence: LogSentence = (entry, words) => harmWords(entry, words) || 'Something happened to someone.';

/** Whose harm an Undo took back, by name; empty where the line isn't one of these. */
export const harmUndone = (entry: LogEntry, words: LogWords): string[] => [
  ...new Set(
    entry.events
      .filter((e) => (e.targetTable === 'actors' || e.targetTable === 'character_statuses') && words.names.eventTypes?.get(e.revertsEventId ?? '') === HARMED)
      .map((e) => whoseOf(e, words)),
  ),
].sort((a, b) => a.localeCompare(b));
