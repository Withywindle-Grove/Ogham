// @vitest-environment jsdom
// What a player's whole screen reads beside the campaign store, for one change that brings the small first read and then
// the whole one (#2318), against the stand-in database. Purpose, in plain words:
//   A gift to somebody, with the Player tab or the Scene open: the campaign's settings, which stay outside the store, are
//   read with the small answer and not a second time with the whole one. Six parts of the screen did read them twice, and
//   only the request counter on GitHub saw it (scripts/perf-count.mjs).
// Invented names only.
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { clearCampaignStores } from '../core/campaignStore.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN } from '../testing/layoutP1Character.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

type Row = Record<string, unknown>;
type Hear = (payload: unknown) => void;
type Channel = { on: (kind: string, options: { table?: string }, told: Hear) => Channel };

let world: FakeWorld;
let campaign = '';
let live: { table: string; hear: Hear }[] = [];
let tick = 0;
/** The requests in their order, from the change on. */
let sent: string[] = [];

beforeEach(async () => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  vi.spyOn(Math, 'random').mockReturnValue(0);
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const brannoch = await addP1Character(world, { gm, sam, fenPack: JSON.parse(fixture) as Record<string, Row[]>, head: 'spells' });
  campaign = String(world.tables.actors.find((a) => a.id === brannoch)!.campaign_id);
  // The rows of the live connection are the test's own.
  [live, tick] = [[], 10];
  const db = world.db as unknown as { channel: (name: string) => Channel };
  const channel = db.channel.bind(db);
  db.channel = (name) => {
    const made = channel(name);
    const on = made.on.bind(made);
    made.on = (kind, options, told) => {
      if (options.table !== 'campaign_ticks' && options.table !== 'events') return on(kind, options, told);
      live.push({ table: options.table, hear: told });
      return made;
    };
    return made;
  };
  world.signInAs(sam);
  const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => PromiseLike<{ data: unknown }>;
  const from = world.db.from.bind(world.db) as (table: string) => unknown;
  vi.spyOn(world.db, 'from').mockImplementation(((table: string) => (sent.push(table), from(table))) as never);
  vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
    sent.push(name);
    // The Scene's answers carry the tick of the test's own change, which is neither the clock's nor the place's.
    return !name.startsWith('scene_') ? rpc(name, args) : Promise.resolve(rpc(name, args)).then((answer) => {
      const data = answer.data as Row | null;
      return data && 'parts' in data ? { ...answer, data: { ...data, tick, ...('place_at' in data ? { place_at: 1, rest_at: tick } : {}) } } : answer;
    });
  }) as never);
});
afterEach(() => {
  cleanup();
  clearCampaignStores(world.db, null);
  vi.restoreAllMocks();
});

const pass = (ms: number) => act(() => new Promise((done) => setTimeout(done, ms)));

describe('the reads beside the store for one change (#2318)', () => {
  it.each(['Player', 'Scene'] as const)('#2318:are made once with %s open, not again with the whole answer', async (tab) => {
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
    await screen.findByRole('region', { name: 'Vitals' });
    if (tab !== 'Player') await openTab(user, tab);
    await pass(1000);

    sent = [];
    act(() => {
      tick += 1;
      const commit_timestamp = '2026-12-27T17:00:00Z';
      const line = { id: crypto.randomUUID(), campaign_id: campaign, request_id: crypto.randomUUID(), level: 'simple', actor_user_id: null, type: 'inventory.giveAway', target_table: 'inventory_lines', target_id: 'a-line', before: {}, after: {} };
      for (const { table, hear } of live) hear({ new: table === 'events' ? line : { campaign_id: campaign, user_id: null, tick }, commit_timestamp });
    });
    await waitFor(() => expect(sent).toContain('scene_for_players'), { timeout: 4000 });
    await pass(400);

    const whole = sent.indexOf('scene_for_players');
    const settingsRead = (requests: string[]) => requests.filter((name) => name === 'campaigns').length;
    expect(sent.indexOf('scene_now_for_players')).toBeLessThan(whole);
    expect(settingsRead(sent.slice(0, whole))).toBeGreaterThan(0);
    expect(settingsRead(sent.slice(whole))).toBe(0);
  });
});
