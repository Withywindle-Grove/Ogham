// @vitest-environment jsdom
// The Scene asks again by itself after the database stopped its read (#2317), on the whole screen of a player and of the
// GM, against the stand-in database. Seen on the test project, 27 Dec 2026: at a table of six, public.scene_for_players
// and public.scene_for_gm were both stopped at the limit of 8 s (57014), and the page kept the old turn. Purpose, in
// plain words:
//   1. Another device moves the clock on and the player's Scene's read is stopped: the Error line stands, and then the
//      new turn shows and the line goes, with no tap and no other change.
//   2. The same on the GM's Scene.
// How long it waits, and when it stops, are src/core/storeAskAgain.test.ts's. Invented names only.
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCampaignStores } from '../core/campaignStore.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});

const NO_ANSWER = 'The server didn’t answer.';
/** Longer than the first wait (1 s in every run: the random part is fixed), and the read after it. */
const FIRST_WAIT = { timeout: 4000 };

let world: FakeWorld;
let gm: string;
let sam: string;
let campaign: string;

beforeEach(async () => {
  world = createFakeDb();
  forgetCampaignSetting();
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  gm = world.addPerson('ines@marsh.example', 'Ines');
  sam = world.addPerson('sam@marsh.example', 'Sam');
  campaign = world.addCampaign('The Reed Fords', gm);
  world.addMember(campaign, sam, 'player', world.addCharacter(campaign, 'Wren', { ownerId: sam }));
  world.signInAs(gm);
  await world.db.rpc('start_session', { campaign });
  await world.db.rpc('start_expedition', { campaign, mode_id: 'dungeon' });
});
afterEach(() => {
  cleanup();
  clearCampaignStores(world.db, null);
  vi.restoreAllMocks();
});

describe('the Scene asks again by itself after a stopped read (#2317)', () => {
  // Purposes 1 and 2.
  it.each([
    ['a player', 'scene_for_players', () => sam],
    ['the GM', 'scene_for_gm', () => gm],
  ] as const)("shows %s the new turn with no tap, after the database stopped %s's read", async (_who, read, person) => {
    let stopped = false;
    let reads = 0;
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
      if (name !== read) return rpc(name, args);
      reads += 1;
      return stopped ? Promise.resolve({ data: null, error: { code: '57014', message: 'canceling statement due to statement timeout' } }) : rpc(name, args);
    }) as never);
    world.signInAs(person());
    render(<Root db={world.db} />);
    await userEvent.setup().click(await screen.findByRole('button', { name: /The Reed Fords/ }));
    expect((await screen.findAllByText(/turn 1\b/i)).length).toBeGreaterThan(0);
    await act(() => new Promise((done) => setTimeout(done, 600)));

    // The GM's Next turn from another device; the read it brings is stopped.
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    stopped = true;
    await act(async () => {
      const clock = world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!;
      world.signInAs(gm);
      const moved = await world.db.rpc('advance_clock', { campaign, by_seconds: 600, seen_version: clock.version as number });
      world.signInAs(person());
      expect(moved.error).toBeNull();
    });
    expect(await screen.findByText(NO_ANSWER)).toBeTruthy();
    const before = reads;

    // The database answers again: nobody taps, and nothing else changes.
    stopped = false;
    // (The GM's own clock is a read of its own, so his turn may show before the line goes.)
    await waitFor(() => expect(screen.queryByText(NO_ANSWER)).toBeNull(), FIRST_WAIT);
    expect(screen.getAllByText(/turn 2\b/i).length).toBeGreaterThan(0);
    expect(reads).toBe(before + 1);
  });
});
