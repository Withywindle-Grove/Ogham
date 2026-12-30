// @vitest-environment jsdom
// Hit and Miss show at once on the GM's Scene (ST4, #1237; docs/specs/speed-table.md, ST4; spd-3; page 71's states,
// approved 2026-12-06), against the stand-in database. The GM's own reminders left the Scene with the ⋯ menu's
// Reminders row (#1670), and their cases with them. Purposes, in plain words:
//   1. Miss (check.record) takes the check's line off the card before the database has answered.
//   2. Hit (check.record) takes the check's line off the card before the database has answered.
//   3. A Miss the database refuses puts the line back, with the error toast in page 71's words.
//   4. A second look's Miss (check.again) takes its line off the card before the database has answered.
//   5. A row of the Encounter tile's table (check.now, #1678) closes the sheet before the database has answered.
// Invented names and rules only.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeEventTag } from '../core/eventTags.ts';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { startExpedition } from '../testing/depart.ts';
import { encounterSheet, nextStep } from '../testing/nextStep.ts';
import { openTab } from '../testing/playerTabs.ts';
import { openDue, openWaiting } from '../testing/openWaiting.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { NOT_SAVED_WORDS } from './tapShown.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.removeItem('grimoire.lastPlace');
  window.history.replaceState(null, '', '/');
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

type User = ReturnType<typeof userEvent.setup>;

/** A promise the test settles by hand. */
function deferred() {
  let settle: () => void = () => undefined;
  const promise = new Promise<void>((done) => (settle = done));
  return { promise, settle };
}

/**
 * Holds each call of the database function `name` until `release` (in order); with `refuse`, a released call answers
 * with that refusal instead of running. Every other call runs at once.
 */
function hold(name: string, refuse?: string) {
  const real = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
  const gates: (() => void)[] = [];
  vi.spyOn(world.db, 'rpc').mockImplementation(((called: string, args: unknown) => {
    if (called !== name) return real(called, args);
    const gate = deferred();
    gates.push(gate.settle);
    // The command's tag goes on the real call, so the stand-in database logs it under its command's name.
    const headers: [string, string][] = [];
    const answer = () => {
      if (refuse) return { data: null, error: { code: 'P0001', message: refuse } };
      let call = real(called, args) as { setHeader: (key: string, value: string) => unknown };
      for (const [key, value] of headers) call = call.setHeader(key, value) as typeof call;
      return call;
    };
    const held = {
      setHeader: (key: string, value: string) => {
        headers.push([key, value]);
        return held;
      },
      abortSignal: () => held,
      then: (done?: (v: unknown) => unknown, failed?: (e: unknown) => unknown) => gate.promise.then(answer).then(done, failed),
    };
    return held;
  }) as never);
  return { release: () => act(async () => gates.shift()?.()) };
}

function table() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  return { gm, campaign };
}

/** Invented setting rules: a creeping mode whose wandering check runs every 2 turns, twice in its procedure. */
function withSetting(campaign: string, gm: string) {
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', {
    exploration: {
      modes: [
        {
          id: 'creep',
          name: 'Creeping',
          step: { value: 1, unit: 'turn' },
          procedure: [
            { id: 'wander', name: 'Wandering things', icon: 'monster', kind: 'check', checkId: 'wander' },
            { id: 'listen', name: 'Listen at the dark', icon: 'monster', kind: 'check', checkId: 'wander' },
          ],
          checks: [{ id: 'wander', name: 'Wandering things', every: { value: 2, unit: 'turn' }, chance: { die: 'd6', on: [1] }, onHit: { tableChoices: ['shallows'] } }],
        },
      ],
    },
  });
  entry('table', 'shallows', 'Shallow things', { die: 'd6', rows: [{ min: 1, max: 6, result: 'Reed wraith' }] });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
}

/** A check reminder made straight in the stand-in database, as the GM (another device). */
async function madeReminder(campaign: string, gm: string, extra: Record<string, unknown> = {}) {
  world.signInAs(gm);
  const tag = encodeEventTag({ type: 'reminder.add', level: 'simple', requestId: crypto.randomUUID() });
  await world.db
    .rpc('add_reminder', { campaign, label: 'Wandering check', kind: 'check', encounter_check: false, every_value: 2, every_unit: 'turn', is_public: false, chance: { die: 'd6', on: [1] }, ...extra })
    .setHeader('x-grimoire-command', tag);
}

/** The GM's Scene with a session running. */
async function openScene(gm: string): Promise<User> {
  world.signInAs(gm);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Scene');
  await screen.findByRole('heading', { name: /^(No session yet|Downtime)$/ });
  await user.click(screen.getByRole('button', { name: 'Start session' }));
  await screen.findByText('Session 1');
  return user;
}

async function nextTurn(user: User, modeName: string, to: number) {
  await user.click(await nextStep());
  await screen.findByRole('heading', { name: `${modeName}, turn ${to}` });
}

/** The GM's check reminder due on the card: an expedition under way, at its turn 3. */
async function checkDue() {
  const { gm, campaign } = table();
  await madeReminder(campaign, gm);
  const user = await openScene(gm);
  await startExpedition(user);
  await nextTurn(user, 'Dungeon', 2);
  await nextTurn(user, 'Dungeon', 3);
  // The line is an item in Notices (notices-for-the-gm): opened there.
  await openDue(user, 'Wandering check');
  return user;
}

const due = () => screen.queryByRole('region', { name: 'Due' });
const lineShown = (name: string) => screen.queryAllByRole('button', { name }).length > 0;

describe('Hit and Miss show at once (ST4, #1237)', () => {
  // Purpose 1.
  it('Miss takes the line off the card before the database answers', async () => {
    const user = await checkDue();
    const recorded = hold('record_check');
    await user.click(within(due()!).getByRole('button', { name: 'Miss, Wandering check' }));
    await waitFor(() => expect(lineShown('Miss, Wandering check')).toBe(false));
    expect(world.tables.check_results).toHaveLength(0);
    await recorded.release();
    expect(await screen.findByText('Wandering check: a miss, next at turn 5')).toBeTruthy();
    expect(world.tables.check_results).toMatchObject([{ outcome: 'miss' }]);
  });

  // Purpose 2.
  it('Hit takes the line off the card before the database answers', async () => {
    const user = await checkDue();
    const recorded = hold('record_check');
    await user.click(within(due()!).getByRole('button', { name: 'Hit, Wandering check' }));
    await waitFor(() => expect(lineShown('Hit, Wandering check')).toBe(false));
    expect(world.tables.check_results).toHaveLength(0);
    await recorded.release();
    await waitFor(() => expect(world.tables.check_results).toMatchObject([{ outcome: 'hit' }]));
  });

  // Purpose 3.
  it("a refused Miss puts the line back, with the error toast in page 71's words", async () => {
    const user = await checkDue();
    const recorded = hold('record_check', 'Someone recorded this check first.');
    await user.click(within(due()!).getByRole('button', { name: 'Miss, Wandering check' }));
    await waitFor(() => expect(lineShown('Miss, Wandering check')).toBe(false));
    await recorded.release();
    expect(await screen.findByText(NOT_SAVED_WORDS)).toBeTruthy();
    expect(within(due()!).getByRole('button', { name: 'Miss, Wandering check' })).toBeTruthy();
    expect(screen.queryByText('Someone recorded this check first.')).toBeNull();
    expect(world.tables.check_results).toHaveLength(0);
  });

  // Purpose 4.
  it("a second look's Miss (check again) takes its line off the card before the database answers", async () => {
    const { gm, campaign } = table();
    withSetting(campaign, gm);
    const user = await openScene(gm);
    await startExpedition(user);
    await screen.findByRole('heading', { name: 'Creeping, turn 1' });
    await nextTurn(user, 'Creeping', 2);
    await nextTurn(user, 'Creeping', 3);
    // Both lines are drawn whole in Notices (notices-for-the-gm): the second look's Check again, then its Miss.
    await openWaiting(user, 'Wandering things');
    await user.click(screen.getByRole('button', { name: 'Check again, Wandering things' }));
    const misses = () => screen.queryAllByRole('button', { name: 'Miss, Wandering things' });
    await waitFor(() => expect(misses()).toHaveLength(2));
    const recorded = hold('record_check');
    await user.click(misses()[1]!);
    // The check again's line has gone: one check is left, with its Hit and Miss.
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Hit, Wandering things' })).toHaveLength(1));
    expect(world.tables.check_results).toHaveLength(0);
    await recorded.release();
    await screen.findByText(/Wandering things: a miss/);
    expect(world.tables.events.filter((e) => e.type === 'check.again')).toHaveLength(1);
  });

  // Purpose 5.
  it("a row of the Encounter tile's table (check now) closes the sheet before the database answers", async () => {
    const { gm, campaign } = table();
    withSetting(campaign, gm);
    const user = await openScene(gm);
    await startExpedition(user);
    await screen.findByRole('heading', { name: 'Creeping, turn 1' });
    const sheet = await encounterSheet();
    const recorded = hold('record_check');
    await user.click(sheet.getByRole('radio', { name: /Reed wraith/ }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Encounter' })).toBeNull());
    expect(world.tables.check_results).toHaveLength(0);
    await recorded.release();
    await waitFor(() => expect(world.tables.check_results).toMatchObject([{ name: 'Wandering things, now', outcome: 'hit' }]));
    expect(world.tables.events.find((e) => e.target_table === 'check_results')?.type).toBe('check.now');
  });
});
