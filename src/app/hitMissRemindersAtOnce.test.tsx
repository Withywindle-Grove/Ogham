// @vitest-environment jsdom
// Hit, Miss and the GM's reminders show at once on his Scene (ST4, #1237; docs/specs/speed-table.md, ST4; spd-3; page
// 71's states, approved 2026-12-06), against the stand-in database. Purposes, in plain words:
//   1. Miss (check.record) takes the check's line off the card before the database has answered.
//   2. Hit (check.record) takes the check's line off the card before the database has answered.
//   3. A Miss the database refuses puts the line back, with the error toast in page 71's words.
//   4. A second look's Miss (check.again) takes its line off the card before the database has answered.
//   5. Encounter check's Miss (check.now) takes its line off the card before the database has answered.
//   6. "Make the reminder" (reminder.add) shows the reminder on the Reminders sheet before the database has answered.
//   7. A new reminder the database refuses leaves the sheet, with the error toast in page 71's words.
//   8. "Stop it" (reminder.edit) shows the reminder stopped before the database has answered; the toast's Undo shows it
//      going again before the database has answered the Undo, and the log's Undo leaves the same state.
// Invented names and rules only.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { encodeEventTag } from '../core/eventTags.ts';
import { forgetFileLinks } from '../core/files.ts';
import { undoChange } from '../core/undo.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { startExpedition } from '../testing/depart.ts';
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
 * with that refusal instead of running. Every other call runs at once. `done` ends the hold.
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
  return { release: () => act(async () => gates.shift()?.()), done: () => vi.mocked(world.db.rpc).mockRestore() };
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
  await user.click(within(await screen.findByRole('navigation', { name: 'Campaign sections' })).getByRole('button', { name: 'Scene' }));
  await screen.findByRole('heading', { name: /^(No session yet|Downtime)$/ });
  await user.click(screen.getByRole('button', { name: 'Start session' }));
  await screen.findByText('Session 1.');
  return user;
}

async function nextTurn(user: User, modeName: string, to: number) {
  await user.click(await screen.findByRole('button', { name: 'Next turn' }));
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
  await screen.findByRole('region', { name: 'Due' });
  return user;
}

const due = () => screen.queryByRole('region', { name: 'Due' });
const lineShown = (name: string) => screen.queryAllByRole('button', { name }).length > 0;

/** The Reminders sheet, from the band's menu. */
async function openReminders(user: User) {
  await user.click(screen.getByRole('button', { name: 'Time options' }));
  await user.click(screen.getByRole('button', { name: 'Reminders' }));
  return within(await screen.findByRole('dialog', { name: /Reminders$/ }));
}

/** A new reminder typed in the sheet, then "Make the reminder". */
async function makeReminder(user: User, label: string) {
  const sheet = await openReminders(user);
  await user.click(sheet.getByRole('button', { name: '+ Reminder' }));
  const dialog = within(screen.getByRole('dialog', { name: 'New reminder' }));
  await user.type(dialog.getByLabelText('What to remember'), label);
  await user.click(dialog.getByRole('button', { name: 'Make the reminder' }));
}

const remindersRow = (label: string) => screen.queryByRole('button', { name: new RegExp(`^${label}: `) });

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
    await user.click(within(await screen.findByRole('region', { name: 'Waiting for you' })).getByRole('button', { name: 'Open: Wandering things' }));
    await user.click(within(await screen.findByRole('region', { name: 'Due' })).getByRole('button', { name: 'Check again, Wandering things' }));
    const misses = () => within(screen.getByRole('region', { name: 'Due' })).queryAllByRole('button', { name: 'Miss, Wandering things' });
    await waitFor(() => expect(misses()).toHaveLength(1));
    const recorded = hold('record_check');
    await user.click(misses()[0]!);
    // The check again's line has gone: one check is left, with its Hit only (the open one's Hit and Miss went).
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Hit, Wandering things' })).toHaveLength(1));
    expect(world.tables.check_results).toHaveLength(0);
    await recorded.release();
    await screen.findByText(/Wandering things: a miss/);
    expect(world.tables.events.filter((e) => e.type === 'check.again')).toHaveLength(1);
  });

  // Purpose 5.
  it("Encounter check's Miss (check now) takes its line off the card before the database answers", async () => {
    const { gm, campaign } = table();
    withSetting(campaign, gm);
    const user = await openScene(gm);
    await startExpedition(user);
    await screen.findByRole('heading', { name: 'Creeping, turn 1' });
    await user.click(within(screen.getByRole('group', { name: 'Quick actions' })).getByRole('button', { name: 'Encounter check' }));
    const recorded = hold('record_check');
    await user.click(within(await screen.findByRole('region', { name: 'Due' })).getByRole('button', { name: 'Miss, Wandering things, now' }));
    await waitFor(() => expect(lineShown('Miss, Wandering things, now')).toBe(false));
    expect(world.tables.check_results).toHaveLength(0);
    await recorded.release();
    expect(await screen.findByText('Wandering things, now: a miss')).toBeTruthy();
    expect(world.tables.events.find((e) => e.target_table === 'check_results')?.type).toBe('check.now');
  });
});

describe("the GM's reminders show at once (ST4, #1237)", () => {
  // Purpose 6.
  it('Make the reminder shows it on the sheet before the database answers', async () => {
    const { gm } = table();
    const user = await openScene(gm);
    const added = hold('add_reminder');
    await makeReminder(user, 'Eat a ration');
    await waitFor(() => expect(remindersRow('Eat a ration')).toBeTruthy());
    expect(screen.queryByRole('dialog', { name: 'New reminder' })).toBeNull();
    expect(world.tables.reminders).toHaveLength(0);
    await added.release();
    expect(await screen.findByText('Made the reminder Eat a ration')).toBeTruthy();
    expect(world.tables.reminders).toMatchObject([{ label: 'Eat a ration' }]);
    expect(remindersRow('Eat a ration')).toBeTruthy();
  });

  // Purpose 7.
  it("a refused new reminder leaves the sheet, with the error toast in page 71's words", async () => {
    const { gm } = table();
    const user = await openScene(gm);
    const added = hold('add_reminder', 'Reminders are closed.');
    await makeReminder(user, 'Eat a ration');
    await waitFor(() => expect(remindersRow('Eat a ration')).toBeTruthy());
    await added.release();
    expect(await screen.findByText(NOT_SAVED_WORDS)).toBeTruthy();
    await waitFor(() => expect(remindersRow('Eat a ration')).toBeNull());
    expect(world.tables.reminders).toHaveLength(0);
  });

  // Purpose 8.
  it("Stop it shows the reminder stopped at once; its toast's Undo shows it going at once; the log's Undo leaves the same", async () => {
    const { gm, campaign } = table();
    await madeReminder(campaign, gm, { label: 'Light a candle', kind: 'reminder', chance: null });
    const user = await openScene(gm);
    let sheet = await openReminders(user);
    const going = sheet.getByRole('button', { name: /^Light a candle: Every 2 turns\./ }).getAttribute('aria-label');
    await user.click(sheet.getByRole('button', { name: /^Light a candle: / }));
    const stopped = hold('edit_reminder');
    await user.click(within(screen.getByRole('dialog', { name: 'Change the reminder' })).getByRole('button', { name: 'Stop it' }));
    await waitFor(() => expect(remindersRow('Light a candle')?.getAttribute('aria-label')).not.toBe(going));
    expect(world.tables.reminders[0]).toMatchObject({ active: true });
    await stopped.release();
    await waitFor(() => expect(world.tables.reminders[0]).toMatchObject({ active: false }));
    stopped.done();
    const stoppedLabel = remindersRow('Light a candle')?.getAttribute('aria-label');

    // The toast's Undo: going again before the Undo's own request answers.
    const undo = hold('undo_request_said');
    const toast = (await screen.findByText('Stopped the reminder Light a candle')).closest('.toast') as HTMLElement;
    await user.click(within(toast).getByRole('button', { name: /Undo/ }));
    await waitFor(() => expect(remindersRow('Light a candle')?.getAttribute('aria-label')).toBe(going));
    await undo.release();
    await waitFor(() => expect(world.tables.reminders[0]).toMatchObject({ active: true }));
    undo.done();

    // The log's Undo of a second Stop it: the same state, the reminder going again.
    sheet = within(screen.getByRole('dialog', { name: /Reminders$/ }));
    await user.click(sheet.getByRole('button', { name: /^Light a candle: / }));
    await user.click(within(screen.getByRole('dialog', { name: 'Change the reminder' })).getByRole('button', { name: 'Stop it' }));
    await waitFor(() => expect(world.tables.reminders[0]).toMatchObject({ active: false }));
    await waitFor(() => expect(remindersRow('Light a candle')?.getAttribute('aria-label')).toBe(stoppedLabel));
    const edit = world.tables.events.filter((e) => e.type === 'reminder.edit').at(-1)!;
    const me = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
    const { registry } = await import('./services.ts');
    await act(async () => void (await runCommand(registry, world.db, me, undoChange, { campaignId: campaign, eventId: String(edit.id), authorUserId: gm })));
    await waitFor(() => expect(world.tables.reminders[0]).toMatchObject({ active: true }));
    await waitFor(() => expect(remindersRow('Light a candle')?.getAttribute('aria-label')).toBe(going), { timeout: 3000 });
  });
});
