// @vitest-environment jsdom
// The Player, Pack and Magic tabs do not read the whole Scene at once for another player's own changes (#2328), on the
// whole screen against the stand-in database. The live rows come as the database sends them: each change's tick with its
// number, its line only to those who may read it, and both with the time of the change. Purpose, in plain words:
//   1. On each of the three tabs, another player changes their hit points, wields, uses one of a stack and casts: the
//      Scene is not read at once, and it is read once for all of them within 40 s.
//   2. On the same tabs the Scene is read at once for the GM's change to the reader's own character, a gift, a status,
//      a message, a vote, and hit points that reach 0.
//   3. What the GM hides in the same moment as another player's wield is read at once.
//   4. With the Scene open, or the Party Stash, each change is read at once; to open either while one waits reads at once.
//   5. A sign-out (the screen gone) sends no waiting read.
// Which lines may wait is src/app/othersChanges.test.ts's, and what ends a wait src/core/storePatience.test.ts's.
// Invented names only.
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { clearCampaignStores, TICK_SETTLE } from '../core/campaignStore.ts';
import { addP1Character, P1_CAMPAIGN } from '../testing/layoutP1Character.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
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
const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;

let world: FakeWorld;
let gm = '';
let sam = '';
let ada = '';
let brannoch = '';
let moss = '';
let campaign = '';
let live: { table: string; hear: Hear }[] = [];
let tick = 0;

beforeEach(async () => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/?new=player');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  ada = world.addPerson('ada@lantern.example', 'Ada');
  brannoch = await addP1Character(world, { gm, sam, fenPack, head: 'spells' });
  campaign = String(world.tables.actors.find((a) => a.id === brannoch)!.campaign_id);
  moss = world.addCharacter(campaign, 'Moss', { ownerId: ada });
  world.addMember(campaign, ada, 'player', moss);
  const spear = world.tables.inventory_lines.find((l) => l.actor_id === brannoch)!;
  world.tables.inventory_lines.push({ ...structuredClone(spear), id: 'her-spears', actor_id: moss, name: 'Reed spear', qty: 4, equipped: false, container_line_id: null });
  // The rows of the live connection are the test's own from here on.
  live = [];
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
});
afterEach(() => {
  cleanup();
  clearCampaignStores(world.db, null);
  vi.restoreAllMocks();
});

const tell = (table: string, payload: unknown) => live.filter((l) => l.table === table).forEach((l) => l.hear(payload));
/** One change of the campaign, as the database tells this device: its tick, and its line if the reader may read it. */
function change(line?: Row) {
  tick += 1;
  const commit_timestamp = `2026-12-27T17:00:00.${String(tick)}Z`;
  if (line) tell('events', { new: { id: crypto.randomUUID(), campaign_id: campaign, request_id: crypto.randomUUID(), level: 'simple', actor_user_id: ada, ...line }, commit_timestamp });
  tell('campaign_ticks', { new: { campaign_id: campaign, user_id: null, tick }, commit_timestamp });
}
const line = (type: string, target_table: string, target_id: string, before: Row | null, after: Row | null): Row => ({ type, target_table, target_id, before, after });

const herHp = () => line('character.setHp', 'actors', moss, { hp_current: 7 }, { hp_current: 5 });
const herWield = () => line('inventory.equip', 'inventory_lines', 'her-spears', { equipped: false }, { equipped: true });
const herThrow = () => line('item.use', 'inventory_lines', 'her-spears', { qty: 4 }, { qty: 3 });
const herCast = () => line('character.castSpell', 'character_play', moss, { spells_cast: {} }, { spells_cast: { '1:mire-lamp': 1 } });

let sceneReads = 0;
/** A small read was sent, and no whole one since. */
let afterSmall = false;
/** Lets the settle pass, and what the screen reads after it. */
const settle = () => act(() => new Promise((done) => setTimeout(done, TICK_SETTLE + 450)));

/** Sam's campaign open on the tab `tab`, quiet, with the Scene's reads counted from now on. */
async function openOn(tab: 'Player' | 'Pack' | 'Magic' | 'Scene') {
  world.signInAs(sam);
  const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => PromiseLike<{ data: unknown }>;
  vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
    // A change that is read at once sends the small read, and the whole one may follow it (#2318): one read for the count.
    if (name === 'scene_now_for_players') [sceneReads, afterSmall] = [sceneReads + 1, true];
    if (name !== 'scene_for_players') return rpc(name, args);
    if (!afterSmall) sceneReads += 1;
    afterSmall = false;
    // The answer carries the tick of the test's own changes.
    return Promise.resolve(rpc(name, args)).then((answer) => (answer.data ? { ...answer, data: { ...(answer.data as Row), tick } } : answer));
  }) as never);
  tick = 10;
  const user = userEvent.setup();
  const { unmount } = render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  expect(await screen.findByRole('region', { name: 'Vitals' })).toBeTruthy();
  if (tab !== 'Player') await openTab(user, tab);
  await settle();
  await settle();
  [sceneReads, afterSmall] = [0, false];
  return { user, unmount };
}

describe("another player's own changes, on a tab that shows none of them (#2328)", () => {
  // Purpose 1.
  it.each(['Player', 'Pack', 'Magic'] as const)('are read once for all within 40 s on %s, and not at once', async (tab) => {
    await openOn(tab);
    // Only the store's long wait is made short here: its true length is storePatience.test.ts's.
    const waits: { run: () => void; ms: number }[] = [];
    const real = globalThis.setTimeout;
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(((run: () => void, ms = 0, ...rest: unknown[]) => {
      if (ms < 20_000) return real(run, ms, ...(rest as []));
      waits.push({ run, ms });
      return 0;
    }) as never);
    for (const made of [herHp, herWield, herThrow, herCast]) {
      act(() => change(made()));
      await settle();
    }
    expect(sceneReads).toBe(0);
    const store = waits.filter(({ ms }) => ms >= 20_000 && ms <= 40_000);
    expect(store).toHaveLength(1);
    act(() => store[0]!.run());
    await settle();
    expect(sceneReads).toBe(1);
  });

  // Purpose 2.
  it.each(['Player', 'Pack', 'Magic'] as const)('leave every other change read at once on %s', async (tab) => {
    await openOn(tab);
    const atOnce: [string, Row][] = [
      ["the GM's change to the reader's character", { ...line('character.setHp', 'actors', brannoch, { hp_current: 7 }, { hp_current: 5 }), actor_user_id: gm }],
      ['a gift', line('inventory.giveAway', 'inventory_lines', 'her-spears', { actor_id: moss }, { actor_id: brannoch })],
      ['a status', line('status.add', 'character_statuses', 'a-status', null, { actor_id: moss })],
      ['a message', { ...line('message.send', 'messages', 'a-message', null, { body: 'The reeds are moving.' }), actor_user_id: gm }],
      ['a vote', line('vote.cast', 'scene_votes', 'a-vote', null, { choice: 'aye' })],
      ['hit points that reach 0', line('character.setHp', 'actors', moss, { hp_current: 2 }, { hp_current: 0 })],
    ];
    // The random wait before a whole read (storeFirst.ts) at its shortest.
    vi.spyOn(Math, 'random').mockReturnValue(0);
    for (const [what, made] of atOnce) {
      sceneReads = 0;
      act(() => change(made));
      await settle();
      expect(sceneReads, what).toBeGreaterThan(0);
      // The whole read that follows this change's small one answers before the next change, or it would cover that too.
      await waitFor(() => expect(afterSmall).toBe(false), { timeout: 4000 });
      await act(() => new Promise((done) => setTimeout(done, 100)));
    }
  });

  // Purpose 3.
  it('do not hold back what the GM hides in the same moment', async () => {
    await openOn('Player');
    act(() => {
      change(herWield());
      change();
    });
    await settle();
    expect(sceneReads).toBe(1);
  });

  // Purpose 4.
  it('are read at once with the Scene open, and when it opens while one waits', async () => {
    const { user } = await openOn('Player');
    act(() => change(herWield()));
    await settle();
    expect(sceneReads).toBe(0);
    await openTab(user, 'Scene');
    await waitFor(() => expect(sceneReads).toBe(1));
    await settle();
    act(() => change(herThrow()));
    await settle();
    expect(sceneReads).toBe(2);
  });

  // Purpose 4.
  it('are read at once with the Party Stash open, and when it opens while one waits', async () => {
    const { user } = await openOn('Pack');
    act(() => change(herWield()));
    await settle();
    expect(sceneReads).toBe(0);
    await user.click((await screen.findAllByRole('button', { name: /Party Stash/ }))[0]!);
    await waitFor(() => expect(sceneReads).toBe(1));
    await settle();
    act(() => change(herThrow()));
    await settle();
    expect(sceneReads).toBe(2);
  });

  // Purpose 5.
  it('send no read after the screen is gone', async () => {
    const { unmount } = await openOn('Player');
    act(() => change(herWield()));
    await settle();
    unmount();
    await settle();
    expect(sceneReads).toBe(0);
  });
});
