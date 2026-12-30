// @vitest-environment jsdom
// The PR 1182 review's GM nits (#1169; rulings mpd-1, mpd-7), against the stand-in database. jsdom has no media
// queries, so these screens are a tablet's unless a test sets a phone's window. Purposes, each a plain sentence:
//   1. The "Edit the campaign" pop-up names its form once: the dialog carries the name, the form inside takes none.
//   2. In the GM's view of a player, while the sheet can't be read, a tablet shows the Menu bar (≡ and "‹ Players"),
//      not the old row with Log and ⋯, and "‹ Players" still goes back.
//   3. On a phone the GM's screen reads the campaign's name and sigil once, not once for the screen and again for its
//      heading.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { findRenameTap, findScene } from '../testing/gmBar.ts';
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
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.removeItem('grimoire.lastPlace');
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
  delete (window as { matchMedia?: unknown }).matchMedia;
});

function table() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  world.signInAs(gm);
  return { gm, campaign, wren };
}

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

describe("the GM's Menu bar, review nits", () => {
  it('1. the pop-up names its form once', async () => {
    table();
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await user.click(await findRenameTap('The Ash Barrows'));
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit the campaign' }));
    expect(dialog.getByLabelText('Campaign name')).toBeTruthy();
    expect(dialog.queryByRole('form')).toBeNull();
  });

  it("2. the view's sheet that can't be read keeps the Menu bar on a tablet", async () => {
    const { wren } = table();
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await findScene();
    // Players from the drawer: with nothing waiting, Notices says so instead of opening Players (#1257).
    await openTab(user, /^Players/);
    // The character can't be read (its row hidden from the read, as a failed connection would leave it).
    const kept = world.tables.actors;
    world.tables.actors = kept.filter((a) => a.id !== wren);
    await user.click(await screen.findByRole('button', { name: 'View Wren’s sheet' }));
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'Couldn’t load Wren’s sheet.');
    const bar = document.querySelector<HTMLElement>('.top-row--menu-bar');
    expect(bar).not.toBeNull();
    expect(within(bar!).getByRole('button', { name: 'Menu' })).toBeTruthy();
    expect(within(bar!).queryByRole('button', { name: 'Log' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Character options' })).toBeNull();
    world.tables.actors = kept;
    await user.click(within(bar!).getByRole('button', { name: '‹ Players' }));
    await screen.findByRole('button', { name: 'Invite a player' });
  });

  it("3. a phone reads the campaign's heading once", async () => {
    windowOf(375);
    table();
    // Counts the reads of the campaign's name and sigil (loadCampaignHeading's select).
    let reads = 0;
    const from = world.db.from.bind(world.db);
    (world.db as { from: unknown }).from = (name: string) => {
      const query = from(name as never) as unknown as { select: (...args: unknown[]) => unknown };
      if (name !== 'campaigns') return query;
      const select = query.select.bind(query);
      query.select = (...args: unknown[]) => {
        if (args[0] === 'name, sigil_asset_id') reads += 1;
        return select(...args);
      };
      return query;
    };
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    // The Scene has no heading (SB2, #1670); Players has it.
    await openTab(user, /^Players/);
    expect(await screen.findByRole('button', { name: 'Change the campaign sigil' })).toBeTruthy();
    await new Promise((r) => setTimeout(r, 50));
    await waitFor(() => expect(reads).toBe(1));
  });
});
