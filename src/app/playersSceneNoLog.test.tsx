// @vitest-environment jsdom
// The players' Scene has no log lines at its foot (#2312; docs/specs/scene-build.md, SB3 and SB18: "Recently" leaves
// both Scenes). For those five lines each player's device read a page of the log, its names and the notes after every
// change at the table. Purpose, in plain words:
//   1. With a player's Scene open, a line the GM logs brings no read of the log's page, of its names or of the notes;
//      the Scene itself still reads for it.
//   2. No "Recently" stands on a player's Scene (on the GM's views of a Scene: gmView.test.tsx, purpose 15).
//   3. The whole log still opens from the Log button, with its lines and notes (its Undo on a player's Scene:
//      travelCard.test.tsx, the log line's Undo of a forced march).
// Invented names only.
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { addNote } from '../core/notes.ts';
import { setPlace } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});

const registry = createAppRegistry();
let world: FakeWorld;
let campaign: string;
let priya: CurrentUser;
let sam: CurrentUser;

beforeEach(async () => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const player = world.addPerson('sam@lantern.example', 'Sam');
  campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: player });
  world.addMember(campaign, player, 'player', wren);
  priya = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
  sam = { id: player, roles: { [campaign]: 'player' } } as CurrentUser;
  world.signInAs(gm);
  await world.db.rpc('start_session', { campaign });
  await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const settle = () => act(async () => new Promise((done) => setTimeout(done, 900)));

async function playersScene() {
  world.signInAs(sam.id);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Scene');
  await screen.findByRole('button', { name: 'Move on' });
  await settle();
  return user;
}

/** Every table read and database function the screens send from now on, by name (not the stand-in's own). */
function requests() {
  const from = world.db.from.bind(world.db) as (table: string) => { select: (columns?: string) => unknown };
  const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
  const own = () => (new Error().stack ?? '').includes('fakeDb.ts');
  const names: string[] = [];
  vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
    const query = from(table);
    if (own()) return query;
    const select = query.select.bind(query);
    query.select = (columns?: string) => {
      // Only the log's own page reads its lines with their group (core/events.ts); the finds' toasts read theirs without.
      names.push(table === 'events' && columns?.includes('group_number') ? 'the log page' : table);
      return select(columns);
    };
    return query;
  }) as never);
  vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
    if (!own()) names.push(name);
    return rpc(name, args);
  }) as never);
  return names;
}

describe("the players' Scene and the log (#2312)", () => {
  // Purposes 1 and 2.
  it("reads no log page, names or notes for a line the GM logs, and shows no recent lines", async () => {
    await playersScene();
    expect(screen.queryByRole('region', { name: 'Recently' })).toBeNull();
    const names = requests();
    world.signInAs(priya.id);
    const moved = await act(async () => runCommand(registry, world.db, priya, setPlace, { campaignId: campaign, group: 1, name: 'Fenwick Hole', placeId: null, packEntry: null }));
    expect(moved.ok).toBe(true);
    world.signInAs(sam.id);
    names.splice(0);
    await settle();
    expect(names.length).toBeGreaterThan(0);
    expect(names.filter((name) => ['the log page', 'log_names', 'notes'].includes(name))).toEqual([]);
  }, 20_000);

  // Purpose 3.
  it('opens the whole log from the Log button, with its lines and notes', async () => {
    world.signInAs(sam.id);
    expect((await runCommand(registry, world.db, sam, addNote, { campaignId: campaign, text: 'The ferryman lies.' })).ok).toBe(true);
    const user = await playersScene();
    const names = requests();
    await openTab(user, 'Log');
    const log = within(await screen.findByRole('dialog', { name: 'Log' }));
    expect(await log.findByText(/The ferryman lies\./)).toBeTruthy();
    expect(log.getByRole('button', { name: 'Write a note' })).toBeTruthy();
    expect(names.filter((name) => name === 'the log page').length).toBeGreaterThan(0);
    expect(names).toContain('log_names');
  }, 20_000);
});
