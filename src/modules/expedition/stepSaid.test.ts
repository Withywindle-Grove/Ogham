// What a step of time says in its toasts (docs/specs/scene-advance.md, SA2; #1640): the words alone, from plain values.
// The steps themselves are in stepAdvance.test.ts. Invented names only (hard rule 2). In plain words:
//   1. "Nothing due" only when the step brought nothing, nothing waits on the card and, with the pop-ups, no light goes
//      out this turn or next. With the pop-ups a running-low line does not count; without them it does.
//   2. Each group's day is a toast of its own; the season, the unread travel and the Undo are on the last.
//   3. A Move on says the place, then the door it opened, then the new way of exploring, with the way under it.
//   4. The compact strip counts what waits for an answer, not its information lines.
//   5. The compact strip comes before the days: a step on it that starts travel days says one toast, the strip's.
//   6. The Scene's own Next turn says nothing (pts-14), whatever it brought; only a travel day that didn't start is said.
//   7. A day whose words can't be read after the clock moved: the time that passed, and that, in one toast (#1706).
import { describe, expect, it } from 'vitest';
import type { CardLine } from './card.ts';
import { timeUnits } from './clock.ts';
import type { PartyLight } from './lightPlay.ts';
import { FALLBACK_MODES } from './modes.ts';
import { nothingDue, stepToasts, type StepSaid } from './stepSaid.ts';

const TURN = 600;
const units = timeUnits({ roundSeconds: 6, turnMinutes: 10, dayHours: 24 });
const dungeon = FALLBACK_MODES.find((m) => m.id === 'dungeon')!;

const line = (key: string, decision: CardLine['decision'] = 'check'): CardLine => ({ key, group: 'procedure', decision, name: key, icon: 'note', count: 1, note: null, check: null, tableId: null, recharge: null, nextAt: null, stepId: null });
/** A reed torch lit at 0 that burns this many turns. */
const torch = (turns: number): PartyLight => ({ id: 'torch', name: "Wren's reed torch", litAt: 0, seconds: turns * TURN, warnSeconds: null, typeId: null, who: 'Wren', lightName: 'Reed torch', spell: false });

const said = (over: Partial<StepSaid> = {}): StepSaid => ({
  title: 'Next turn',
  from: 0,
  at: TURN,
  fresh: [],
  card: [],
  lights: [],
  compact: false,
  popUps: true,
  season: null,
  travelUnread: false,
  dayWords: [],
  moving: null,
  mode: dungeon,
  units,
  expedition: { startedAt: 0 },
  quiet: false,
  ...over,
});
const texts = (over: Partial<StepSaid>) => stepToasts(said(over)).map((t) => t.text);

describe('nothing due', () => {
  const due = (over: Partial<Parameters<typeof nothingDue>[0]>) => nothingDue({ popUps: true, fresh: [], card: [], lights: [], at: TURN, perStep: TURN, ...over });

  // Purpose 1.
  it.each([true, false])('is said when the step brought nothing and nothing waits, pop-ups %s', (popUps) => {
    expect(due({ popUps })).toBe(true);
    expect(due({ popUps, fresh: [line('check:mode:lurk')] })).toBe(false);
    expect(due({ popUps, card: [line('check:mode:lurk')] })).toBe(false);
  });

  // Purpose 1 (a running-low line): an item of its own only where the card is a list, without the pop-ups.
  it('a light running low counts without the pop-ups, not with them', () => {
    const low = [line('light-low:torch', 'info')];
    expect([due({ fresh: low }), due({ card: low })]).toEqual([true, true]);
    expect([due({ popUps: false, fresh: low }), due({ popUps: false, card: low })]).toEqual([false, false]);
  });

  // Purpose 1 (a light's time left): after the step at turn 1, a torch of three turns goes out next turn, one of four doesn't.
  it('a light that goes out this turn or next counts with the pop-ups, not without them', () => {
    expect([due({ lights: [torch(2)] }), due({ lights: [torch(3)] }), due({ lights: [torch(4)] })]).toEqual([false, false, true]);
    expect(due({ popUps: false, lights: [torch(2)] })).toBe(true);
  });
});

describe('the toasts of a step', () => {
  // Purpose 6.
  it('the Scene’s own Next turn says nothing: not the step, the season, a day nor what came due', () => {
    expect(texts({ quiet: true })).toEqual([]);
    expect(texts({ quiet: true, fresh: [line('check:mode:lurk')], season: 'Today is 1 Highsun', dayWords: ['Day 2, Leagues 12'] })).toEqual([]);
  });

  // Purpose 6 (what didn't happen is still said, as an error with no Undo of its own).
  it('the Scene’s own Next turn still says that the travel didn’t start', () => {
    expect(stepToasts(said({ quiet: true, travelUnread: true }))).toEqual([{ text: "The day's travel didn't start: the travel couldn't be read.", error: true, undo: false }]);
  });

  // Purpose: a step taken with Advance by names the step reached, and says when nothing is due.
  it('names the step reached', () => {
    expect(texts({})).toEqual(['Turn 2, nothing due.']);
    expect(texts({ fresh: [line('check:mode:lurk')] })).toEqual(['Turn 2.']);
  });

  // Purpose 2.
  it('one toast for each group’s day; the season, the unread travel and the Undo on the last alone', () => {
    expect(stepToasts(said({ dayWords: ['Day 2, Leagues 12', 'Day 2, Leagues 8'], season: 'Today is 1 Highsun', travelUnread: true, fresh: [line('roll:sky')] }))).toEqual([
      { text: 'Day 2, Leagues 12', undo: false },
      { text: "Today is 1 Highsun. Day 2, Leagues 8 The day's travel didn't start: the travel couldn't be read.", undo: true },
    ]);
  });

  // Purpose 7.
  it('the day’s words can’t be read: how much time passed, and that the travel couldn’t be read, with Undo', () => {
    const unread: Partial<StepSaid> = { from: 0, at: 86400, dayWords: null };
    expect(stepToasts(said(unread))).toEqual([{ text: "1 day passed. The day's travel couldn't be read.", undo: true }]);
    expect(texts({ ...unread, at: 129600, season: 'Today is 1 Highsun' })).toEqual(["Today is 1 Highsun. 1 day 12 hours passed. The day's travel couldn't be read."]);
    // The Scene's Next day and the compact strip never say the day's words, so they miss nothing.
    expect([texts({ ...unread, quiet: true }), texts({ ...unread, compact: true, popUps: false, title: 'Next day' })]).toEqual([[], ['Next day, nothing due']]);
  });

  // Purpose 3.
  it('a Move on: the place, the door, the new way of exploring, and the way under them', () => {
    const moving = { line: 'Walk, 1 turn.', opens: 'The vault door is open.', method: 'Shore walk' };
    expect(stepToasts(said({ title: 'Moved to The Vault', moving }))).toEqual([{ text: 'Moved to The Vault, nothing due. The vault door is open. Now exploring by Shore walk.', detail: 'Walk, 1 turn.', undo: true }]);
  });

  // Purpose 4.
  it('the compact strip counts what waits for an answer', () => {
    expect(texts({ compact: true, popUps: false, fresh: [line('rested:0', 'info')] })).toEqual(['Next turn, nothing due']);
    expect(texts({ compact: true, popUps: false, fresh: [line('a')] })).toEqual(['Next turn, 1 thing on the card']);
    expect(texts({ compact: true, popUps: false, fresh: [line('a'), line('b')], season: 'Today is 1 Highsun' })).toEqual(['Today is 1 Highsun. Next turn, 2 things on the card']);
  });

  // Purpose 5.
  it('the compact strip says its own one toast when the step also started travel days', () => {
    expect(stepToasts(said({ title: 'Next day', compact: true, popUps: false, dayWords: ['Day 2, Leagues 12', 'Day 2, Leagues 8'] }))).toEqual([{ text: 'Next day, nothing due', undo: true }]);
  });
});
