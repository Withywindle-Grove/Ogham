// @vitest-environment jsdom
// The map of a step's effects, part 2: a step into a new day (#1637, SA1 of docs/specs/scene-advance.md). The GM's whole
// Scene on the stand-in database; part 1, sceneAdvanceMap.test.tsx, says how the map is made and where its other parts
// are. Invented names only (hard rule 2). In plain words:
//   1. A new day with travel reads the day's travel, starts the day with the clock, and shows no toast (pts-14); its
//      Undo in the Log takes back both.
//   2. A step over the night check stops: a line on the card, nothing sent; the same tap again goes on, and a check
//      already answered on another device doesn't stop it.
//   3. "Which season?" saves the start first, then steps. Next day's Undo in the Log takes back the clock, and the start
//      keeps a log line of its own; the toast of Advance time takes back both with one Undo, the clock first.
//   4. A split party's new day starts each group's travel day, and puts each group's lines on the card.
import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { timeOption } from '../testing/depart.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openDue } from '../testing/openWaiting.ts';
import { nextStep } from '../testing/nextStep.ts';
import { advanceADay, cardLines, openScene, shownButLog, tapStep, undoInLog, undoStep } from '../testing/stepScene.tsx';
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

/** What a new day's travel is worked out from, read before the step is sent. */
const TRAVEL_READS = ['travel_groups', 'travel_group_secrets', 'group_lost', 'weather_rolls', 'carrier_loads', 'campaigns'];

/** What a closing camp's night is worked out from (#2777), read before the step is sent: only when a camp closes. */
const SLEEPER_READS = ['inventory_lines', 'actors', 'character_play', 'patron_standings', 'locations'];

/** The party on the Fen trek (days), each group's first travel day started. */
async function trekTable({ split = false }: { split?: boolean } = {}) {
  const t = stepTable(world, { split });
  fenTrekRules(world, t);
  await underWay(world, t, 'fen-trek');
  await firstDay(world, t, split ? [1, 2] : [1]);
  return t;
}

describe('the map of a step: a new day with travel', () => {
  // Purpose 1.
  it('the day starts with the clock and no toast, and one Undo in the Log takes back both', async () => {
    const t = await trekTable();
    const s = await openScene(world, t);
    await tapStep(s, 'Next day');
    expect(s.record.shown()).toEqual(['band Fen trek, day 2', 'send time.advance', 'saved time.advance', 'waiting Notices, 3 waiting']);
    expect(s.record.readsBefore('send time.advance')).toEqual(TRAVEL_READS);
    expect([t.clock(), t.travelDays()]).toEqual([DAY, ['1: 1']]);
    await undoInLog(s);
    expect(shownButLog(s)).toEqual(['send event.undo', 'saved event.undo', 'band Fen trek, day 1', 'waiting none']);
    expect([t.clock(), t.travelDays()]).toEqual([0, ['1: 0']]);
  });
});

describe('the map of a step: the night check', () => {
  const STOPPED = 'toast The night check first, then Next day again [Undo]';
  /** The Scene with the evening's camp made, the record empty. */
  async function inCamp(t: Awaited<ReturnType<typeof trekTable>>) {
    const s = await openScene(world, t);
    await timeOption(s.user, 'Camp');
    await s.record.quiet();
    s.record.lines.length = 0;
    return s;
  }

  // Purpose 2 (the stop, and its Undo).
  it('stops with the check on the card and nothing sent; its Undo takes the line off and sends nothing', async () => {
    const t = await trekTable();
    const s = await inCamp(t);
    await tapStep(s, 'Next day');
    expect(s.record.shown()).toEqual(['waiting Notices, 1 waiting', STOPPED]);
    // The checks recorded lately, so one answered on another device counts; no travel is read.
    expect(s.record.readsBefore()).toEqual(['check_results']);
    expect(t.clock()).toBe(0);
    await undoStep(s);
    expect(s.record.shown()).toEqual(['waiting none', 'toast none']);
  });

  // Purpose 2 (the same tap again).
  it('the same tap again goes on: the clock, the camp and the day, with the night check on the card once', async () => {
    const t = await trekTable();
    const s = await inCamp(t);
    await tapStep(s, 'Next day');
    s.record.lines.length = 0;
    await tapStep(s, 'Next day');
    expect(s.record.shown()).toEqual([
      // The stop's toast stands on for its own time: a tap elsewhere closes none (std-49).
      'band Fen trek, day 2',
      // Two requests of one command and one Undo: the clock, then the evening's camp.
      'send time.advance',
      'saved time.advance',
      'send time.advance',
      'saved time.advance',
      'waiting Notices, 4 waiting',
    ]);
    expect(s.record.readsBefore('send time.advance')).toEqual(['check_results', ...SLEEPER_READS, ...TRAVEL_READS]);
    expect(t.clock()).toBe(DAY);
    expect(await cardLines(s.user)).toEqual(['Weather: to roll', 'Prowlers', 'Going astray', "Camp, didn't eat: Ash, Wren"]);
  });

  // Purpose 2 (story 6): the other device is the Scene opened anew, which remembers no stop of its own.
  it('already answered on another device: the step goes on at the first tap', async () => {
    const t = await trekTable();
    const there = await inCamp(t);
    await tapStep(there, 'Next day');
    await there.user.click((await openDue(there.user, 'Prowlers')).getByRole('button', { name: /^Miss, Prowlers/ }));
    await there.record.quiet();
    cleanup();
    const here = await openScene(world, t);
    await tapStep(here, 'Next day');
    expect(here.record.shown().slice(0, 2)).toEqual(['band Fen trek, day 2', 'send time.advance']);
    expect(here.record.shown()).not.toContain(STOPPED);
    expect(t.clock()).toBe(DAY);
  });
});

describe('the map of a step: "Which season?"', () => {
  const start = () => (world.tables.campaigns[0]!.settings as Record<string, unknown>).calendarStart;

  // Purpose 3.
  it('the start is saved, then the step, with no toast; the Log takes back the clock, and the start stays', async () => {
    const t = stepTable(world);
    fenRules(world, t);
    await underWay(world, t, 'wade');
    const s = await openScene(world, t);
    await s.user.click(await nextStep('Next day'));
    const ask = within(await screen.findByRole('dialog', { name: 'Which season?' }));
    expect(s.record.shown()).toEqual([]);
    await s.user.click(ask.getByRole('button', { name: 'Summer' }));
    await s.record.quiet();
    expect(s.record.shown()).toEqual([
      'send campaign.update',
      'saved campaign.update',
      'band Wading, day 2',
      'send time.advance',
      'saved time.advance',
      'waiting Notices, 1 waiting',
    ]);
    expect([t.clock(), start()]).toEqual([DAY, { month: 1, day: 28 }]);
    await undoInLog(s);
    expect(shownButLog(s)).toEqual(['send event.undo', 'saved event.undo', 'band Wading, day 1', 'waiting none']);
    expect([t.clock(), start()]).toEqual([0, { month: 1, day: 28 }]);
  });

  // Purpose 3 (one Undo for both, where the toast stays).
  it('Advance time into the season: one Undo takes back the clock, then the start', async () => {
    const t = stepTable(world);
    fenRules(world, t);
    await underWay(world, t, 'wade');
    const s = await openScene(world, t);
    await advanceADay(s);
    await s.user.click(within(await screen.findByRole('dialog', { name: 'Which season?' })).getByRole('button', { name: 'Summer' }));
    await s.record.quiet();
    expect([t.clock(), start()]).toEqual([DAY, { month: 1, day: 28 }]);
    await undoStep(s);
    expect(s.record.shown().filter((l) => /^(send|saved) /.test(l))).toEqual(['send event.undo', 'saved event.undo', 'send event.undo', 'saved event.undo']);
    expect([t.clock(), start()]).toEqual([0, undefined]);
    expect(world.tables.events.filter((e) => e.reverts_event_id).map((e) => e.target_table)).toEqual(['campaign_clocks', 'campaigns']);
  });
});

describe('the map of a step: a split party', () => {
  // Purpose 4.
  it('both groups’ days start with the clock and no toast, and one Undo in the Log takes back all', async () => {
    const t = await trekTable({ split: true });
    const s = await openScene(world, t);
    await tapStep(s, 'Next day');
    expect(s.record.shown()).toEqual(['band Fen trek, day 2', 'send time.advance', 'saved time.advance', 'waiting Notices, 5 waiting']);
    expect([t.clock(), t.travelDays()]).toEqual([DAY, ['1: 1', '2: 1']]);
    await undoInLog(s);
    expect(shownButLog(s)).toEqual(['send event.undo', 'saved event.undo', 'band Fen trek, day 1', 'waiting none']);
    expect([t.clock(), t.travelDays()]).toEqual([0, ['1: 0', '2: 0']]);
  });

  // Purpose 4 (the card).
  it('a check is on the card once for each group', async () => {
    const s = await openScene(world, await trekTable({ split: true }));
    await tapStep(s, 'Next day');
    expect(await cardLines(s.user)).toEqual(['Weather: to roll', 'Going astray, Group 1', 'Going astray, Group 2', 'Prowlers, Group 1', 'Prowlers, Group 2']);
  });
});
