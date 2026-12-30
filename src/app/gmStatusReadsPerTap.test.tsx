// @vitest-environment jsdom
// The GM's Scene reads the statuses' truths once per reload (keep pack gaps; the request count gate of
// scripts/perf-count.mjs, MEASURED_PER_TAP: gm-scene 47 on Next turn, 44 on a move since the speed loop). The Scene
// draws two status books, the time strip's and the marching order's, which reload together; the strip's table pins (a
// database function) leave between their reads, and the connection never joins a read to one sent before a database
// function (readFetch.ts), so each status read went twice, and KG-5's new read of the truths (status_hidden_parts) pushed the GM over the gate.
// Purpose, in plain words:
//   1. After the GM's Next turn, the statuses' truths are one request per reload, shared by both status books, not one
//      per book; the statuses and their secret timers come in the GM's Scene's slice (speed loop, ST3c #1203), so
//      neither book reads their tables at all.
//   2. A read asked in the same moment as an equal one takes its answer; one asked a moment later reads afresh, and
//      another key or another connection reads on its own.
//   3. The GM's marching order, drawing its status book from his Scene's slice, asks for no read of the slice of its
//      own after his move: his Scene reads it after any command of this device.
//   4. As the GM opens a campaign, a status book that comes on screen later takes the truths that the first one holds
//      for the same answer of the slice: one request, not one per book (scripts/perf-doors.mjs counted the second).
// Invented names only.
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '../core/supabase.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { startExpedition } from '../testing/depart.ts';
import { nextStep } from '../testing/nextStep.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { readOnceThisMoment } from './Statuses.tsx';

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

const STATUS_TABLES = ['character_statuses', 'status_secrets', 'status_hidden_parts'] as const;

/**
 * The app's requests for the status tables, counted as the connection sends them (readFetch.ts): a read joins the
 * one of its table still in flight unless a database function was sent since. The stand-in's own reads are not counted.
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
    if (!(STATUS_TABLES as readonly string[]).includes(table)) return late(from(table));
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

describe("the GM's Scene reads the statuses' truths once per reload, and the statuses from his Scene's slice", () => {
  // Purpose 1.
  it('after Next turn, sends one request for the truths per reload, shared by the strip and the marching order, and none for the statuses or timers', async () => {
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
    // The stand-in reloads the Scene twice for a Next turn; each reload reads the truths once, for both status books.
    // Before the fix: 4 each (two per reload, one per book). The statuses and secret timers come in the GM's Scene's
    // slice (ST3c), and both books draw from it: no read of their own.
    expect(Object.fromEntries(STATUS_TABLES.map((t) => [t, requests.get(t) ?? 0]))).toEqual({ character_statuses: 0, status_secrets: 0, status_hidden_parts: 2 });
  });

  // Purpose 4.
  it('as the campaign opens on an expedition, sends one request for the truths per answer of the slice, though the marching order comes on screen after the strip', async () => {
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
    await user.click(await screen.findByRole('button', { name: 'Start session' }));
    await startExpedition(user);
    await screen.findByRole('heading', { name: 'Dungeon, turn 1' });
    await settle();
    cleanup();
    window.history.replaceState(null, '', '/');
    const requests = countRequests();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await screen.findByRole('button', { name: 'Edit marching order' }, { timeout: 4000 });
    await settle();
    await settle();
    // Two values of the slice, one request each: what this device kept of it, then the database's answer. Before the
    // fix: 3, one more for the marching order's book.
    expect(requests.get('status_hidden_parts')).toBe(2);
  });
});

describe("the GM's marching order leaves the slice's read to his Scene", () => {
  // Purpose 3.
  it("after the GM moves a marcher, the order asks for no read of his Scene's slice of its own", async () => {
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    const jo = world.addPerson('jo@lantern.example', 'Jo');
    const campaign = world.addCampaign('The Ash Barrows', gm);
    const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
    const ash = world.addCharacter(campaign, 'Ash', { ownerId: jo });
    world.addMember(campaign, sam, 'player', wren);
    world.addMember(campaign, jo, 'player', ash);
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
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
    const own = () => (new Error().stack ?? '').includes('fakeDb.ts');
    const sent: string[] = [];
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
      if (!own()) sent.push(name);
      return rpc(name, args);
    }) as never);
    await user.click(screen.getByRole('button', { name: 'Edit marching order' }));
    await user.click(screen.getAllByRole('button', { name: /^Move (Wren|Ash) forward$/ }).at(-1)!);
    // The move has no toast (the row shows it, #1342): wait for its event.
    await waitFor(() => expect(world.tables.events.some((e) => e.type === 'marching.set')).toBe(true));
    await settle();
    await settle();
    // Two, as before the order drew from the slice: the Scene's read after a command of this device (onOwnWrite), and
    // the tick's, since this stand-in's live line carries no tick (gmSceneReads.test.tsx gives it as the database
    // does, and there the tick's read is not sent). The order's own retry made it three.
    expect(sent.filter((n) => n === 'scene_for_gm').length).toBe(2);
  });
});

describe('readOnceThisMoment', () => {
  // Purpose 2.
  it('shares a read asked in the same moment, and reads afresh a moment later, or for another key or connection', async () => {
    const one = {} as Db;
    const two = {} as Db;
    let reads = 0;
    const load = () => Promise.resolve((reads += 1));
    const first = readOnceThisMoment(one, 'statuses:camp-1', load);
    const same = readOnceThisMoment(one, 'statuses:camp-1', load);
    const otherKey = readOnceThisMoment(one, 'secrets:camp-1', load);
    const otherDb = readOnceThisMoment(two, 'statuses:camp-1', load);
    expect(same).toBe(first);
    expect(await Promise.all([first, same, otherKey, otherDb])).toEqual([1, 1, 2, 3]);
    expect(await readOnceThisMoment(one, 'statuses:camp-1', load)).toBe(4);
  });
});
