// @vitest-environment jsdom
// The GM's Next turn reads what waits for him once (the request count gate of scripts/perf-count.mjs, MEASURED_PER_TAP:
// gm-scene 47 on Next turn). Since Notices for the GM (#1333) the players' items are fed above every tab
// (PlayersWaitingSource), and both it and the GM's own count of what waits (countWaiting) read the inventory and the
// waiting requests again on each log change. Their reads leave in the same run of the screen's effects, but the Scene's
// database functions leave between them, and the connection never joins a read to one sent before a database function
// (readFetch.ts), so each read went twice and the GM's turn tap rose from 46 to 48 requests (CI run 50163320157).
// Purpose, in plain words:
//   1. After the GM's Next turn, the inventory and the waiting requests are one request per reload, shared by the
//      players' items, the GM's count and the caller's ask on Scene, not one each.
// Invented names only.
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { startExpedition } from '../testing/depart.ts';
import { nextStep } from '../testing/nextStep.ts';
import { openTab } from '../testing/playerTabs.ts';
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

const WAITING_TABLES = ['inventory_lines', 'requests'] as const;

/**
 * The app's requests for the tables of what waits, counted as the connection sends them (readFetch.ts): a read joins
 * the one of its table still in flight unless a database function was sent since. The stand-in's own reads are not
 * counted.
 */
function countRequests() {
  const from = world.db.from.bind(world.db) as (table: string) => unknown;
  const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
  const own = () => (new Error().stack ?? '').includes('fakeDb.ts');
  const requests = new Map<string, number>();
  const inFlight = new Map<string, number>();
  const outAt = new Map<string, number>();
  let functionsSent = 0;
  vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
    if (own()) return from(table);
    if (!(WAITING_TABLES as readonly string[]).includes(table)) return late(from(table));
    if ((inFlight.get(table) ?? 0) === 0 || functionsSent !== outAt.get(table)) {
      requests.set(table, (requests.get(table) ?? 0) + 1);
      outAt.set(table, functionsSent);
    }
    inFlight.set(table, (inFlight.get(table) ?? 0) + 1);
    let done = false;
    return late(from(table), () => {
      if (done) return;
      done = true;
      inFlight.set(table, (inFlight.get(table) ?? 1) - 1);
    });
  }) as never);
  vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
    if (own()) return rpc(name, args);
    functionsSent += 1;
    return late(rpc(name, args));
  }) as never);
  return requests;
}

describe("the GM's Next turn reads what waits for him once per reload", () => {
  // Purpose 1.
  it("after Next turn, sends one request each for the inventory and the waiting requests per reload, shared by the players' items, the GM's count and the caller's ask", async () => {
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    const campaign = world.addCampaign('The Ash Barrows', gm);
    const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
    world.addMember(campaign, sam, 'player', wren);
    world.signInAs(gm);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, 'Scene');
    await screen.findByRole('heading', { name: 'No session yet' });
    await user.click(screen.getByRole('button', { name: 'Start session' }));
    await startExpedition(user);
    await screen.findByRole('heading', { name: 'Dungeon, turn 1' });
    await settle();
    await settle();
    const next = await nextStep();
    const requests = countRequests();
    await user.click(next);
    await screen.findByRole('heading', { name: 'Dungeon, turn 2' });
    await settle();
    await settle();
    const reloads = (table: string) => requests.get(table) ?? 0;
    // The stand-in reloads the Scene twice for a Next turn; each reload reads the inventory once and the waiting requests
    // once, for the players' items, the GM's count and the caller's ask. Before the fix: 3 each (a reload's reads split).
    expect({ inventory: reloads('inventory_lines'), requests: reloads('requests') }).toEqual({ inventory: 2, requests: 2 });
  });
});
