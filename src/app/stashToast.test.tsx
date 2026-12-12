// @vitest-environment jsdom
// The party stash's toast (K18e of docs/specs/scene-pack.md, piece F; page 45's FD2 and FD2b, approved 2026-11-26;
// sb4-1 to sb4-3), on the Player screen against the stand-in database. Invented names only (hard rule 2). Purposes:
//   1. A GM's send to the stash while the player's screen is open raises one toast, with no Undo, on any tab (the
//      Player tab, the Pack), and no card, no count on the Pack's icon and no "New" tag.
//   2. A reload raises no second toast for the same send; a send made while the screen was closed raises none (sb4-1).
//   3. A send made while the player was offline, or while her screen was hidden (locked, another app in front), raises
//      none when she comes back (sb4-1).
//   4. The GM's Undo of a send raises none on the player's screen (sb4-3).
//   5. The GM's screen raises none: the GM's view of a character as the player.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { findTab, openTab } from '../testing/playerTabs.ts';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand } from '../core/commands.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { giveFind, undoFind } from '../modules/expedition/findSend.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const registry = createAppRegistry();
let world: FakeWorld;
let campaign = '';
let gm = '';
let sam = '';
let wren = '';

const LAMP_OIL = 'Your GM put Lamp oil ×8 in the party stash.';

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.removeItem('grimoire.packOpen');
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const asGm = () => ({ id: gm, roles: { [campaign]: 'gm' as const } });

/** Wren (Sam's), and a place for the GM's sends. */
async function stashWorld() {
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  campaign = world.addCampaign('The Ash Barrows', gm);
  wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  world.tables.places.push({ id: 'place-stair', campaign_id: campaign, name: 'The Reed Stair', players_name: 'A stair', undone: false, version: 1 });
  world.signInAs(gm);
  await world.db.from('purses' as never).select('*');
  world.signInAs(sam);
}

/** One send from the GM (K16b), to the stash (`to` null) or a character, then signed back in as `back`. Its first line's id. */
async function send(things: { name: string; qty: number }[], { to = null, back = sam }: { to?: string | null; back?: string } = {}) {
  world.signInAs(gm);
  const done = await runCommand(registry, world.db, asGm(), giveFind, { campaignId: campaign, to, placeId: 'place-stair', things, coins: {}, rows: [] });
  if (!done.ok) throw new Error(done.message);
  world.signInAs(back);
  return done.value.eventId;
}

async function openAs(who: string) {
  world.signInAs(who);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  return user;
}

const lampOil = [{ name: 'Lamp oil', qty: 8 }];
/** The Player tab, opened. */
const opened = () => screen.findByRole('region', { name: 'Vitals' });
const toastSays = (text: string) => screen.findByText(text, { selector: '.toast__text, .toast__text *' });
/** Long enough for the log's reload (400 ms after the burst) and its reads to have come back, had there been a toast. */
const settle = () => new Promise((r) => setTimeout(r, 700));

describe('The party stash’s toast (K18e)', () => {
  it('a GM’s send to the stash raises one toast on the Player tab, with no Undo, no card, no count and no tag', async () => {
    await stashWorld();
    const user = await openAs(sam);
    await opened();
    await settle();
    await send(lampOil);
    const toast = (await toastSays(LAMP_OIL)).closest('.toast')!;
    expect(document.querySelectorAll('.toast')).toHaveLength(1);
    expect(within(toast as HTMLElement).queryByRole('button')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'New in your pack' })).toBeNull();
    // No count: the drawer's Pack row says its name alone (a tablet, mpd-2).
    expect((await findTab(user, /^Pack/)).textContent).toBe('Pack');
    expect(document.querySelector('.pack__new')).toBeNull();
  });

  it('raises the toast on the Pack tab too', async () => {
    await stashWorld();
    const user = await openAs(sam);
    await openTab(user, /^Pack/);
    await settle();
    await send(lampOil);
    expect(await toastSays(LAMP_OIL)).toBeTruthy();
    expect(document.querySelector('.pack__new')).toBeNull();
  });

  it('a reload raises no second toast, and a send made while the screen was closed raises none', async () => {
    await stashWorld();
    await openAs(sam);
    await settle();
    await send(lampOil);
    await toastSays(LAMP_OIL);
    cleanup();
    await send([{ name: 'Bronze ring', qty: 1 }]);
    await openAs(sam);
    await opened();
    await settle();
    expect(document.querySelector('.toast')).toBeNull();
  });

  it('a send made while the player was offline raises none when she comes back', async () => {
    await stashWorld();
    await openAs(sam);
    await settle();
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    window.dispatchEvent(new Event('offline'));
    await send(lampOil);
    await settle();
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    window.dispatchEvent(new Event('online'));
    await settle();
    expect(screen.queryByText(LAMP_OIL)).toBeNull();
    // Back online, the next send is told.
    await send([{ name: 'Bronze ring', qty: 1 }]);
    expect(await toastSays('Your GM put Bronze ring in the party stash.')).toBeTruthy();
  });

  it('sends made while the screen was hidden raise none when she comes back', async () => {
    const shown = (state: 'hidden' | 'visible') => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: state });
      document.dispatchEvent(new Event('visibilitychange'));
    };
    await stashWorld();
    await openAs(sam);
    await settle();
    try {
      shown('hidden');
      await send(lampOil);
      await settle();
      await send([{ name: 'Silver key', qty: 1 }]);
      await settle();
      shown('visible');
      await settle();
      expect(document.querySelector('.toast')).toBeNull();
      // Back in front, the next send is told.
      await send([{ name: 'Bronze ring', qty: 1 }]);
      expect(await toastSays('Your GM put Bronze ring in the party stash.')).toBeTruthy();
    } finally {
      delete (document as { visibilityState?: unknown }).visibilityState;
    }
  });

  it('the GM’s Undo of a send raises none', async () => {
    await stashWorld();
    const sent = await send(lampOil);
    await openAs(sam);
    await opened();
    await settle();
    world.signInAs(gm);
    const undone = await runCommand(registry, world.db, asGm(), undoFind, { campaignId: campaign, eventId: sent });
    expect(undone.ok).toBe(true);
    world.signInAs(sam);
    await settle();
    expect(document.querySelector('.toast')).toBeNull();
  });

  it('a send to a character raises no stash toast', async () => {
    await stashWorld();
    await openAs(sam);
    await settle();
    await send([{ name: 'Bronze ring', qty: 1 }], { to: wren });
    await screen.findByRole('heading', { name: 'New in your pack' });
    await settle();
    expect(document.querySelector('.toast')).toBeNull();
  });

  it('the GM’s view of a character as the player raises none', async () => {
    await stashWorld();
    const user = await openAs(gm);
    await user.click(within(await screen.findByRole('navigation', { name: 'Campaign sections' })).getByRole('button', { name: /^Players/ }));
    await user.click(await screen.findByRole('button', { name: 'View Wren’s sheet' }));
    await screen.findByRole('heading', { name: /Wren/ });
    await settle();
    await send(lampOil, { back: gm });
    await settle();
    await waitFor(() => expect(screen.queryByText(LAMP_OIL)).toBeNull());
  });
});
