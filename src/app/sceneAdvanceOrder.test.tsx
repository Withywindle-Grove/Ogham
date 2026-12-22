// @vitest-environment jsdom
// The map of a step's effects, part 4: what must not change places (#1637, SA1 of docs/specs/scene-advance.md; its
// "Order rules get a pair of cases"). The GM's whole Scene on the stand-in database, with one answer held back or
// failing, so a wrong order gives a different record. Part 1, sceneAdvanceMap.test.tsx, says how the map is made and
// where its other parts are. Invented names only (hard rule 2). In plain words:
//   1. Next day hands its command over before the travel morning has been read: the new day shows while that read is
//      still out; the request itself goes once the read has answered, with the travel days in it.
//   2. A travel morning that can't be read still moves the clock, and the toast says the day's travel didn't start.
//   3. Undo tapped before the answer shows the time back at once, and is sent only after the step has finished.
//   4. The same when a read of the step throws: the Undo still runs.
//   5. Undo puts the clock back first, then the travel days the card started after the step.
//   6. A refusal: the time goes back, its reason shows from the button, and nothing goes on the card; a step the
//      setting rules don't say is refused before anything is sent.
import { cleanup, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { band, cardLines, openScene, toastUndo } from '../testing/stepScene.tsx';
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

type Listener = (reason: unknown) => void;
const node = (globalThis as unknown as { process: Record<'on' | 'off', (event: string, listener: Listener) => void> & { listeners: (event: string) => Listener[] } }).process;

/**
 * Runs `work` with the dropped connection's own error let through where nothing in the app takes it: today a read that
 * throws after the answer leaves the step's promise rejected, unheard. The test asks only that the Undo runs, so it
 * holds too once something takes the error. Any other unheard error still fails.
 */
async function lettingThroughTheDrop(work: () => Promise<void>): Promise<void> {
  const kept = node.listeners('unhandledRejection');
  const others: unknown[] = [];
  const note: Listener = (reason) => {
    if (!(reason instanceof Error && reason.message === 'Failed to fetch')) others.push(reason);
  };
  for (const listener of kept) node.off('unhandledRejection', listener);
  node.on('unhandledRejection', note);
  try {
    await work();
    expect(others).toEqual([]);
  } finally {
    node.off('unhandledRejection', note);
    for (const listener of kept) node.on('unhandledRejection', listener);
  }
}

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
    await user.click(band().getByRole('button', { name: 'Next day' }));
    await record.quiet();
    expect(record.shown()).toEqual(['band Fen trek, day 2', 'toast Fen trek, day 2. [Undo]']);
    expect(record.readsBefore()).toContain('travel_groups');
    answer();
    await record.quiet();
    expect(record.shown().slice(2, 4)).toEqual(['send time.advance', 'saved time.advance']);
    expect([t.clock(), t.travelDays()]).toEqual([DAY, ['1: 1']]);
  });

  // Purpose 2.
  it('moves the clock when the travel morning can’t be read, and its toast says the travel didn’t start', async () => {
    const { t, user, record } = await trek();
    record.breakNext('weather_rolls');
    await user.click(band().getByRole('button', { name: 'Next day' }));
    await record.quiet();
    expect(t.clock()).toBe(DAY);
    expect(record.shown().filter((l) => l.startsWith('toast '))).toEqual([
      'toast Fen trek, day 2. [Undo]',
      "toast Fen trek, day 2. The day's travel didn't start: the travel couldn't be read. [Undo]",
    ]);
  });
});

describe('the order of a step: Undo', () => {
  // Purpose 3: the step's last read (the travel days it started) is held, so an Undo that did not wait would be sent
  // while the step is still putting its lines on the card.
  it('tapped before the answer: the time goes back at once, and the Undo is sent only after the step has finished', async () => {
    const { t, user, record } = await trek();
    const saved = record.hold('time.advance');
    await user.click(band().getByRole('button', { name: 'Next day' }));
    await waitFor(() => expect(record.shown()).toContain('send time.advance'));
    await user.click(toastUndo());
    expect(record.shown()).toEqual(['band Fen trek, day 2', 'toast Fen trek, day 2. [Undo]', 'send time.advance', 'band Fen trek, day 1', 'toast none']);
    const finished = record.hold('travel_group_secrets');
    saved();
    await record.quiet();
    expect(record.shown()).toContain('saved time.advance');
    expect(record.shown()).not.toContain('send event.undo');
    finished();
    await record.quiet();
    const after = record.shown();
    expect(after.filter((l) => /^(send|saved|toast) /.test(l)).slice(-2)).toEqual(['send event.undo', 'saved event.undo']);
    // The step's own toast never comes: its Undo was tapped already.
    expect(after.filter((l) => l.startsWith('toast Day 2'))).toEqual([]);
    expect([t.clock(), t.travelDays()]).toEqual([0, ['1: 0']]);
    expect(await cardLines(user)).toEqual([]);
  });

  // Purpose 4.
  it('tapped before the answer, and a read of the step throws: the Undo still runs', async () => {
    const { t, user, record } = await trek();
    const saved = record.hold('time.advance');
    await user.click(band().getByRole('button', { name: 'Next day' }));
    await waitFor(() => expect(record.shown()).toContain('send time.advance'));
    await user.click(toastUndo());
    // The step's first read once its answer is in: the travel days as they started.
    record.breakNext('travel_group_secrets');
    await lettingThroughTheDrop(async () => {
      saved();
      await waitFor(() => expect(record.shown()).toContain('saved event.undo'));
      await record.quiet();
    });
    expect([t.clock(), t.travelDays()]).toEqual([0, ['1: 0']]);
  });

  // Purpose 5: with the travel morning unread, the travel card starts the day itself, in a request of its own.
  it('takes back the clock first, then the travel day the card started after the step', async () => {
    const { t, user, record } = await trek();
    record.breakNext('weather_rolls');
    await user.click(band().getByRole('button', { name: 'Next day' }));
    await waitFor(() => expect(t.travelDays()).toEqual(['1: 1']));
    await record.quiet();
    expect(record.shown().filter((l) => /^(send|saved) /.test(l))).toEqual(['send time.advance', 'saved time.advance', 'send travel.dayStart', 'saved travel.dayStart']);
    record.lines.length = 0;
    await user.click(toastUndo());
    await record.quiet();
    expect(record.shown().filter((l) => /^(send|saved) /.test(l))).toEqual(['send event.undo', 'saved event.undo', 'send event.undo', 'saved event.undo']);
    expect(world.tables.events.filter((e) => e.reverts_event_id).map((e) => e.target_table)).toEqual(['campaign_clocks', 'travel_groups']);
    expect([t.clock(), t.travelDays()]).toEqual([0, ['1: 0']]);
  });
});

describe('the order of a step: a refusal', () => {
  // Purpose 6: another device moved the clock meanwhile.
  it('from an old clock: the time goes back, the latest shows, and the button says why', async () => {
    const t = stepTable(world);
    fenRules(world, t);
    await underWay(world, t, 'creep');
    const { user, record } = await openScene(world, t);
    Object.assign(world.tables.campaign_clocks[0]!, { seconds: 2 * TURN, version: 9 });
    await user.click(band().getByRole('button', { name: 'Next turn' }));
    await record.quiet();
    const shown = record.shown();
    expect(shown.slice(0, 5)).toEqual(['band Creeping, turn 2', 'toast Creeping, turn 2. [Undo]', 'send time.advance', 'refused time.advance', 'band Creeping, turn 1']);
    expect(shown.slice(5).sort()).toEqual(['band Creeping, turn 3', "tip That's changed since. Here's the latest."]);
    expect(t.clock()).toBe(2 * TURN);
  });

  // Purpose 6: a step the app can't work out.
  it('a step the setting rules don’t say: refused with its reason, and nothing is read or sent', async () => {
    const t = stepTable(world);
    fenRules(world, t);
    await underWay(world, t, 'drift');
    const { user, record } = await openScene(world, t);
    await user.click(band().getByRole('button', { name: /^Next / }));
    await record.quiet();
    expect(record.lines).toEqual(["tip This mode's step can't be read. Check its setting rules."]);
    expect(t.clock()).toBe(0);
  });
});
