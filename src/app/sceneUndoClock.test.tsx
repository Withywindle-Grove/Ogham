// @vitest-environment jsdom
// What the Scene does with the answer of a step's Undo (#1639, SA3 of docs/specs/scene-advance.md); the Undo's rules are
// tested in src/modules/expedition/clockUndo.test.ts. The step is Advance time, whose toast keeps its Undo (Next turn and
// Next day have none: pts-14). The GM's whole Scene on the stand-in database. In plain words:
//   1. The season set for a step stays set when the clock can't go back.
//   2. A travel day that can't go back is said in a toast, and the clock is back.
// Invented names only (hard rule 2).
import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { advanceADay, openScene, undoStep } from '../testing/stepScene.tsx';
import { DAY, fenRules, fenTrekRules, firstDay, stepTable, underWay } from '../testing/stepWorlds.ts';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** A later change to a row from another device: its log line, and the row as it then stands. */
function changedElsewhere(row: Record<string, unknown>, table: string, type: string, change: Record<string, number>) {
  const seq = Math.max(...world.tables.events.map((e) => Number(e.seq))) + 1;
  const before = Object.fromEntries(Object.keys(change).map((key) => [key, row[key]]));
  world.tables.events.push({ id: `event-${seq}`, seq, campaign_id: row.campaign_id, type, level: 'simple', actor_user_id: 'another-gm', target_table: table, target_id: row.id ?? row.campaign_id, before, after: change, fiat: false, reason: null, reverts_event_id: null, audience: 'table', owner_user_id: null, reveal_at: 'now', request_id: null, created_at: new Date().toISOString() });
  Object.assign(row, change);
}

describe('the answer of a step’s Undo on the Scene', () => {
  // Purpose 1: the step and the season share one Undo; the season's part runs only once the clock is back.
  it('keeps the season set for the step when the clock can’t go back', async () => {
    const t = stepTable(world);
    fenRules(world, t);
    await underWay(world, t, 'wade');
    const s = await openScene(world, t);
    await advanceADay(s);
    await s.user.click(within(await screen.findByRole('dialog', { name: 'Which season?' })).getByRole('button', { name: 'Summer' }));
    await s.record.quiet();
    changedElsewhere(world.tables.campaign_clocks.find((c) => c.campaign_id === t.campaign)!, 'campaign_clocks', 'time.set', { seconds: 2 * DAY });
    await undoStep(s);
    expect(s.record.shown().filter((l) => l.startsWith('send '))).toEqual(['send event.undo']);
    expect(document.body.textContent).toContain("That's changed since. Undo the later change first.");
    expect([t.clock(), (world.tables.campaigns[0]!.settings as Record<string, unknown>).calendarStart]).toEqual([2 * DAY, { month: 1, day: 28 }]);
  });

  // Purpose 2: with the travel morning unread, the travel card starts the day in a request of its own; that day has
  // changed since, so it stays, and the toast says it with the reason.
  it('says in a toast which travel day stays, with the clock back', async () => {
    const t = stepTable(world);
    fenTrekRules(world, t);
    await underWay(world, t, 'fen-trek');
    await firstDay(world, t, [1]);
    const s = await openScene(world, t);
    s.record.breakNext('weather_rolls');
    await advanceADay(s);
    expect([t.clock(), t.travelDays()]).toEqual([DAY, ['1: 1']]);
    const started = world.tables.events.filter((e) => e.type === 'travel.dayStart' && e.target_table === 'travel_groups').at(-1)!;
    // A change since to something the day's start set, whatever that is on this trek.
    const key = Object.keys(started.after as Record<string, unknown>).find((k) => ['total', 'spent', 'day'].includes(k))!;
    const row = world.tables.travel_groups[0]!;
    changedElsewhere(row, 'travel_groups', 'travel.setBudget', { [key]: Number(row[key]) + 1 });
    await undoStep(s);
    expect(document.querySelector('.toast')?.textContent).toContain("Put the clock back, but the party's travel stays: That's changed since. Undo the later change first.");
    expect(t.clock()).toBe(0);
  });
});
