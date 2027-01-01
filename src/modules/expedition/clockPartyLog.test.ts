// The expedition module's clock and party log lines (LW6, #1521; spec log-words-rest, "LW6 to LW11", Seam A): each
// sentence of these kinds that no test read before the move, written as describeEntry read it at the ticket's base
// (a0403445), through the app's expedition registration. Invented names only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { createRegistry } from '../../core/commands.ts';
import { describeEntry, groupEntries, type LogEvent, type LogNames } from '../../core/events.ts';
import { bySam, event, gmReads } from '../../testing/logRecordParts.ts';
import { registerExpedition } from './index.ts';

const registry = createRegistry();
registerExpedition(registry);

const reads: LogNames = {
  ...gmReads,
  lights: new Map([['light-1', { who: 'Wren', name: 'Torch' }]]),
  statuses: new Map([['status-1', { who: 'Wren', name: 'Weary' }]]),
  rests: new Map([['rest-wren', 'Wren']]),
};
const say = (...events: LogEvent[]) => describeEntry(groupEntries(events)[0]!, reads, registry);

describe('lights, the clock and the marching order: the sentences no test read', () => {
  // Purpose: a burnout line whose lights neither went out nor were lit again still says a light burnt out.
  it('a burnout with no light named reads "A light burnt out."', () => {
    expect(say(event('light.burnOut', 'inventory_lines', 'line-rush', { qty: 2 }, { qty: 1 }, { actorUserId: null }))).toBe('A light burnt out.');
  });

  // Purpose: Keep lit switched off says "off".
  it('Keep lit switched off', () => {
    expect(say(event('light.keepLit', 'character_lights', 'light-1', { keep_lit: true }, { keep_lit: false }, bySam))).toBe('Sam switched Keep lit off for Wren’s torch.');
  });

  // Purpose: a marching order change with no rows in it says only that the order changed.
  it('a marching order change without rows', () => {
    expect(say(event('marching.set', 'marching_orders', 'order-1', { locked: false }, { last_preset: null }))).toBe('You changed the marching order.');
  });

  // Purpose: a saved order with no name read from the row falls back to "saved" or "a preset".
  it('a saved order with no name', () => {
    expect(say(event('marching.usePreset', 'marching_orders', 'order-1', { last_preset: null }, { last_preset: '  ' }))).toBe('You put the party in the saved order “saved”.');
    expect(say(event('marching.savePreset', 'marching_orders', 'order-1', { presets: [] }, { presets: [] }))).toBe('You saved the marching order as “a preset”.');
    expect(say(event('marching.deletePreset', 'marching_orders', 'order-1', { presets: [] }, { presets: [] }))).toBe('You deleted the saved order “saved”.');
  });

  // Purpose: a session with no number says only "started session".
  it('a session started with no number', () => {
    expect(say(event('session.start', 'sessions', 'session-9', null, {}))).toBe('You started session.');
  });
});

describe('statuses and rest: the sentences no test read', () => {
  const on = (type: string, before: Record<string, unknown> | null, after: Record<string, unknown> | null, more: Partial<LogEvent> = {}) =>
    event(type, 'character_statuses', 'status-1', before, after, more);
  const rest = (type: string, before: Record<string, unknown> | null, after: Record<string, unknown> | null, more: Partial<LogEvent> = {}) =>
    event(type, 'character_rests', 'rest-wren', before, after, more);

  // Purpose: + Status on a status already on, which raises its level, says it stepped up.
  it('+ Status that steps a status up', () => {
    expect(say(on('status.add', { level: 1 }, { level: 2 }))).toBe('You stepped up Weary on Wren.');
  });

  // Purpose: a step down that ends the status says so.
  it('a step down that ends the status', () => {
    expect(say(on('status.step', { level: 1, ended_at: null }, { level: 0, ended_at: '2026-12-11T20:30:00Z' }))).toBe('You stepped down Weary on Wren, which ends it.');
  });

  // Purpose: the parts a show names, read from what changed on the status row: its name, its length, a level, any other part.
  it('a shown part of a status: its true name, its length, a level, or a part', () => {
    expect(say(on('status.show', { name: 'Restless' }, { name: 'Moon-touched' }))).toBe('You showed the party: Wren’s Restless is Moon-touched.');
    expect(say(on('status.hide', { secret: null }, { secret: { seconds: 600 } }))).toBe('You hid from the party how long Wren’s Weary lasts.');
    expect(say(on('status.show', { levels: [] }, { levels: ['Dazed'] }))).toBe('You showed the party a level of Wren’s Weary.');
    expect(say(on('status.show', { colour: 'grey' }, { colour: 'red' }))).toBe('You showed the party part of Wren’s Weary.');
  });

  // Purpose: a timer's end with no status row in it still says a status ended.
  it('a timer end with no status named', () => {
    expect(say(event('status.timerEnd', 'campaign_clocks', 'clock-1', { seconds: 0 }, { seconds: 600 }, { actorUserId: null }))).toBe('A status ended with the clock.');
  });

  // Purpose: Rest this turn taken back says who won't rest.
  it("a rest choice taken back says who won't rest", () => {
    expect(say(rest('rest.choose', { chosen_at: '2026-12-11T19:30:00Z' }, { chosen_at: null }, bySam))).toBe("Sam said Wren won't rest after all.");
  });

  // Purpose: an applied rest with no rest row in it still says a rest was applied.
  it('an applied rest with no rest row', () => {
    expect(say(event('rest.applied', 'actors', 'actor-wren', { bonus_hp: 3 }, { bonus_hp: null }, { actorUserId: null }))).toBe('A rest was applied.');
  });

  // Purpose: a call with no caller on the row names "the group".
  it('a rest called with no caller', () => {
    expect(say(rest('rest.call', { called_by: null }, { called_by: null }, bySam))).toBe('Sam called a rest for the group’s group.');
  });

  // Purpose: a rest answer reads Rest, Push on, or the answer taken back.
  it('a rest answer: Rest, and taken back', () => {
    expect(say(rest('rest.answer', { chosen_at: null }, { chosen_at: '2026-12-11T19:30:00Z' }, bySam))).toBe('Sam answered Rest for Wren.');
    expect(say(rest('rest.answer', { chosen_at: '2026-12-11T19:30:00Z' }, { chosen_at: null, pushing_at: null }, bySam))).toBe('Sam took back the rest answer for Wren.');
  });

  // Purpose: a rest taken with no rest row named says they rested.
  it('a rest taken with no one named', () => {
    expect(say(event('rest.taken', 'campaign_clocks', 'clock-1', { seconds: 0 }, { seconds: 600 }, { actorUserId: null }))).toBe('They rested.');
  });
});

describe('expeditions, downtime and the town: the sentences no test read', () => {
  // Purpose: the GM's own line names where the expedition started and says one character went.
  it('an expedition started at a place, one character going', () => {
    expect(
      say(
        event('expedition.start', 'expeditions', 'expedition-1', null, { who_went: ['actor-wren'] }),
        event('expedition.start', 'expedition_places', 'expedition-place-1', null, { name: 'Old mill' }),
      ),
    ).toBe('You started an expedition at Old mill (1 character went).');
    expect(say(event('expedition.start', 'expeditions', 'expedition-2', null, { who_went: [] }))).toBe('You started an expedition.');
  });

  // Purpose: Fast travel is one line, with the place and the time on the road, and no time when there was none (#2255).
  it('a fast travel, with its time on the road and with none', () => {
    const start = [
      event('expedition.fastTravel', 'expeditions', 'expedition-1', null, { who_went: ['actor-wren'] }),
      event('expedition.fastTravel', 'expedition_places', 'expedition-place-1', null, { name: 'Old mill' }),
    ];
    expect(say(...start, event('expedition.fastTravel', 'campaign_clocks', 'clock-1', { seconds: 0 }, { seconds: 86_400 }))).toBe('You started an expedition at Old mill (1 character went), after 1 day on the road.');
    expect(say(...start)).toBe('You started an expedition at Old mill (1 character went).');
  });

  // Purpose: Start downtime counts more than one character getting abilities back.
  it('downtime started with two characters getting abilities back', () => {
    expect(
      say(
        event('downtime.start', 'campaign_clocks', 'clock-1', { mode: 'adventure' }, { mode: 'downtime' }),
        event('downtime.start', 'character_play', 'play-1', { uses_spent: { Mend: 1 } }, { uses_spent: {} }),
        event('downtime.start', 'character_play', 'play-2', { uses_spent: { Mend: 1 } }, { uses_spent: {} }),
      ),
    ).toBe('You started downtime with a full rest (2 characters got abilities back).');
  });

  // Purpose: a morning reset with neither switch on still reads.
  it('a morning reset with no switch on', () => {
    expect(say(event('town.reset', 'campaign_clocks', 'clock-1', { out_day: false, active_night: false }, { out_day: false }, { actorUserId: null }))).toBe('The town switches ended, morning.');
  });

  // Purpose: the method changed by hand to one the reader has no name for.
  it('the method changed to one with no name', () => {
    expect(say(event('expedition.method', 'expeditions', 'expedition-1', { mode: null }, { mode: 'mode-unknown' }))).toBe('You changed the exploration method.');
  });

  // Purpose (#2296): from Point to point another way of exploring is one line, the place's way; where only the method
  // changed (the place had that way already; all a player's device reads), the line says the method.
  it('a way of exploring that changed the method too', () => {
    const method = event('exploration.choose', 'expeditions', 'expedition-1', { mode: 'app:point-to-point' }, { mode: 'mode-unknown' });
    expect(say(method, event('exploration.choose', 'exploration_choices', 'choice-1', null, { place_id: 'place-unknown', way: 'wilderness', over_mark: false }))).toBe('You set the way of exploring a place to Wilderness.');
    expect(say(method)).toBe('You changed the exploration method.');
  });

  // Purpose (#2432): the GM's mark says outdoors or indoors, also when it changes a row that is there; ended, it says that
  // the mark is gone, not that the place is indoors.
  it('a place marked outdoors or indoors by hand, and the mark ended', () => {
    const mark = (before: Record<string, unknown> | null, after: Record<string, unknown>) => say(event('exploration.outdoors', 'exploration_choices', 'choice-1', before, after));
    expect(mark(null, { place_id: 'place-unknown', way: null, outdoors: true })).toBe('You marked a place as outdoors.');
    expect(mark({ outdoors: true }, { place_id: 'place-unknown', outdoors: false })).toBe('You marked a place as indoors.');
    expect(mark({ outdoors: false }, { place_id: 'place-unknown', outdoors: null })).toBe('You took the mark outdoors or indoors off a place.');
  });

  // Purpose: the answer to In a safe place? taken back.
  it('the safe place answer taken back', () => {
    expect(say(event('expedition.safePlace', 'expeditions', 'expedition-1', { ended_safe: true }, { ended_safe: null }))).toBe('You took back the answer to In a safe place?.');
  });
});

describe('reminders, checks and tables: the sentences no test read', () => {
  // Purpose: a reminder started again, changed, and stopped with no words in the change.
  it('a reminder started again, changed, or stopped without its words', () => {
    expect(say(event('reminder.edit', 'reminders', 'reminder-1', { active: false }, { label: 'Lamp oil runs low', active: true }))).toBe('You started the reminder Lamp oil runs low again.');
    expect(say(event('reminder.edit', 'reminders', 'reminder-1', { label: 'Lamp oil' }, { label: 'Lamp oil runs low' }))).toBe('You changed the reminder Lamp oil runs low.');
    expect(say(event('reminder.edit', 'reminders', 'reminder-1', { active: true }, { active: false }))).toBe('You stopped a reminder.');
  });

  // Purpose: words shown with no words on the line, and taken back with none.
  it('words shown or taken back with no words on the line', () => {
    expect(say(event('check.showWords', 'check_reveals', 'reveal-1', null, { check_result_id: 'check-1' }))).toBe('You showed the players some words.');
    expect(say(event('check.takeBackWords', 'check_reveals', 'reveal-1', { taken_back: false }, { taken_back: true }))).toBe('You took back what the players were shown.');
  });

  // Purpose: a pin with no table id says "a table".
  it('a pin with no table named', () => {
    expect(say(event('tables.pin', 'table_pins', 'pin-1', null, {}))).toBe('You pinned a table for the session.');
  });

  // Purpose: a hit's roll changed with no row's words says only that it changed.
  it('a hit roll changed without its row', () => {
    expect(say(event('check.setRoll', 'check_results', 'check-1', { roll: 5 }, { roll: null }))).toBe('You changed what a hit rolled.');
  });
});
