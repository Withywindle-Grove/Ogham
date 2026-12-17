// The group "Reminders" of docs/specs/speed-table.md, ST4 (#1237; spd-3): the GM's reminder taps show at once on the
// GM's Scene's slice (`scene_for_gm`, the reminders of its `place.time` part, ST3c #1203), which his Reminders sheet
// reads. A refused tap goes back with page 71's states (src/core/commandQueue.ts).
//
//   - `reminder.add` ("Make the reminder"): the new reminder is on the list at once, under a stand-in id until the
//     read that follows gives the database's. It counts from the clock's time now, as the database sets it.
//   - `reminder.edit` ("Save the changes", "Stop it", "Start it again"): the reminder reads its changes at once; a
//     start, or a new "every", counts from the clock's time now, as the database sets it.
//
// The Undo of a change (the toast's Undo by its row, the same as the log's) shows at once too: the reminder comes back
// as the slice held it before the tap. A new reminder's Undo waits for the database: its row's id is the database's.
import type { StoreChange } from '../../core/commandQueue.ts';
import type { StorePrediction } from '../../core/storeHeld.ts';
import type { Reminder } from '../../modules/expedition/reminderPlay.ts';
import type { ReminderAddChange, ReminderEditChange } from '../../modules/expedition/reminderTaps.ts';
import type { GmScene } from '../../modules/expedition/sceneForGm.ts';
import { GM_SCENE_SLICE, type PredictionGroup, type SlicePrediction } from '../storeSlices.ts';

/** The GM's Scene with its reminders changed; unchanged where it holds none yet. */
function onReminders(change: (reminders: Reminder[], clock: number) => Reminder[]): StorePrediction {
  return (value) => {
    const scene = value as GmScene;
    const time = scene?.place?.time;
    if (!time) return scene;
    const reminders = change(time.reminders, time.scene?.clock?.seconds ?? scene.scene?.clock?.seconds ?? 0);
    return reminders === time.reminders ? scene : { ...scene, place: { ...scene.place, time: { ...time, reminders } } };
  };
}

const sliceOnly = (apply: StorePrediction): SlicePrediction[] => [{ screen: GM_SCENE_SLICE, apply }];
const remindersBefore = (was: ReadonlyMap<string, unknown>): Reminder[] | undefined => (was.get(GM_SCENE_SLICE) as GmScene | undefined)?.place?.time?.reminders;

/** The stand-in id of a reminder made at once, until the read gives the database's. Each tap has its own. */
export const madeReminderId = (tap: number): string => `shown:reminder:${tap}`;
let madeTaps = 0;

/** A reminder as the database keeps it (its trigger): a plain reminder has no encounter check, chance or table. */
function asKept(reminder: Reminder): Reminder {
  return reminder.kind === 'check' ? reminder : { ...reminder, encounterCheck: false, chance: null, tableId: null };
}

/** "Make the reminder": the new one at the end of the list, going, counting from the clock now. Pure but for its id. */
export function reminderMade(change: StoreChange): StorePrediction {
  const { fields } = change.payload as ReminderAddChange;
  madeTaps += 1;
  const id = madeReminderId(madeTaps);
  return onReminders((list, clock) => [...list, asKept({ ...fields, id, campaignId: change.campaignId, anchor: clock, active: true, version: 1 })]);
}

/** `changes` made on `reminder`; a start, or a new "every", counts from `clock` (the database's trigger). Pure. */
export function withChanges(reminder: Reminder, changes: ReminderEditChange['changes'], clock: number): Reminder {
  const next = asKept({ ...reminder, ...changes });
  const startedAgain = changes.active === true && !reminder.active;
  const everyMoved = changes.every !== undefined && (changes.every.value !== reminder.every.value || changes.every.unit !== reminder.every.unit);
  return startedAgain || everyMoved ? { ...next, anchor: clock } : next;
}

/** A change to a reminder: it reads its changes. A reminder the list does not hold is left as it is. */
export function reminderChanged(change: StoreChange): StorePrediction {
  const { reminderId, changes } = change.payload as ReminderEditChange;
  return onReminders((list, clock) => (list.some((r) => r.id === reminderId) ? list.map((r) => (r.id === reminderId ? withChanges(r, changes, clock) : r)) : list));
}

export const group: PredictionGroup = {
  'reminder.add': { slices: (change) => sliceOnly(reminderMade(change)), row: () => null },
  'reminder.edit': {
    slices: (change) => sliceOnly(reminderChanged(change)),
    undo: (change, was) => {
      const { reminderId } = change.payload as ReminderEditChange;
      const before = remindersBefore(was)?.find((r) => r.id === reminderId);
      return before ? sliceOnly(onReminders((list) => list.map((r) => (r.id === reminderId ? { ...before, version: r.version } : r)))) : [];
    },
    row: (change) => ({ table: 'reminders', id: (change.payload as ReminderEditChange).reminderId }),
  },
};
