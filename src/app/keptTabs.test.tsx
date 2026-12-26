// @vitest-environment jsdom
// A player's tabs stay drawn (SB-5, #883; docs/specs/speed-batch.md, SB-5 and Seam 2). Invented names and coins only
// (hard rule 2). What it checks, in plain words:
//   1. A tab change mounts nothing again: each tab's part is mounted once, however often the tabs change.
//   2. A hidden tab's controls cannot take focus: they are inside the `hidden` attribute, out of the tab order.
//   3. A sheet open on a tab closes when the tab changes, and is still closed when the tab shows again.
//   4. With every tab drawn, a change the GM makes sends the same reads as with the Player tab alone drawn: the hidden
//      tabs read nothing; a hidden tab reads when it shows again.
//   6. On a landscape tablet the head band (la-12) stays drawn too, outside the tab's pane: the head mounts once, and
//      the band is hidden while another tab shows.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { openTab } from '../testing/playerTabs.ts';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand } from '../core/commands.ts';
import { clearCampaignStores } from '../core/campaignStore.ts';
import { addCoin, type Coins } from '../modules/inventory/purse.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { createAppRegistry } from './commandRegistry.ts';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

// Each tab's own part counts its mounts: the Pack's list (also At hand's, on the Player tab), the Scene's time band and
// the Player tab's head.
const mounts = vi.hoisted(() => ({ pack: 0, scene: 0, head: 0 }));
function counted<P extends object>(Part: (props: P) => unknown, key: keyof typeof mounts) {
  return async () => {
    const { createElement, useEffect } = await import('react');
    return (props: P) => {
      useEffect(() => {
        mounts[key] += 1;
      }, []);
      return createElement(Part as never, props as never);
    };
  };
}
vi.mock('./PackScreen.tsx', async (original) => {
  const real = await original<typeof import('./PackScreen.tsx')>();
  return { ...real, PackScreen: await counted(real.PackScreen, 'pack')() };
});
vi.mock('./SceneTime.tsx', async (original) => {
  const real = await original<typeof import('./SceneTime.tsx')>();
  return { ...real, SceneTime: await counted(real.SceneTime, 'scene')() };
});
vi.mock('./player/PlayerHead.tsx', async (original) => {
  const real = await original<typeof import('./player/PlayerHead.tsx')>();
  return { ...real, PlayerHead: await counted(real.PlayerHead, 'head')() };
});

let world: FakeWorld;
let campaign = '';
let gm = '';
let sam = '';
let wren = '';

beforeEach(async () => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/?new=player');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  Object.assign(mounts, { pack: 0, scene: 0, head: 0 });
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  campaign = world.addCampaign('The Ash Barrows', gm);
  wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  world.tables.inventory_lines.push({
    id: 'line-coil', campaign_id: campaign, actor_id: wren, location_id: null, library_entry_id: null, name: 'Coil of reed rope', category: 'gear',
    weight_coin: 50, slots: null, stack: 1, qty: 1, container_line_id: null, equipped: false, how_got: 'found', cost: '', notes: '', item_data: {},
    source_pack_id: null, source_entry_id: null, charges_left: null, charges_hidden: false, charges_used: 0, spent_shown: false, last_roll: null,
    pinned: false, at_hand_hidden: false, approval: 'approved', per_units: 1, version: 1, created_at: '2026-10-23T10:00:00Z',
  });
  world.signInAs(sam);
});
afterEach(() => {
  cleanup();
  clearCampaignStores(world.db, null);
  vi.restoreAllMocks();
  delete (window as { matchMedia?: unknown }).matchMedia;
});

/** A window this many pixels wide: matchMedia answers min-width and max-width queries for it. */
function windowOf(width: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  window.matchMedia = ((query: string) => {
    const min = /min-width:\s*(\d+)px/.exec(query);
    const max = /max-width:\s*(\d+)px/.exec(query);
    const matches = (!min || width >= Number(min[1])) && (!max || width <= Number(max[1])) && Boolean(min || max);
    return { matches, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false };
  }) as typeof window.matchMedia;
}

const settle = () => act(async () => new Promise((done) => setTimeout(done, 400)));
const tabButton = (name: RegExp) => within(screen.getByRole('navigation', { name: 'Main' })).getByRole('button', { name });

/** Opens the campaign as Sam (on his Player tab), settled. */
async function openAsSam() {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  expect(await screen.findByRole('region', { name: 'Vitals' })).toBeTruthy();
  await waitFor(() => expect(screen.queryByText('Opening…')).toBeNull());
  await settle();
  return user;
}

/** Shows each tab once (Scene, Pack), then the Player tab again: every tab is drawn. */
async function drawEveryTab(user: ReturnType<typeof userEvent.setup>) {
  await openTab(user, /^Scene\b/);
  await screen.findByRole('list', { name: 'Marching order, front to back' });
  await openTab(user, /^Pack\b/);
  await screen.findByRole('heading', { name: 'Wren’s pack' });
  await openTab(user, /^Player\b/);
  await screen.findByRole('region', { name: 'Vitals' });
  await settle();
}

/** The GM gives Wren coin, through the command, on his own device; then Sam's again. */
async function gmGives(coins: Coins) {
  world.signInAs(gm);
  await act(async () => {
    const to = { campaignId: campaign, actorId: wren, locationId: null, ownerUserId: sam, archived: false };
    const done = await runCommand(createAppRegistry(), world.db, { id: gm, roles: { [campaign]: 'gm' } }, addCoin, { to, coins });
    expect(done.ok).toBe(true);
  });
  world.signInAs(sam);
}

/** Each table read and each rpc the app sends, by name, from now on (not the stand-in database's own reads). */
function reads() {
  const from = world.db.from.bind(world.db) as (table: string) => unknown;
  const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
  const sent: string[] = [];
  vi.spyOn(world.db, 'from').mockImplementation(((t: string) => {
    if (!(new Error().stack ?? '').includes('fakeDb.ts')) sent.push(t);    return from(t);
  }) as never);
  vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
    sent.push(`rpc:${name}`);
    return rpc(name, args);
  }) as never);
  return sent;
}

describe("a player's tabs stay drawn (SB-5)", () => {
  // Purpose 1.
  it('mounts each tab once, however often the tabs change', async () => {
    const user = await openAsSam();
    await drawEveryTab(user);
    const drawn = { ...mounts };
    expect(drawn.head).toBe(1);
    expect(drawn.scene).toBe(1);
    for (const name of [/^Pack\b/, /^Scene\b/, /^Player\b/, /^Pack\b/, /^Player\b/]) {
      await openTab(user, name);
      await settle();
    }
    expect(mounts).toEqual(drawn);
  });

  // Purpose 2.
  it("keeps a hidden tab's controls out of focus", async () => {
    const user = await openAsSam();
    await drawEveryTab(user);
    await openTab(user, /^Pack\b/);
    // The Player tab is drawn, inside the hidden attribute, and none of its controls is reachable by role or by Tab.
    const vitals = screen.getByRole('region', { name: 'Vitals', hidden: true });
    expect(vitals.closest('[hidden]')).not.toBeNull();
    expect(screen.queryByRole('region', { name: 'Vitals' })).toBeNull();
    // The Scene's too.
    const order = screen.getByRole('list', { name: 'Marching order, front to back', hidden: true });
    expect(order.closest('[hidden]')).not.toBeNull();
    // Tabbing through the whole page reaches no control in a hidden tab.
    for (let i = 0; i < 40; i += 1) {
      await user.tab();
      expect(document.activeElement?.closest('[hidden]') ?? null).toBeNull();
    }
    // The shown tab's controls are reachable.
    expect(screen.getByRole('heading', { name: 'Wren’s pack' }).closest('[hidden]')).toBeNull();
  });

  // Purpose 3.
  it('closes a sheet open on a tab when the tab changes, and it stays closed when the tab shows again', async () => {
    // A phone: its tab bar stays on screen under a sheet (a tablet changes tab from ≡'s drawer, mpd-1).
    windowOf(375);
    const user = await openAsSam();
    await openTab(user, /^Pack\b/);
    await user.click(await screen.findByRole('button', { name: /^Coil of reed rope/ }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
    // The tab bar, under the dimmed page: a keyboard or a code path can still change the tab.
    await userEvent.setup({ pointerEventsCheck: 0 }).click(tabButton(/^Scene\b/));
    await waitFor(() => expect(screen.queryByRole('dialog', { hidden: true })).toBeNull());
    await openTab(user, /^Pack\b/);
    await settle();
    expect(screen.queryByRole('dialog', { hidden: true })).toBeNull();
    // The row opens its sheet again, as after a close by ✕.
    await user.click(screen.getByRole('button', { name: /^Coil of reed rope/ }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
  });

  // Purpose 4.
  it('sends the same reads on a change with every tab drawn as with the Player tab alone', async () => {
    // The Player tab alone.
    await openAsSam();
    let sent = reads();
    await gmGives({ crown: 1 });
    await settle();
    const alone = [...sent].sort();
    expect(alone).toContain('rpc:scene_for_players');
    cleanup();
    clearCampaignStores(world.db, null);
    vi.restoreAllMocks();
    // Every tab drawn, the Player tab shown.
    const user = await openAsSam();
    await drawEveryTab(user);
    sent = reads();
    await gmGives({ crown: 1 });
    await settle();
    expect([...sent].sort()).toEqual(alone);
    // The Pack, hidden through the change, reads when it shows again, and shows the new coin.
    const shownAt = sent.length;
    await openTab(user, /^Pack\b/);
    await waitFor(() => expect(sent.slice(shownAt)).toContain('rpc:pack_for_players'));
  });

  // Purpose 5.
  it('closes the Pack’s Add item on a tab change: back on the Pack, the list shows', async () => {
    const user = await openAsSam();
    await openTab(user, /^Pack\b/);
    await screen.findByRole('heading', { name: 'Wren’s pack' });
    await user.click(screen.getByRole('button', { name: 'Add item' }));
    expect(await screen.findByRole('dialog', { name: 'Add item' })).toBeTruthy();
    await user.type(screen.getByRole('searchbox', { name: /Search/ }), 'lantern');
    await openTab(user, /^Player\b/);
    await screen.findByRole('region', { name: 'Vitals' });
    await openTab(user, /^Pack\b/);
    await settle();
    // The list, as on main: no Add item, drawn or hidden, and nothing it held.
    expect(screen.getByRole('heading', { name: 'Wren’s pack' })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Add item', hidden: true })).toBeNull();
    expect(screen.queryByDisplayValue('lantern')).toBeNull();
  });

  // Purpose 6.
  it('keeps the head band drawn on a landscape tablet: the head mounts once, the band hides on another tab', async () => {
    // Today's page: the band goes with #1850 (99-P1 draws the portrait and the rings in the page).
    window.history.replaceState(null, '', '/');
    windowOf(1180);
    const user = await openAsSam();
    const band = document.querySelector<HTMLElement>('.player__band')!;
    expect(band).not.toBeNull();
    // The band is the screen's own row, outside the Player tab's pane.
    expect(band.closest('.player__pane')).toBeNull();
    expect(band.hidden).toBe(false);
    await drawEveryTab(user);
    expect(mounts.head).toBe(1);
    await openTab(user, /^Pack\b/);
    await settle();
    // The same band, hidden, its head still mounted.
    expect(document.querySelector('.player__band')).toBe(band);
    expect(band.hidden).toBe(true);
    await openTab(user, /^Player\b/);
    await settle();
    expect(band.hidden).toBe(false);
    expect(mounts.head).toBe(1);
  });
});
