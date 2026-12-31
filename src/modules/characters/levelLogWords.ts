// The log's words for the level-up loop's commands, each the command's own sentence (CLAUDE.md, a new command; LW2):
// level.give and level.confirm (LU9, LU12b), and the Undo of a level (75-F2; review of #1049, nit 7); training.ask,
// training.allow, training.notYet and the mentor commands (#1353, from #834); level.rollEarlier (#2569). A log line of a change keeps only the
// values that changed, so a name or a level is said only where the line holds it (an insert holds the whole row).
import type { LogEntry, LogNames, LogSentence } from '../../core/events.ts';

const lineRow = (entry: LogEntry, table: string): Record<string, unknown> => {
  const event = entry.events.find((e) => e.targetTable === table);
  return { ...(event?.before ?? {}), ...(event?.after ?? {}) };
};
const textOf = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim() : null);
type Named = (map: Map<string, string>, id: unknown, fallback: string) => string;

/** "Wren’s training for level 4", or "a training" where the line names neither. */
function trainingWords(row: Record<string, unknown>, names: LogNames, named: Named): string {
  const who = named(names.characters, row.actor_id, '');
  const level = typeof row.level === 'number' ? ` for level ${row.level}` : '';
  return who ? `${who}’s training${level}` : `a training${level}`;
}

/** level.give: "You gave Wren level 4." */
export const giveLevelWords: LogSentence = (entry, { names, by, named }) => {
  const given = entry.events.find((e) => e.targetTable === 'given_levels' && e.after && !e.before)?.after;
  return given ? by(`gave ${named(names.characters, given.actor_id, 'a character')} level ${String(given.level)}`) : by('gave a level');
};

/** level.confirm (lu-26, 75-F1, 75-F2): "Wren reached level 4, trained with Dame Orrin." */
export const confirmLevelWords: LogSentence = (entry, { names, named }) => {
  const t = entry.events.find((e) => e.targetTable === 'level_ups' && e.after && !e.before)?.after;
  if (!t || typeof t.level !== 'number') return null;
  const mentor = textOf(t.mentor_name);
  return `${named(names.characters, t.actor_id, 'A character')} reached level ${t.level}${mentor ? `, trained with ${mentor}` : ''}.`;
};

/** A level's Undo (75-F2): the record is marked undone; "You undid a level: Wren is back at level 3." */
export const confirmLevelUndoWords: LogSentence = (entry, { names, by, named }) => {
  const back = entry.events.find((e) => e.targetTable === 'level_ups' && e.after?.undone === true)?.after;
  return back && typeof back.level === 'number' ? by(`undid a level: ${named(names.characters, back.actor_id, 'a character')} is back at level ${back.level - 1}`) : null;
};

/**
 * level.rollEarlier (#2569): "Wren made the roll for level 2."; what it gave stands under it (LogView's line). A reader
 * who gets the character's change alone, without the roll's record, reads no level.
 */
export const rollEarlierWords: LogSentence = (entry, { names, named }) => {
  const made = entry.events.find((e) => e.targetTable === 'earlier_rolls' && e.after && !e.before)?.after;
  if (!made) return `${named(names.characters, entry.main.targetId, 'A character')} made a roll for an earlier level.`;
  return `${named(names.characters, made.actor_id, 'A character')} made the roll for level ${String(made.level)}.`;
};

/** Its Undo: "You undid a roll: Wren has the roll for level 2 to make again." */
export const rollEarlierUndoWords: LogSentence = (entry, { names, by, named }) => {
  const back = entry.events.find((e) => e.targetTable === 'earlier_rolls' && e.after?.undone === true)?.after;
  return back && typeof back.level === 'number' ? by(`undid a roll: ${named(names.characters, back.actor_id, 'a character')} has the roll for level ${back.level} to make again`) : null;
};

/** training.ask: "Priya asked for Wren’s training for level 4, with Dame Orrin." (or ", alone") */
export const askTrainingWords: LogSentence = (entry, { names, by, named }) => {
  const row = lineRow(entry, 'trainings');
  const mentor = textOf(row.mentor_name);
  return by(`asked for ${trainingWords(row, names, named)}${mentor ? `, with ${mentor}` : ', alone'}`);
};

/** training.allow: "You allowed a training." (its coin is the purse's own line) */
export const allowTrainingWords: LogSentence = (entry, { names, by, named }) => by(`allowed ${trainingWords(lineRow(entry, 'trainings'), names, named)}`);

/** training.notYet: "You said Not yet to a training." (its line holds the request's answer) */
export const notYetTrainingWords: LogSentence = (entry, { names, by, named }) => by(`said Not yet to ${trainingWords(lineRow(entry, 'trainings'), names, named)}`);

/** The mentor commands' lines (the GM's alone): "You marked Dame Orrin as a mentor." */
const mentorWords =
  (say: (name: string | null) => string): LogSentence =>
  (entry, { by }) =>
    by(say(textOf(lineRow(entry, 'mentors').name)));
export const MENTOR_WORDS = {
  mark: mentorWords((name) => `marked ${name ?? 'someone'} as a mentor`),
  unmark: mentorWords((name) => `took the mentor mark off ${name ?? 'someone'}`),
  show: mentorWords((name) => `showed ${name ?? 'a mentor'} to players`),
  hide: mentorWords((name) => `hid ${name ?? 'a mentor'} from players`),
};
