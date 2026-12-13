// The group "Reminders" (ST4, #1237; docs/specs/speed-table.md, ST4; spd-3): each GM tap on a reminder is made on the
// GM's Scene's slice (the reminders of its place part), as the database will keep it. Purposes, in plain words:
//   1. A new reminder is on the list at once, going, counting from the clock now; a plain reminder keeps no chance.
//   2. A change to a reminder shows at once; a start again, or a new "every", counts from the clock now, as the
//      database's trigger does; any other change keeps its count.
//   3. The Undo of a change puts the reminder back as the slice held it before the tap, keeping the version it has now.
//   4. A slice that holds no reminders yet, or not this one, is left as it is.
//   5. The commands name their changes by the keys the queue shares (the list for a new one, the row for a change).
// Invented names only.
import { describe, expect, it } from 'vitest';
import { addReminder, editReminder, type Reminder, type ReminderFields } from '../../modules/expedition/reminderPlay.ts';
import type { GmScene } from '../../modules/expedition/sceneForGm.ts';
import { GM_SCENE_SLICE } from '../storeSlices.ts';
import { storeMapping } from '../storePredictions.ts';
import { madeReminderId, withChanges } from './reminders.ts';

const reminder = (id: string, over: Partial<Reminder> = {}): Reminder => ({
  id, campaignId: 'camp-fen', label: 'Light a candle', kind: 'reminder', encounterCheck: false, every: { value: 2, unit: 'turn' }, anchor: 600, active: true,
  isPublic: false, chance: null, tableId: null, note: null, version: 3, ...over,
});
const fields = (over: Partial<ReminderFields> = {}): ReminderFields => ({
  label: 'Eat a ration', kind: 'reminder', encounterCheck: false, every: { value: 1, unit: 'day' }, isPublic: false, chance: null, tableId: null, note: null, ...over,
});
const CLOCK = 4200;
const scene = (reminders: Reminder[]): GmScene => ({ scene: { clock: { seconds: CLOCK } }, place: { time: { scene: { clock: { seconds: CLOCK } }, reminders } } }) as unknown as GmScene;
const listOf = (value: unknown): Reminder[] => (value as GmScene).place.time!.reminders;

/** The reminders after the tap's changes made on `before`. */
function after(change: Parameters<typeof storeMapping.slices>[0], before: Reminder[]): Reminder[] {
  const slices = storeMapping.slices(change);
  expect(slices.map((s) => s.screen)).toEqual([GM_SCENE_SLICE]);
  return listOf(slices[0]!.apply(scene(before)));
}

const add = (f: ReminderFields) => addReminder.change!({ campaignId: 'camp-fen', fields: f })!;
const edit = (r: Reminder, changes: Partial<ReminderFields> & { active?: boolean }) => editReminder.change!({ campaignId: 'camp-fen', reminder: r, changes })!;

describe('the GM’s reminder taps on his Scene’s slice (#1237)', () => {
  // Purpose 1.
  it('a new reminder is on the list at once, going, from the clock now', () => {
    const list = after(add(fields({ chance: { die: 'd6', on: [1] }, tableId: 'shallows', encounterCheck: true })), [reminder('r-1')]);
    expect(list).toHaveLength(2);
    expect(list[1]).toMatchObject({ label: 'Eat a ration', active: true, anchor: CLOCK, campaignId: 'camp-fen', chance: null, tableId: null, encounterCheck: false });
    expect(list[1]!.id).toMatch(/^shown:reminder:\d+$/);
    expect(madeReminderId(4)).toBe('shown:reminder:4');
    const check = after(add(fields({ kind: 'check', chance: { die: 'd6', on: [1] }, encounterCheck: true })), []);
    expect(check[0]).toMatchObject({ kind: 'check', chance: { die: 'd6', on: [1] }, encounterCheck: true });
  });

  // Purpose 2.
  it('a change shows at once; a start again or a new every counts from the clock now', () => {
    const r = reminder('r-1');
    expect(after(edit(r, { label: 'Trim the wicks' }), [r])[0]).toMatchObject({ label: 'Trim the wicks', anchor: 600 });
    expect(after(edit(r, { active: false }), [r])[0]).toMatchObject({ active: false, anchor: 600 });
    expect(after(edit(reminder('r-1', { active: false }), { active: true }), [reminder('r-1', { active: false })])[0]).toMatchObject({ active: true, anchor: CLOCK });
    expect(after(edit(r, { every: { value: 3, unit: 'turn' } }), [r])[0]).toMatchObject({ every: { value: 3, unit: 'turn' }, anchor: CLOCK });
    expect(withChanges(r, { every: { value: 2, unit: 'turn' } }, CLOCK).anchor).toBe(600);
  });

  // Purpose 3.
  it('the Undo of a change puts the reminder back as it was, at its version now', () => {
    const before = reminder('r-1');
    const change = edit(before, { active: false });
    const now = [reminder('r-1', { active: false, version: 4 })];
    const slices = storeMapping.undo!(change, new Map([[GM_SCENE_SLICE, scene([before])]]))!;
    expect(listOf(slices[0]!.apply(scene(now)))).toEqual([{ ...before, version: 4 }]);
    expect(storeMapping.undo!(change, new Map([[GM_SCENE_SLICE, scene([])]]))).toEqual([]);
  });

  // Purpose 4.
  it('a slice with no reminders yet, or without this one, is left as it is', () => {
    const empty = { scene: {}, place: { time: null } } as unknown as GmScene;
    expect(storeMapping.slices(add(fields()))[0]!.apply(empty)).toBe(empty);
    const held = scene([reminder('r-2')]);
    expect(storeMapping.slices(edit(reminder('r-1'), { label: 'Trim the wicks' }))[0]!.apply(held)).toBe(held);
  });

  // Purpose 5.
  it('names a new reminder by its campaign’s list and a change by its row', () => {
    expect(add(fields())).toMatchObject({ kind: 'reminder.add', values: ['reminders:camp-fen'] });
    expect(edit(reminder('r-1'), { active: false })).toMatchObject({ kind: 'reminder.edit', values: ['reminder:r-1'] });
  });
});
