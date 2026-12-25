// @vitest-environment jsdom
// Roll back on the GM's Scene (#1682; docs/specs/scene-build.md, SB10; page 97, 97-G4): Advance time below zero, on the
// whole Scene over the stand-in database. Which moves go back, and what each takes with it, is tested in
// src/modules/expedition/rollBack.test.ts and src/testing/scenarios/rollBack.scenario.ts. In plain words:
//   1. It takes the clock back over whole moves, one Undo each; what those steps put on the card goes with them, and the
//      toast has no Undo.
//   2. A time inside a move sends nothing, and the sheet stays open and says why.
//   3. It stops at a move that can't go back, and the toast says how far it went and why.
//   4. Between expeditions, and in Downtime, Advance time moves the clock both ways too.
// Invented names only (hard rule 2).
import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { advanceTimeAt, openScene, type OpenScene } from '../testing/stepScene.tsx';
import { fenRules, HOUR, stepTable, TURN, underWay } from '../testing/stepWorlds.ts';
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

/** The GM's Scene, creeping in the fen on turn 1: the Lurkers' check falls due each second turn. */
async function creeping() {
  const t = stepTable(world);
  fenRules(world, t);
  await underWay(world, t, 'creep');
  return { t, s: await openScene(world, t) };
}

/** Advance time to this amount and tap its button; the record then holds that tap alone. */
async function tapAt({ user, record }: OpenScene, amount: number, unit: 'turn' | 'hour' | 'day' = 'turn') {
  const go = await advanceTimeAt(user, amount, unit);
  record.lines.length = 0;
  await user.click(go);
  await record.quiet();
}
const sheet = () => screen.queryByRole('dialog', { name: 'Advance time' });
const toast = () => document.querySelector<HTMLElement>('.toast');
const undos = (s: OpenScene) => s.record.shown().filter((l) => l === 'send event.undo').length;

describe('roll back', () => {
  // Purpose 1: three steps, the last two taken back together; the check each brought goes with it, the first's stays.
  it('takes back whole moves, one Undo each, with what they put on the card; its toast has no Undo', async () => {
    const { t, s } = await creeping();
    await tapAt(s, 2);
    await tapAt(s, 1);
    await tapAt(s, 2);
    expect([t.clock(), s.record.shown().filter((l) => l.startsWith('waiting '))]).toEqual([5 * TURN, []]);
    await tapAt(s, -3);
    expect([t.clock(), undos(s)]).toEqual([2 * TURN, 2]);
    expect(sheet()).toBeNull();
    expect(toast()!.textContent).toBe('Rolled back 3 turns');
    expect(within(toast()!).queryByRole('button', { name: 'Undo' })).toBeNull();
    // The first step's check stands, once; its own roll back takes it off.
    expect(s.record.shown()).not.toContain('waiting none');
    await tapAt(s, -2);
    expect([t.clock(), undos(s)]).toEqual([0, 1]);
    expect(s.record.shown()).toContain('waiting none');
  });

  // Purpose 2, with the pair: the same two moves in the other order give the other answer.
  it('refuses a time that ends inside a move, says why in the sheet, and sends nothing', async () => {
    const { t, s } = await creeping();
    await tapAt(s, 1);
    await tapAt(s, 3);
    await tapAt(s, -1);
    expect(within(sheet()!).getByRole('alert').textContent).toBe('The last move was 3 turns. Roll back 3 turns or more.');
    expect([t.clock(), undos(s), toast()?.textContent.startsWith('Rolled back') ?? false]).toEqual([4 * TURN, 0, false]);
    // Another amount takes the words away; the amount asked for goes back.
    await s.user.click(within(sheet()!).getByRole('button', { name: 'Less turns' }));
    expect(within(sheet()!).queryByRole('alert')).toBeNull();
    await s.user.click(within(sheet()!).getByRole('button', { name: 'Less turns' }));
    await s.user.click(within(sheet()!).getByRole('button', { name: 'Roll back 3 turns' }));
    await s.record.quiet();
    expect(t.clock()).toBe(TURN);
    await tapAt(s, -1);
    expect(t.clock()).toBe(0);
    await tapAt(s, -1);
    expect(within(sheet()!).getByRole('alert').textContent).toBe('There is no move of the clock to roll back.');
  });

  // Purpose 3: the older of the two moves also changed something that has changed since.
  it('stops at a move that cannot go back, and says how far it went and why', async () => {
    const { t, s } = await creeping();
    await tapAt(s, 2);
    const first = world.tables.events.filter((e) => e.type === 'time.advanceBy').at(-1)!;
    world.tables.events.push({ ...first, id: 'also-changed', seq: Number(first.seq) + 0.5, target_table: 'campaigns', target_id: t.campaign, before: { name: 'The Fen' }, after: { name: 'The Low Fen' } });
    await tapAt(s, 3);
    await tapAt(s, -5);
    expect([t.clock(), undos(s)]).toEqual([2 * TURN, 2]);
    expect(toast()!.textContent).toContain("Rolled back 3 turns of 5 turns, then stopped. That's changed since. Undo the later change first.");
    await tapAt(s, -2);
    expect(t.clock()).toBe(2 * TURN);
    expect(toast()!.textContent).toContain("Nothing was rolled back. That's changed since. Undo the later change first.");
  });

  // Purpose 2 (hard rule 10): the button is never dead, and two quick taps are one.
  it('at zero says what to do, and a second quick tap does nothing more', async () => {
    const { t, s } = await creeping();
    const go = await advanceTimeAt(s.user, 1);
    await s.user.click(within(sheet()!).getByRole('button', { name: 'Less turns' }));
    await s.user.click(within(sheet()!).getByRole('button', { name: 'Advance 0 turns' }));
    expect(within(sheet()!).getByRole('alert').textContent).toBe('Tap + to move the clock on, or − to roll it back.');
    await s.user.click(within(sheet()!).getByRole('button', { name: 'More turns' }));
    await s.user.dblClick(go);
    await s.record.quiet();
    expect(t.clock()).toBe(TURN);
  });
});

describe('Advance time with no expedition', () => {
  // Purpose 4: in Downtime as passing time, and in a town as an advance; each with its toast, and each rolled back.
  it.each([
    ['Downtime', 'downtime', 'time.downtime'],
    ['a town between expeditions', 'adventure', 'time.advanceBy'],
  ])('moves the clock both ways in %s', async (_where, mode, type) => {
    const t = stepTable(world);
    fenRules(world, t);
    Object.assign(world.tables.campaigns[0]!, { mode });
    world.signInAs(t.gm);
    await world.db.rpc('start_session', { campaign: t.campaign });
    const s = await openScene(world, t);
    await tapAt(s, 2, 'hour');
    expect(t.clock()).toBe(2 * HOUR);
    expect(world.tables.events.filter((e) => e.target_table === 'campaign_clocks').map((e) => e.type)).toEqual([type]);
    expect(toast()!.textContent).toContain('2 hours passed');
    await tapAt(s, -2, 'hour');
    expect(t.clock()).toBe(0);
    expect(toast()!.textContent).toBe('Rolled back 2 hours');
  });
});
