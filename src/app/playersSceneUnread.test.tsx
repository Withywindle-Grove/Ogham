// @vitest-environment jsdom
// The players' Scene after a failed read of the notices' marks, and its ⋯ while its tab is hidden (#1958, B9 and B12), on
// the whole player's screen against the stand-in database. Invented names only (hard rule 2). What it checks, in plain
// words:
//   1. While the player's marks were never read, no notice shows: one put away never comes back as a tile. The next
//      change in the campaign reads them again, and then only the open ones show.
//   2. A later read of the marks that fails changes nothing on the screen; the next change in the campaign reads again.
//   3. The ⋯ of the Scene stands in the top row only while the Scene shows, and opens its menu when the Scene is back.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { clearCampaignStores } from '../core/campaignStore.ts';
import { forgetFileLinks } from '../core/files.ts';
import { putNoticeAway } from '../modules/expedition/playerMarks.ts';
import { sendHook } from '../modules/library/callsToAdventure.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN } from '../testing/layoutP1Character.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});

const registry = createAppRegistry();
const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;
const HOOKS = ['bounty', 'lantern', 'ferry'] as const;

let world: FakeWorld;
let gm: string;
let sam: string;
let campaign: string;

beforeEach(async () => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  await addP1Character(world, { gm, sam, fenPack });
  campaign = world.tables.campaigns[0]!.id as string;
  world.tables.packs.push({ id: 'weirs', owner_user_id: gm, campaign_id: null, name: 'The eel weirs', kind: 'adventure', version: '1', format_version: 2, source: '', notes: '', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'cp-weirs', campaign_id: campaign, pack_id: 'weirs', option_choices: {}, priority: 9 });
  for (const id of HOOKS) world.tables.library_entries.push({ id: `hook-${id}`, pack_id: 'weirs', kind: 'adventureHook', pack_entry_id: id, name: id, data: { text: id, pays: '', giver: null, order: HOOKS.indexOf(id) } });
});

afterEach(() => {
  cleanup();
  clearCampaignStores(world.db, null);
  vi.restoreAllMocks();
});

const as = (id: string): CurrentUser => ({ id, roles: { [campaign]: id === gm ? 'gm' : 'player' } });

/** The GM sends the party a hook, on his own device; its send's id. */
async function send(hookId: (typeof HOOKS)[number], body: string): Promise<string> {
  world.signInAs(gm);
  const sent = await runCommand(registry, world.db, as(gm), sendHook, { campaignId: campaign, packId: 'weirs', hookId, actorId: null, body, pays: '' });
  world.signInAs(sam);
  if (!sent.ok) throw new Error(sent.message);
  return (sent.value as { id: string }).id;
}
/** Sam puts a call away, on another device. */
async function putAway(about: string) {
  world.signInAs(sam);
  expect((await runCommand(registry, world.db, as(sam), putNoticeAway, { campaignId: campaign, kind: 'hook', about })).ok).toBe(true);
}
/** The GM moves the clock on a turn: a change in the campaign that says nothing of the notices. */
const clockMoves = () =>
  act(async () => {
    const clock = world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!;
    world.signInAs(gm);
    const moved = await world.db.rpc('advance_clock', { campaign, by_seconds: 600, seen_version: clock.version as number });
    world.signInAs(sam);
    expect(moved.error).toBeNull();
    await new Promise((done) => setTimeout(done, 600));
  });
const settle = (ms = 300) => act(() => new Promise((done) => setTimeout(done, ms)));

async function openScene() {
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  await screen.findByRole('region', { name: 'Vitals' });
  await openTab(user, 'Scene');
  await waitFor(() => expect(document.querySelector('.players-page')).toBeTruthy());
  return user;
}
const words = () => [...document.querySelectorAll('.notice-tile .notice-words')].map((t) => t.textContent);

describe('the marks that could not be read (1, 2)', () => {
  beforeEach(async () => {
    world.signInAs(gm);
    const started = await world.db.rpc('start_expedition', { campaign, mode_id: 'dungeon' });
    if (started.error) throw new Error(started.error.message);
  });

  // Purpose 1: on a weak connection the player is not shown again all they put away; and they do not have to leave the
  // page to get the notices that wait.
  it('show no notice until they are read, on the next change in the campaign', async () => {
    await putAway(await send('bounty', 'The one put away.'));
    await send('lantern', 'The open one.');
    world.failTable('player_marks', 'Failed to fetch');
    await openScene();
    await settle();
    expect(words()).toEqual([]);
    // Still no answer: still none.
    await clockMoves();
    expect(words()).toEqual([]);
    world.failTable('player_marks', null);
    await clockMoves();
    await waitFor(() => expect(words()).toEqual(['The open one.']));
    // The one put away is counted nowhere (#2372).
    expect(screen.getByRole('button', { name: 'Notices' })).toBeTruthy();
  });

  // Purpose 2: a tile put away on another device while a read failed leaves on the next change, not only on the next
  // change to a notice; and until then nothing on the screen moves.
  it('are read again after a later failure too, with the last good ones on screen until then', async () => {
    const first = await send('bounty', 'The first one.');
    await send('lantern', 'The second one.');
    await openScene();
    await screen.findByText('The first one.');
    world.failTable('player_marks', 'Failed to fetch');
    // The stand-in fails every request to the table, so the mark is put there as the other device's command would.
    world.tables.player_marks.push({ id: 'mark-first', campaign_id: campaign, player_user_id: sam, mark: 'putAway', kind: 'hook', about: first, undone: false, version: 1, created_at: '2026-12-23T12:00:00Z' });
    await send('ferry', 'The third one.');
    await screen.findByText('The third one.');
    await settle();
    expect(words()).toEqual(['The third one.', 'The second one.', 'The first one.']);
    world.failTable('player_marks', null);
    await clockMoves();
    await waitFor(() => expect(words()).toEqual(['The third one.', 'The second one.']));
  });
});

describe('the Scene’s ⋯ in the top row (3)', () => {
  // Purpose 3 (cs-45): the ⋯ is drawn out of the Scene's kept tab, so while another tab shows it must not stand there
  // dead; back on the Scene it opens its menu.
  it('goes with the Scene, and answers when the Scene is back', async () => {
    const user = await openScene();
    await screen.findByRole('button', { name: 'Scene options' });
    for (const tab of ['Pack', 'Player'] as const) {
      await openTab(user, new RegExp(`^${tab}\\b`));
      await settle();
      expect(screen.queryByRole('button', { name: 'Scene options', hidden: true })).toBeNull();
    }
    await openTab(user, /^Scene\b/);
    const more = await screen.findByRole('button', { name: 'Scene options' });
    expect(within(document.querySelector('.top-row') as HTMLElement).getByRole('button', { name: 'Scene options' })).toBe(more);
    await user.click(more);
    await user.click(await screen.findByRole('button', { name: 'Edit marching order' }));
    expect(await screen.findByRole('dialog', { name: 'Marching order' })).toBeTruthy();
  });
});
