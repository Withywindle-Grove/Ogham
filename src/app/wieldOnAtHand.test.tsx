// @vitest-environment jsdom
// Review of PR #1076, Important 1 (#1064's hold), on a drawn row: the Player tab's pinned rows on the campaign store, as
// playerTabStore.test.tsx taps Wield there, against the shared P1-like character (Brannoch: the reed spear in hand, the
// eel knife pinned) with a two-handed bog maul pinned too. Invented names only (hard rule 2). What it checks:
//   1. Wield the knife; after its answer, before the Scene's read that follows it, Wield the maul (which puts the spear
//      and the knife away, the knife still at the version the row shows): the maul's Wield is saved, nothing is
//      refused, no error toast shows, and only the maul is in hand.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN } from '../testing/layoutP1Character.ts';
import { numberedTicks } from '../testing/numberedTicks.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let sam = '';
let brannoch = '';
const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;

beforeEach(async () => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  brannoch = await addP1Character(world, { gm, sam, fenPack });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const settle = () => act(async () => new Promise((done) => setTimeout(done, 400)));
const lineOf = (id: string) => world.tables.inventory_lines.find((l) => l.id === id)!;

describe('Wield on a pinned row between an answer and its read (PR #1076, Important 1)', () => {
  // Purpose 1.
  it('saves a second Wield tapped before the first one’s read, with nothing refused and two hands kept', async () => {
    const knife = lineOf('line-p1-knife');
    world.tables.inventory_lines.push({ ...structuredClone(knife), id: 'line-p1-maul', name: 'Bog maul', item_data: { ...(knife.item_data as Record<string, unknown>), hands: 2 }, created_at: '2026-11-15T09:59:00Z' });
    // Each weapon's line carries its version, as the database's do, so a put-away is sent with one.
    for (const id of ['line-p1-spear', 'line-p1-knife', 'line-p1-maul']) lineOf(id).version = 1;
    numberedTicks(world, String(world.tables.actors.find((a) => a.id === brannoch)!.campaign_id));
    world.signInAs(sam);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
    expect(await screen.findByRole('region', { name: 'Pinned' })).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Opening…')).toBeNull());
    await settle();
    // From here the store's reads (the Scene's and the Player tab's) wait until released.
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => PromiseLike<unknown>;
    let gate = true;
    const waiting: (() => void)[] = [];
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
      if (!['scene_for_players', 'player_tab_for_players'].includes(name) || !gate) return rpc(name, args);
      const later = new Promise<void>((go) => waiting.push(go)).then(() => rpc(name, args));
      return { then: (done: (v: unknown) => unknown, fail?: (r: unknown) => unknown) => later.then(done, fail) };
    }) as never);
    const pinned = () => within(screen.getByRole('region', { name: 'Pinned' }));
    await user.click(pinned().getByRole('button', { name: 'Wield Eel knife' }));
    await waitFor(() => expect(lineOf('line-p1-knife').equipped).toBe(true));
    await settle();
    expect(waiting.length).toBeGreaterThan(0);
    // The knife's Wield is saved (version 2), and the row still shows it at version 1.
    expect(lineOf('line-p1-knife').version).toBe(2);
    await user.click(pinned().getByRole('button', { name: 'Wield Bog maul' }));
    await settle();
    gate = false;
    for (const go of waiting.splice(0)) go();
    await waitFor(() => expect(lineOf('line-p1-maul').equipped).toBe(true));
    await settle();
    expect(['line-p1-spear', 'line-p1-knife', 'line-p1-maul'].filter((id) => lineOf(id).equipped)).toEqual(['line-p1-maul']);
    expect(screen.queryByText(/Someone changed this first|Not saved/)).toBeNull();
  });
});
