// The GM's reminder taps shown at once (ST4, #1237; docs/specs/speed-table.md, ST4; spd-3): the keys each change names
// its values by, and the changes' shapes. The commands (reminderPlay.ts) declare them; src/app/predictions/reminders.ts
// makes them on the GM's Scene's slice.
import type { ReminderFields } from './reminderPlay.ts';

/** The campaign's list of reminders, as a new reminder names it (its row's id is the database's). */
export const remindersKey = (campaignId: string): string => `reminders:${campaignId}`;
/** One reminder's own values, as a change to it names them: by its row. */
export const reminderKey = (reminderId: string): string => `reminder:${reminderId}`;

/** reminder.add's change: the new reminder's fields, as the GM typed them. */
export interface ReminderAddChange {
  fields: ReminderFields;
}

/** reminder.edit's change: the reminder, and what changed (a stop or a start is `active`). */
export interface ReminderEditChange {
  reminderId: string;
  changes: Partial<ReminderFields> & { active?: boolean };
}
