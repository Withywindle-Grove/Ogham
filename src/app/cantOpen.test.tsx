// @vitest-environment jsdom
// A fault above the tabs never leaves a blank page (#2696; page 143, approved 2027-01-02), through the whole app. The guards'
// own rules: campaignGuard.test.tsx. Invented names only. Each test's purpose stands above it.
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCampaignStores } from '../core/campaignStore.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';

const FIRST = 'This campaign couldn’t open.';
const APP = 'The app couldn’t open.';

// The parts that a test breaks: each throws while its name is in `broken`, or for the one campaign named there.
const broken = vi.hoisted(() => new Set<string>());
const breakable = vi.hoisted(() => (name: string, Real: unknown) => (props: { campaign?: { name: string } }) => {
  if (broken.has(name) || broken.has(`${name} of ${props.campaign?.name}`)) throw new Error(`${name} is broken`);
  return (Real as (props: unknown) => never)(props);
});
vi.mock('./GmCampaign.tsx', async (original) => {
  const actual = await original<typeof import('./GmCampaign.tsx')>();
  return { ...actual, GmCampaign: breakable('gm', actual.GmCampaign) };
});
vi.mock('./Characters.tsx', async (original) => {
  const actual = await original<typeof import('./Characters.tsx')>();
  return { ...actual, PlayerCampaign: breakable('player', actual.PlayerCampaign), CreateCharacter: breakable('create', actual.CreateCharacter) };
});
vi.mock('./Campaigns.tsx', async (original) => {
  const actual = await original<typeof import('./Campaigns.tsx')>();
  return { ...actual, CampaignPicker: breakable('picker', actual.CampaignPicker) };
});
vi.mock('./LibraryScreen.tsx', async (original) => {
  const actual = await original<typeof import('./LibraryScreen.tsx')>();
  return { ...actual, LibraryScreen: breakable('library', actual.LibraryScreen) };
});
vi.mock('../ui/ToastHost.tsx', async (original) => {
  const actual = await original<typeof import('../ui/ToastHost.tsx')>();
  return { ...actual, ToastHost: breakable('shell', actual.ToastHost) };
});
vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

beforeEach(() => {
  broken.clear();
  sessionStorage.clear();
  localStorage.clear();
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  // React says every caught fault in the console; these tests cause them on purpose.
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** Priya runs Fenwick Hole and the Lantern Road; Sam plays in both. */
function start(as: 'gm' | 'player') {
  const world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  for (const name of ['Fenwick Hole', 'The Lantern Road']) world.addMember(world.addCampaign(name, gm), sam, 'player');
  world.signInAs(as === 'gm' ? gm : sam);
  clearCampaignStores(world.db, null);
  render(<Root db={world.db} />);
  return userEvent.setup();
}

const button = (name: string | RegExp) => screen.findByRole('button', { name });
const yourCampaigns = () => screen.findByRole('heading', { name: 'Your campaigns' });

describe('a campaign that can’t open', () => {
  // Purpose: a fault in the GM's or the player's campaign shows the band, and the way back leads to another that opens.
  it.each(['gm', 'player'] as const)('shows the band to the %s, and another campaign opens', async (as) => {
    broken.add(`${as} of Fenwick Hole`);
    const user = start(as);
    await user.click(await button(/Fenwick Hole/));
    expect((await screen.findByRole('alert')).textContent).toBe(FIRST);
    expect(await button('Reload')).toBeTruthy();
    await user.click(await button('‹ Your campaigns'));
    await yourCampaigns();
    expect(screen.queryByText(FIRST)).toBeNull();
    await user.click(await button(/The Lantern Road/));
    await vi.waitFor(() => expect(document.querySelector('.top-row')).toBeTruthy());
    expect(screen.queryByText(FIRST)).toBeNull();
  });

  // Purpose: making a character is a campaign's screen too, so its fault shows the same band and way back.
  it('shows the band when making a character is broken', async () => {
    broken.add('create');
    const user = start('player');
    await user.click(await button(/Fenwick Hole/));
    await user.click(await button('Create your character'));
    expect((await screen.findByRole('alert')).textContent).toBe(FIRST);
    await user.click(await button('‹ Your campaigns'));
    await yourCampaigns();
  });
});

describe('the app that can’t open', () => {
  // Purpose: a fault in Your campaigns shows the band under the app's name, and Sign out still works over it.
  it('shows the band under the app’s name, and Sign out shows sign-in', async () => {
    broken.add('picker');
    const user = start('gm');
    expect((await screen.findByRole('alert')).textContent).toBe(APP);
    expect(document.querySelector('.wordmark--head')).toBeTruthy();
    await user.click(await button('Account and device options'));
    await user.click(await screen.findByText('Sign out'));
    expect(await screen.findByLabelText(/email/i)).toBeTruthy();
    expect(screen.queryByText(APP)).toBeNull();
  });

  // Purpose: a broken Rules library leaves no place to reload into, so Reload can't open it again and again.
  it('keeps no place for a broken library', async () => {
    broken.add('library');
    const user = start('gm');
    await yourCampaigns();
    await user.click(await button('Account and device options'));
    await user.click(await screen.findByText('Rules library'));
    expect((await screen.findByRole('alert')).textContent).toBe(APP);
    expect(document.querySelector('.wordmark--head')).toBeTruthy();
    const { keepPlaceForReload } = await import('./placeOnReload.ts');
    act(() => keepPlaceForReload());
    expect(sessionStorage.getItem('grimoire.placeOnReload')).toBeNull();
  });

  // Purpose: a fault in the shell, where the app's name can't be drawn either, shows the band alone.
  it('shows the band alone when the shell is broken', async () => {
    broken.add('shell');
    start('gm');
    expect((await screen.findByRole('alert')).textContent).toBe(APP);
    expect(document.querySelector('.wordmark')).toBeNull();
    expect(screen.getAllByRole('button').map((el) => el.textContent)).toEqual(['Reload']);
  });
});
