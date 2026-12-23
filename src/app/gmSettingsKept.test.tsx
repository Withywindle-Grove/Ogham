// @vitest-environment jsdom
// On the GM's Scene the status book and the weather read the campaign's settings with the log, apart from his Scene's
// slice (#1692), so the slice's next answer brings no second try of a read that failed. Purposes, in plain words:
//   1. A settings read that fails after a good one leaves the status book on the campaign's own time lengths.
//   2. A settings read that fails after a good one leaves the weather as it was, not in its error state.
// Invented names only.
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { SceneState } from '../modules/expedition/play.ts';
import type { CharacterStatus } from '../modules/expedition/statusPlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { useStatusBook } from './Statuses.tsx';
import { useWeather } from './WeatherCard.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** A campaign whose turns last 20 minutes, its GM signed in. */
function campaignOfLongTurns() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.campaigns.find((c) => c.id === campaign)!.settings = { time: { turnMinutes: 20 } };
  world.signInAs(gm);
  return { campaign, user: { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser };
}

/** From now on each read of the campaign's row fails; gives back how many were asked for. */
function failSettings() {
  const from = world.db.from.bind(world.db) as (relation: string) => unknown;
  const failed = { data: null, error: { message: 'Failed to fetch' } };
  const asked = { reads: 0 };
  const query = { select: () => query, eq: () => query, maybeSingle: () => Promise.resolve(failed) };
  vi.spyOn(world.db, 'from').mockImplementation(((relation: string) => {
    if (relation !== 'campaigns') return from(relation);
    asked.reads += 1;
    return query;
  }) as never);
  return asked;
}

const settle = () => act(async () => new Promise((done) => setTimeout(done, 50)));

// Purpose 1.
it("keeps the status book on the campaign's own time lengths when a later settings read fails", async () => {
  const { campaign, user } = campaignOfLongTurns();
  const stored = { statuses: [] as CharacterStatus[], scene: { clock: { seconds: 0 } }, party: [], names: new Map<string, string>(), secrets: new Map() };
  const { result } = renderHook(() => useStatusBook(world.db, user, campaign, 0, stored));
  const turn = () => (result.current.book && result.current.book !== 'error' ? result.current.book.units.turn : result.current.book);
  await waitFor(() => expect(turn()).toBe(20 * 60));
  const asked = failSettings();
  act(() => result.current.reload());
  await settle();
  expect(asked.reads).toBeGreaterThan(0);
  expect(turn()).toBe(20 * 60);
});

// Purpose 2.
it('keeps the weather as it was when a later settings read fails', async () => {
  const { campaign, user } = campaignOfLongTurns();
  // Between expeditions: the weather has nothing to ask, which it can say only with the settings read.
  const stored = { scene: { clock: null, session: null, expedition: null } as unknown as SceneState, weather: [] };
  const { result } = renderHook(() => useWeather(world.db, user, campaign, 0, stored));
  await waitFor(() => expect(result.current.view.kind).toBe('none'));
  const asked = failSettings();
  act(() => result.current.reload());
  await settle();
  expect(asked.reads).toBeGreaterThan(0);
  expect(result.current.view.kind).toBe('none');
});
