// @vitest-environment jsdom
// The GM's encounter taps show at once on his Scene (ST4, #1204; docs/specs/speed-table.md, ST4; spd-3; page 71's
// states, approved 2026-12-06). Each tap's change is made on the GM's Scene's slice (scene_for_gm's card part) before
// the database answers. Purposes, in plain words:
//   1. "Show players" shows the pressed "Revealed" before the database has answered.
//   2. A tap on "Revealed" shows "Reveal…" again before the database has answered.
//   3. Done takes the card away before the database has answered.
//   4. A Done the database refuses brings the card back, with the error toast in page 71's words (#1237).
//   5. Done's Undo from the toast brings the card back before the database has answered the Undo; the log's Undo of the
//      same Done leaves the same state (the card back, the encounter waiting again).
//   6. A "Show players" the database refuses fades the card it went back on (pst-8; #1237).
// Invented names, tables and creatures only.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { undoChange } from '../core/undo.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openWaiting, waitingTitles } from '../testing/openWaiting.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { REVEAL_FAILED } from './RevealToPlayers.tsx';
import { NOT_SAVED_WORDS } from './tapShown.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { SceneTime } from './SceneTime.tsx';
import { SceneWaitingProvider, useWaitingPanel } from './sceneWaiting.tsx';
import { WaitingPanel } from './WaitingForYou.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  localStorage.clear();
  sessionStorage.clear();
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
});

const ROW = 'Bog lurkers rise from the weed';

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
    const answer = () => (refuse ? { data: null, error: { code: 'P0001', message: refuse } } : real(called, args));
    const held = {
      setHeader: () => held,
      abortSignal: () => held,
      then: (done?: (v: unknown) => unknown, failed?: (e: unknown) => unknown) => gate.promise.then(answer).then(done, failed),
    };
    return held;
  }) as never);
  return { release: () => act(async () => gates.shift()?.()) };
}

/** A creeping mode, a table whose row names the bog lurker, and one hit's card waiting on the expedition under way. */
async function encounterWaiting() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', {
    exploration: { modes: [{ id: 'creep', name: 'Creeping', step: { value: 1, unit: 'turn' }, distanceRoll: '1d8 * 10', procedure: [], checks: [], movement: {} }] },
  });
  entry('statBlock', 'bog-lurker', 'Bog lurker', { description: 'A grey shape under the duckweed.', shortName: 'Lurkers' });
  entry('table', 'harbour', 'Encounters in the harbour', { die: 'd20', rows: [{ min: 1, max: 20, result: ROW, statBlockId: 'bog-lurker' }] });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  world.signInAs(gm);
  await world.db.rpc('start_session', { campaign });
  const started = await world.db.rpc('start_expedition', { campaign, mode_id: 'creep' });
  const expedition = (started.data as { id: string }).id;
  world.tables.check_results.push({
    id: 'check-lurkers', campaign_id: campaign, expedition_id: expedition, check_key: 'place:harbour:lurkers', name: 'Encounter check', source: 'place', outcome: 'hit', at_seconds: 0, modifiers: [], note: null,
    table_id: 'harbour', roll: '1–20', row_text: `Encounters in the harbour: ${ROW}`, secret: true, revealed: false, revealed_by_hand: false, created_by: gm, undone: false, version: 1, created_at: '2026-12-05T10:00:00Z',
  });
  world.tables.waiting_encounters.push({ id: 'waiting-lurkers', campaign_id: campaign, expedition_id: expedition, check_result_id: 'check-lurkers', watch: null, state: 'waiting', started_at: null, dismissed_at: null, created_by: gm, undone: false, version: 1, created_at: '2026-12-05T10:00:00Z' });
  const me = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
  render(
    <ToastHost>
      <CampaignLog db={world.db} user={me} campaignId={campaign}>
        <SceneWaitingProvider>
          <SceneTime db={world.db} user={me} campaign={{ id: campaign, name: 'The Ash Barrows', role: 'gm', line: null }} />
          <WaitingHost />
        </SceneWaitingProvider>
      </CampaignLog>
    </ToastHost>,
  );
  const user = userEvent.setup();
  await screen.findByRole('region', { name: 'Waiting for you' });
  await waitFor(() => expect(waitingTitles()).toContain(ROW), { timeout: 3000 });
  await openWaiting(user, ROW);
  return { user, me, campaign };
}

const card = () => within(document.querySelector<HTMLElement>('.waiting-encounter')!);
const cardShown = () => document.querySelector('.waiting-encounter') !== null;

/** "Reveal…", then "Show players" with the row's words as they stand. */
async function showPlayers(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await card().findByRole('button', { name: 'Reveal…' }));
  const pop = within(await screen.findByRole('dialog', { name: /Reveal to players/ }));
  await user.click(pop.getByRole('button', { name: 'Show players' }));
}

describe("the GM's encounter taps show at once (ST4, #1204)", () => {
  // Purpose 1.
  it('Show players shows the pressed Revealed before the database answers', async () => {
    const { user } = await encounterWaiting();
    const shown = hold('show_check_words');
    await showPlayers(user);
    expect(await card().findByRole('button', { name: 'Revealed: take it back' })).toBeTruthy();
    expect(world.tables.check_reveals).toHaveLength(0);
    await shown.release();
    await waitFor(() => expect(world.tables.check_reveals).toHaveLength(1));
    expect(await screen.findByText('Shown to the players.')).toBeTruthy();
    expect(card().getByRole('button', { name: 'Revealed: take it back' })).toBeTruthy();
  });

  // Purpose 2.
  it('a tap on Revealed shows Reveal… again before the database answers', async () => {
    const { user } = await encounterWaiting();
    await showPlayers(user);
    await screen.findByText('Shown to the players.');
    const taken = hold('take_back_check_words');
    await user.click(await card().findByRole('button', { name: 'Revealed: take it back' }));
    expect(await card().findByRole('button', { name: 'Reveal…' })).toBeTruthy();
    expect(world.tables.check_reveals[0]).toMatchObject({ taken_back: false });
    await taken.release();
    await waitFor(() => expect(world.tables.check_reveals[0]).toMatchObject({ taken_back: true }));
    expect(await screen.findByText('Taken back from the players.')).toBeTruthy();
  });

  // Purpose 3.
  it('Done takes the card away before the database answers', async () => {
    const { user } = await encounterWaiting();
    const done = hold('start_encounter');
    await user.click(card().getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(cardShown()).toBe(false));
    expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'waiting' });
    await done.release();
    expect(await screen.findByText('Encounter closed.')).toBeTruthy();
    expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'started' });
  });

  // Purpose 4.
  it('a refused Done brings the card back, with the error toast', async () => {
    const { user } = await encounterWaiting();
    const done = hold('start_encounter', 'Someone changed this encounter first.');
    await user.click(card().getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(cardShown()).toBe(false));
    await done.release();
    await waitFor(() => expect(waitingTitles()).toContain(ROW));
    // Page 71's words (#1237: `actOn` words a refused tap shown at once by `wentBackWords`), not the refusal's own.
    const toast = await screen.findByText(NOT_SAVED_WORDS);
    expect(toast.closest('[role="alert"], .toast--error, .toast')).toBeTruthy();
    expect(screen.queryByText('Someone changed this encounter first.')).toBeNull();
    expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'waiting' });
  });

  // Purpose 6.
  it('a refused Show players fades the card it went back on (#1237)', async () => {
    const { user } = await encounterWaiting();
    const shown = hold('show_check_words', 'The players have gone.');
    expect(document.querySelector('.waiting-encounter__return.value-return')).toBeNull();
    await showPlayers(user);
    expect(await card().findByRole('button', { name: 'Revealed: take it back' })).toBeTruthy();
    await shown.release();
    expect(await card().findByRole('button', { name: 'Reveal…' })).toBeTruthy();
    await waitFor(() => expect(document.querySelector('.waiting-encounter__return.value-return')).toBeTruthy());
    expect(await screen.findByText(REVEAL_FAILED)).toBeTruthy();
  });

  // Purpose 5.
  it("Done's Undo brings the card back at once; the log's Undo leaves the same state", async () => {
    const opened = await encounterWaiting();
    const { user } = opened;
    await user.click(card().getByRole('button', { name: 'Done' }));
    await screen.findByText('Encounter closed.');
    await waitFor(() => expect(cardShown()).toBe(false));
    // The toast's Undo: the card is back before the Undo's own request answers.
    const undo = hold('undo_request_said');
    const toast = screen.getByText('Encounter closed.').closest('.toast') as HTMLElement;
    await user.click(within(toast).getByRole('button', { name: /Undo/ }));
    await waitFor(() => expect(waitingTitles()).toContain(ROW));
    await undo.release();
    await waitFor(() => expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'waiting' }));
    vi.restoreAllMocks();
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);

    // The log's Undo of a second Done: the same state, the card back and the encounter waiting.
    await openWaiting(user, ROW);
    await user.click(card().getByRole('button', { name: 'Done' }));
    await screen.findAllByText('Encounter closed.');
    await waitFor(() => expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'started' }));
    // The log's Undo runs event.undo on the line's own event, as LogView's Undo does.
    const started = world.tables.events.filter((e) => e.type === 'encounter.start').at(-1)!;
    const { me, campaign } = opened;
    const { registry } = await import('./services.ts');
    await act(async () => void (await runCommand(registry, world.db, me, undoChange, { campaignId: campaign, eventId: String(started.id), authorUserId: me.id })));
    await waitFor(() => expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'waiting' }));
    await waitFor(() => expect(waitingTitles()).toContain(ROW), { timeout: 3000 });
  });
});

/** "Waiting for you", hosted as on the place page. */
function WaitingHost() {
  const hosting = useWaitingPanel()?.hosting;
  return <section aria-label="The page">{hosting && <WaitingPanel />}</section>;
}
