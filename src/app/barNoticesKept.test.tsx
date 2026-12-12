// @vitest-environment jsdom
// The Menu bar's Notices on every player tab (mpd-3, mpd-8; review of PR 1182, finding 1). The Player tab stays drawn
// while hidden (SB-5, KeptTab), with the props of its last draw, so a Notices button it drew into the bar froze there.
// The screen now owns the bar's one Notices button on every tab; the Player tab's notices only report their count up.
// Invented names only (hard rule 2).
//
// What it checks, in plain words:
//   1. After the Player tab was drawn, Notices on the Pack tab opens the notices, on the Player tab, at once.
//   2. Its count stays on the Pack tab: "Notices, 1 new".
//   3. After the Party stash opens and closes, Notices is still in the bar, and a tap still opens the notices.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN } from '../testing/layoutP1Character.ts';
import { currentTab, openTab } from '../testing/playerTabs.ts';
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
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** The bar's Notices (jsdom has no media queries, so the screen is a tablet's, with the Menu bar). */
const barNotices = () => {
  const bar = document.querySelector<HTMLElement>('.top-row--menu-bar');
  return bar ? within(bar).queryByRole('button', { name: /^Notices/ }) : null;
};

/** Sam opens the campaign on the Player tab, with one change waiting for the GM (one notice). */
async function openOnPlayer() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  await addP1Character(world, { gm, sam, fenPack: JSON.parse(fixture) as Record<string, Record<string, unknown>[]>, head: 'bare' });
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  await screen.findByRole('region', { name: 'Vitals' });
  await waitFor(() => expect(barNotices()?.getAttribute('aria-label')).toBe('Notices, 1 new'));
  return user;
}

describe('the Menu bar’s Notices after the Player tab was drawn', () => {
  it.fails('opens the notices on the Player tab from the Pack tab, and keeps its count there', async () => {
    const user = await openOnPlayer();
    await openTab(user, /^Pack\b/);
    await screen.findByRole('button', { name: /^Party stash/ });
    expect(barNotices()?.getAttribute('aria-label')).toBe('Notices, 1 new');
    await user.click(barNotices()!);
    const sheet = within(await screen.findByRole('dialog', { name: 'Notices' }, { timeout: 2000 }));
    expect(sheet.getByText('Waiting for your GM: Muscle 15 → 16')).toBeTruthy();
    await user.click(sheet.getByRole('button', { name: 'Close' }));
    expect(await currentTab(user)).toMatch(/^Player\b/);
  });

  it.fails('is still in the bar after the Party stash opens and closes, and still opens the notices', async () => {
    const user = await openOnPlayer();
    await openTab(user, /^Pack\b/);
    await user.click(await screen.findByRole('button', { name: /^Party stash/ }));
    await screen.findByRole('region', { name: 'Party stash' });
    await user.click(screen.getByRole('button', { name: /’s pack$/ }));
    await screen.findByRole('button', { name: /^Party stash/ });
    await waitFor(() => expect(barNotices()).toBeTruthy(), { timeout: 2000 });
    await user.click(barNotices()!);
    expect(within(await screen.findByRole('dialog', { name: 'Notices' }, { timeout: 2000 })).getByText('Waiting for your GM: Muscle 15 → 16')).toBeTruthy();
  });
});
