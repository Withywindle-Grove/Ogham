// @vitest-environment jsdom
// The map of a step's effects, part 4: what must not change places (#1637, SA1 of docs/specs/scene-advance.md; its
// "Order rules get a pair of cases"). The GM's whole Scene on the stand-in database, with one answer held back or
// failing, so a wrong order gives a different record. Part 1, sceneAdvanceMap.test.tsx, says how the map is made and
// where its other parts are. Invented names only (hard rule 2). In plain words:
//   1. Next day hands its command over before the travel morning has been read: the new day shows while that read is
//      still out; the request itself goes once the read has answered, with the travel days in it.
//   2. A travel morning that can't be read still moves the clock, and the toast says the day's travel didn't start: the
//      one message a Next day keeps (pts-14).
//   3. Undo puts the clock back first, then the travel days the card started after the step (Advance time's toast).
//   4. Undone from the Log, a Next day whose travel day the card started takes the clock back; that day keeps its own
//      line and its own Undo there.
//   5. A refusal: the time goes back, its reason shows from the button, and nothing goes on the card; a step the
//      setting rules don't say is refused before anything is sent.
//   6. A day whose travel can't be read once the clock has moved still says that it passed, with Undo, and puts its
//      checks on the card (#1706).
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { nextStep } from '../testing/nextStep.ts';
import { advanceADay, cardLines, openScene, tapStep, undoInLog, undoStep } from '../testing/stepScene.tsx';
import { DAY, fenRules, fenTrekRules, firstDay, stepTable, TURN, underWay } from '../testing/stepWorlds.ts';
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

/** The party of one group on the Fen trek (days), its first travel day started. */
async function trek() {
  const t = stepTable(world);
  fenTrekRules(world, t);
  await underWay(world, t, 'fen-trek');
  await firstDay(world, t, [1]);
  return { t, ...(await openScene(world, t)) };
}

describe('the order of a step: the command and the travel morning', () => {
  // Purpose 1: a step that waited for the read before its command would show no new day while the read is out.
  it('hands the command over before the travel morning is read; the request waits for the days', async () => {
    const { t, user, record } = await trek();
    const answer = record.hold('travel_groups');
    await user.click(await nextStep('Next day'));
    await record.quiet();
    expect(record.shown()).toEqual(['band Fen trek, day 2']);
    expect(record.readsBefore()).toContain('travel_groups');
    answer();
    await record.quiet();
    expect(record.shown().slice(1, 3)).toEqual(['send time.advance', 'saved time.advance']);
    expect([t.clock(), t.travelDays()]).toEqual([DAY, ['1: 1']]);
  });

  // Purpose 2.
  it('moves the clock when the travel morning can’t be read, and its toast says the travel didn’t start', async () => {
    const { t, user, record } = await trek();
    record.breakNext('weather_rolls');
    await user.click(await nextStep('Next day'));
    await record.quiet();
    expect(t.clock()).toBe(DAY);
    expect(record.shown().filter((l) => l.startsWith('toast '))).toEqual(["toast The day's travel didn't start: the travel couldn't be read."]);
  });

  // Purpose 6: the read of the travel days as they started is the one after the answer, so it breaks only then.
  async function unreadDay() {
    const { t, ...s } = await trek();
    const answer = s.record.hold('time.advanceBy');
    await advanceADay(s);
    s.record.breakNext('travel_groups');
    answer();
    await s.record.quiet();
    return { t, s };
  }

  // Purpose 6.
  it('says that the day passed when its travel can’t be read after the answer, and one Undo takes back the day', async () => {
    const { t, s } = await unreadDay();
    expect([t.clock(), t.travelDays()]).toEqual([DAY, ['1: 1']]);
    expect(s.record.shown()).toContain("toast 1 day passed. The day's travel couldn't be read. [Undo]");
    await undoStep(s);
    expect([t.clock(), t.travelDays()]).toEqual([0, ['1: 0']]);
  });

  // Purpose 6 (the checks).
  it('puts the day’s checks on the card when its travel can’t be read after the answer', async () => {
    const { s } = await unreadDay();
    expect(await cardLines(s.user)).toEqual(['Weather: to roll', 'Going astray', 'Prowlers']);
  });
});

describe('the order of a step: Undo', () => {
  // Purpose 3: with the travel morning unread, the travel card starts the day itself, in a request of its own.
  it('from the toast: takes back the clock first, then the travel day the card started after the step', async () => {
    const { t, ...s } = await trek();
    s.record.breakNext('weather_rolls');
    await advanceADay(s);
    expect(t.travelDays()).toEqual(['1: 1']);
    expect(s.record.shown().filter((l) => /^(send|saved) /.test(l))).toEqual(['send time.advanceBy', 'saved time.advanceBy', 'send travel.dayStart', 'saved travel.dayStart']);
    await undoStep(s);
    expect(s.record.shown().filter((l) => /^(send|saved) /.test(l))).toEqual(['send event.undo', 'saved event.undo', 'send event.undo', 'saved event.undo']);
    expect(world.tables.events.filter((e) => e.reverts_event_id).map((e) => e.target_table)).toEqual(['campaign_clocks', 'travel_groups']);
    expect([t.clock(), t.travelDays()]).toEqual([0, ['1: 0']]);
  });

  // Purpose 4: the same step as Next day, with no toast: the Log's Undo is the clock's request alone.
  it('from the Log: takes back the clock; the travel day the card started keeps its own line and Undo', async () => {
    const { t, ...s } = await trek();
    s.record.breakNext('weather_rolls');
    await tapStep(s, 'Next day');
    expect([t.clock(), t.travelDays()]).toEqual([DAY, ['1: 1']]);
    await undoInLog(s);
    expect(world.tables.events.filter((e) => e.reverts_event_id).map((e) => e.target_table)).toEqual(['campaign_clocks']);
    expect([t.clock(), t.travelDays()]).toEqual([0, ['1: 1']]);
  });
});

describe('the order of a step: a refusal', () => {
  // Purpose 5: another device moved the clock meanwhile.
  it('from an old clock: the time goes back, the latest shows, and the button says why', async () => {
    const t = stepTable(world);
    fenRules(world, t);
    await underWay(world, t, 'creep');
    const { user, record } = await openScene(world, t);
    Object.assign(world.tables.campaign_clocks[0]!, { seconds: 2 * TURN, version: 9 });
    await user.click(await nextStep());
    await record.quiet();
    const shown = record.shown();
    expect(shown.slice(0, 4)).toEqual(['band Creeping, turn 2', 'send time.advance', 'refused time.advance', 'band Creeping, turn 1']);
    expect(shown.slice(4).sort()).toEqual(['band Creeping, turn 3', "tip That's changed since. Here's the latest."]);
    expect(t.clock()).toBe(2 * TURN);
  });

  // Purpose 5: a step the app can't work out.
  it('a step the setting rules don’t say: refused with its reason, and nothing is read or sent', async () => {
    const t = stepTable(world);
    fenRules(world, t);
    await underWay(world, t, 'drift');
    const { user, record } = await openScene(world, t);
    await user.click(await nextStep(/^Next /));
    await record.quiet();
    expect(record.lines).toEqual(["tip This mode's step can't be read. Check its setting rules."]);
    expect(t.clock()).toBe(0);
  });
});
