// @vitest-environment jsdom
// The map of a step's effects, part 1: the clock's steps within a day (#1637, SA1 of docs/specs/scene-advance.md). The
// GM's whole Scene on the stand-in database, one case for each kind of step: what it reads before it sends, what it
// sends, what the GM sees and in what order, what is on the card after it, and its Undo. The rules move out of the
// screen after this map (SA2, SA3, SA5), and it must pass unchanged: it records only what the database and the GM see
// (src/testing/stepRecorder.ts says how a line reads). Part 2: sceneAdvanceSteps.test.tsx (a step into a new day);
// part 3: sceneAdvanceMoves.test.tsx (Move on); part 4: sceneAdvanceOrder.test.tsx (what must not change places).
// Invented names only (hard rule 2). In plain words:
//   1. Next turn shows the new time before it sends, and no toast (pts-14); it reads only the groups' plans on a dungeon
//      map before that (#1792); what it brought is on the card. Its Undo in the Log puts the time back and takes those
//      lines off the card.
//   2. Next turn from Player Actions, through the Scene's mover, does the same: one step, and no toast (#1213).
//   3. Advance by sends first and shows after; what came due is on the card and its Undo takes it off.
//   4. The next part of the day in a town, during an expedition and between two: a morning turns the town's switch off
//      and says so (the card, or the toast between expeditions).
//   5. The compact strip's step says what came due in its toast alone.
import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openTab } from '../testing/playerTabs.ts';
import { cardLines, openScene, shownButLog, tapStep, undoInLog, undoStep, type OpenScene } from '../testing/stepScene.tsx';
import { DAY, drownedMill, fenRules, stepTable, TURN, underWay } from '../testing/stepWorlds.ts';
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

/** What Undo reads before it sends: the newest clock move, and the travel days started after it. */
const UNDO_READS = ['events', 'travel_groups'];

/** An expedition under way in this way of exploring of the Fen Rules. */
async function fenTable(mode: string) {
  const t = stepTable(world);
  fenRules(world, t);
  await underWay(world, t, mode);
  return t;
}

describe('the map of a step: Next turn', () => {
  /** What Next turn sends and shows, from the band or through the mover. */
  const NEXT_TURN = ['band Creeping, turn 2', 'send time.advance', 'saved time.advance'];
  const NEXT_TURN_UNDONE = ['send event.undo', 'saved event.undo', 'band Creeping, turn 1'];

  // Purpose 1.
  it('shows the time at the tap, sends, and says nothing; its Undo in the Log puts the time back', async () => {
    const t = await fenTable('creep');
    const s = await openScene(world, t);
    await tapStep(s, 'Next turn');
    expect(s.record.shown()).toEqual(NEXT_TURN);
    // The plans alone (#1792): with none standing, nothing more is read.
    expect(s.record.readsBefore('send time.advance')).toEqual(['group_plans_now']);
    expect(s.record.readsAfter('saved time.advance')).toContain('scene_for_gm');
    expect(t.clock()).toBe(TURN);
    await undoInLog(s);
    expect(shownButLog(s)).toEqual(NEXT_TURN_UNDONE);
    expect(s.record.readsAfter('saved event.undo')).toContain('scene_for_gm');
    expect(t.clock()).toBe(0);
    expect(await cardLines(s.user)).toEqual([]);
  });

  // Purpose 1 (the card): two turns on, the Lurkers fall due with no toast; undone from the Log, their line is gone and
  // the first turn stands, as the toast's Undo left it.
  it('puts what came due on the card with no toast; its Undo in the Log takes the line off again', async () => {
    const t = await fenTable('creep');
    const s = await openScene(world, t);
    await tapStep(s, 'Next turn');
    await tapStep(s, 'Next turn');
    expect(s.record.shown().filter((l) => /^(waiting|toast) /.test(l))).toEqual(['waiting Notices, 1 waiting']);
    expect(await cardLines(s.user)).toEqual(['Lurkers']);
    await undoInLog(s);
    expect(shownButLog(s)).toEqual(['send event.undo', 'saved event.undo', 'band Creeping, turn 2', 'waiting none']);
    expect(await cardLines(s.user)).toEqual([]);
    expect(t.clock()).toBe(TURN);
  });

  // Purpose 2 (#1213): the GM's Player Actions sheet on the place page asks the Scene's mover for the band's Next turn.
  it('through the Scene’s mover: Player Actions’ Next turn moves the clock one step, with no toast', async () => {
    const t = stepTable(world);
    fenRules(world, t);
    drownedMill(world, t, await underWay(world, t, 'creep'));
    const s = await openScene(world, t);
    await s.user.click(within(screen.getByRole('group', { name: 'This turn' })).getByRole('button', { name: /ready|No one/ }));
    const sheet = within(await screen.findByRole('dialog'));
    await s.record.quiet();
    s.record.lines.length = 0;
    await s.user.click(sheet.getByRole('button', { name: 'Next turn' }));
    await s.record.quiet();
    expect(s.record.shown()).toEqual(NEXT_TURN);
    expect(t.clock()).toBe(TURN);
  });
});

describe('the map of a step: Advance by', () => {
  /** Advance by 20 minutes (two turns: the Lurkers' check falls due). */
  async function advanceBy20({ user, record }: OpenScene) {
    await user.click(screen.getByRole('button', { name: 'Time options' }));
    await user.click(screen.getByRole('button', { name: 'Advance by' }));
    const by = within(screen.getByRole('dialog', { name: 'Advance by…' }));
    await user.type(by.getByLabelText('How much'), '20');
    record.lines.length = 0;
    await user.click(by.getByRole('button', { name: 'Advance 20 minutes' }));
    await record.quiet();
  }

  // Purpose 3.
  it('sends first; the card’s line, its toast and the time follow; Undo takes the line off', async () => {
    const t = await fenTable('creep');
    const s = await openScene(world, t);
    await advanceBy20(s);
    expect(s.record.shown()).toEqual(['send time.advanceBy', 'saved time.advanceBy', 'waiting Notices, 1 waiting', 'toast Turn 3. [Undo]', 'band Creeping, turn 3']);
    expect(s.record.readsBefore('send time.advanceBy')).toEqual([]);
    expect(t.clock()).toBe(2 * TURN);
    await undoStep(s);
    expect(s.record.shown()).toEqual(['toast none', 'send event.undo', 'saved event.undo', 'band Creeping, turn 1', 'waiting none']);
    expect(s.record.readsBefore('send event.undo')).toEqual(UNDO_READS);
    expect(t.clock()).toBe(0);
  });

  // Purpose 3 (the card's line, by its title: opening the card closes the toast, so it is a case of its own).
  it('puts what came due on the card', async () => {
    const s = await openScene(world, await fenTable('creep'));
    await advanceBy20(s);
    expect(await cardLines(s.user)).toEqual(['Lurkers']);
  });
});

describe('the map of a step: the next part of the day in a town', () => {
  /** A town at night (day 2, midnight), the party out and about: the next part of the day is the morning. */
  async function townAtNight() {
    const t = stepTable(world);
    fenRules(world, t);
    Object.assign(world.tables.campaigns[0]!, { out_day: true });
    world.tables.campaign_clocks[0]!.seconds = DAY;
    await underWay(world, t, 'town');
    return t;
  }
  const outAndAbout = () => world.tables.campaigns[0]!.out_day;
  /** Two requests of one step and one Undo: the clock, then the town's switches. */
  const TO_MORNING = ['send time.partOfDay', 'saved time.partOfDay', 'send town.reset', 'saved town.reset'];

  // Purpose 4 (during an expedition).
  it('during an expedition: the morning ends Out and about, a line on the card; Undo puts it back', async () => {
    const t = await townAtNight();
    const s = await openScene(world, t);
    await tapStep(s, 'Next part of day');
    expect(s.record.shown()).toEqual([...TO_MORNING, 'waiting Notices, 1 waiting', 'toast Morning. [Undo]', 'band Market town, morning']);
    expect(s.record.readsBefore('send time.partOfDay')).toEqual([]);
    expect(t.clock()).toBeGreaterThan(DAY);
    expect(outAndAbout()).toBe(false);
    await undoStep(s);
    expect(s.record.shown()).toEqual(['toast none', 'send event.undo', 'saved event.undo', 'band Market town, night', 'waiting none']);
    expect(t.clock()).toBe(DAY);
    expect(outAndAbout()).toBe(true);
  });

  // Purpose 4 (the card's line, by its title).
  it('during an expedition: the card names the ended switch', async () => {
    const s = await openScene(world, await townAtNight());
    await tapStep(s, 'Next part of day');
    expect(await cardLines(s.user)).toEqual(['Out and about ended, morning']);
  });

  // Purpose 4 (between two expeditions).
  it('between expeditions: the toast says the switch ended, and nothing goes on the card', async () => {
    const t = await townAtNight();
    Object.assign(world.tables.expeditions[0]!, { ended_at: DAY });
    const s = await openScene(world, t);
    await tapStep(s, 'Advance time');
    expect(s.record.shown()).toEqual([...TO_MORNING, 'toast Morning, Out and about ended, morning [Undo]', 'band Market town, morning']);
    expect(t.clock()).toBeGreaterThan(DAY);
    expect(outAndAbout()).toBe(false);
    await undoStep(s);
    expect(s.record.shown()).toEqual(['toast none', 'send event.undo', 'saved event.undo', 'band Market town, night']);
    // No expedition, so no travel day to look for.
    expect(s.record.readsBefore('send event.undo')).toEqual(['events']);
    expect(t.clock()).toBe(DAY);
    expect(outAndAbout()).toBe(true);
  });
});

describe('the map of a step: the compact strip', () => {
  // Purpose 5.
  it('shows no time at the tap; its toast says what came due, and Undo takes back that step alone', async () => {
    const t = await fenTable('creep');
    const s = await openScene(world, t);
    await openTab(s.user, 'Players');
    await s.record.quiet();
    s.record.lines.length = 0;
    await tapStep(s, 'Next turn');
    expect(s.record.shown()).toEqual(['send time.advance', 'saved time.advance', 'toast Next turn, nothing due [Undo]']);
    s.record.lines.length = 0;
    await tapStep(s, 'Next turn');
    expect(s.record.shown()).toEqual(['toast none', 'send time.advance', 'saved time.advance', 'toast Next turn, 1 thing on the card [Undo]']);
    await undoStep(s);
    expect(s.record.shown()).toEqual(['toast none', 'send event.undo', 'saved event.undo']);
    expect(t.clock()).toBe(TURN);
  });
});
