// @vitest-environment jsdom
// The players' Scene on the campaign store reads the campaign's row once per tap (PR 908, fix D; the request count gate
// of scripts/perf-count.mjs, MEASURED_PER_TAP: 9 on the players' Scene). The connection shares equal row reads in
// flight as one request, but a database function sent between them parts them (src/core/readFetch.ts: a read never
// joins one sent before a write, and fetch cannot tell a read function from a write). Review S2's "aside" read of the
// party's groups sent the scene's pictures (a database function) beside the campaign's settings, so the Scene's later
// readers of the campaign's row sent a second request on every tap. Purpose, in plain words:
//   1. After the GM's Next turn, the reads of the campaign's row that a player's own Scene sends make one request.
// Invented names only.
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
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

/** How long each answer of the stand-in takes (ms): long enough that reads sent together are in flight together. */
const LAG = 40;
const settle = () => act(async () => new Promise((done) => setTimeout(done, 600)));

/**
 * A request (or its chain) whose answer comes LAG ms late, so the reads sent in one moment are out together.
 * `answered` runs once when the answer is handed back (the request is no longer in flight).
 */
const late = (target: unknown, answered?: () => void): unknown =>
  target && (typeof target === 'object' || typeof target === 'function')
    ? new Proxy(target as object, {
        get(obj, name) {
          const value = Reflect.get(obj, name) as unknown;
          if (name === 'then' && typeof value === 'function') {
            return (ok?: (v: unknown) => unknown, bad?: (e: unknown) => unknown) =>
              (value as (a: unknown, b: unknown) => Promise<unknown>).call(
                obj,
                (v: unknown) =>
                  new Promise((done) =>
                    setTimeout(() => {
                      answered?.();
                      done(ok ? ok(v) : v);
                    }, LAG),
                  ),
                (e: unknown) => {
                  answered?.();
                  if (bad) return bad(e);
                  throw e;
                },
              );
          }
          if (typeof value === 'function') return (...args: unknown[]) => late((value as (...a: unknown[]) => unknown).apply(obj, args), answered);
          return value;
        },
      })
    : target;

/**
 * The app's requests for the campaign's row, counted as the connection sends them (readFetch.ts): a read joins the one
 * still in flight (sent, its answer not yet back) unless a database function was sent since. The stand-in's own reads
 * are not counted. In flight is counted by the answer, not by the clock, so a busy machine that spreads the reads out
 * does not count one shared request twice.
 */
function countCampaignRequests() {
  const from = world.db.from.bind(world.db) as (table: string) => unknown;
  const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
  const own = () => (new Error().stack ?? '').includes('fakeDb.ts');
  let requests = 0;
  let inFlight = 0;
  let functionsSent = 0;
  let outAt = -1;
  vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
    if (own()) return from(table);
    if (table !== 'campaigns') return late(from(table));
    if (inFlight === 0 || functionsSent !== outAt) {
      requests += 1;
      outAt = functionsSent;
    }
    inFlight += 1;
    let done = false;
    return late(from(table), () => {
      if (done) return;
      done = true;
      inFlight -= 1;
    });
  }) as never);
  vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
    if (own()) return rpc(name, args);
    functionsSent += 1;
    return late(rpc(name, args));
  }) as never);
  return () => requests;
}

describe("the players' Scene reads the campaign's row once per tap", () => {
  // Purpose 1.
  it("makes one request for the campaign's row after the GM's Next turn", async () => {
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    const campaign = world.addCampaign('The Ash Barrows', gm);
    const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
    world.addMember(campaign, sam, 'player', wren);
    world.signInAs(gm);
    await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never);
    world.signInAs(sam);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await user.click(within(await screen.findByRole('navigation', { name: 'Main' })).getByRole('button', { name: /Scene/ }));
    await settle();
    await settle();
    const requests = countCampaignRequests();
    await act(async () => {
      world.signInAs(gm);
      const clock = world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!;
      await world.db.rpc('advance_clock' as never, { campaign, by_seconds: 600, seen_version: clock.version } as never);
      world.signInAs(sam);
    });
    await settle();
    await settle();
    expect(requests()).toBe(1);
  });
});
