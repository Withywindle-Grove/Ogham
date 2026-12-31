// @vitest-environment jsdom
// One broken tab does not take the app with it (#2694; the pictures error-page-*.png, approved 2026-12-30). Invented
// names only. Each test's purpose stands above it.
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN } from '../testing/layoutP1Character.ts';
import { currentTab, openLog, openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { notePlace } from './placeOnReload.ts';
import { TAB_FAULT, TAB_FAULT_AGAIN, TabGuard } from './TabGuard.tsx';

// The parts that a test breaks: each throws while its name is in `broken`, as a fault in the code would.
const broken = vi.hoisted(() => new Set<string>());
const breakable = vi.hoisted(() => (name: string, Real: unknown) => (props: unknown) => {
  if (broken.has(name)) throw new Error(`${name} is broken`);
  return (Real as (props: unknown) => never)(props);
});
vi.mock('./playerPage/PlayerPage.tsx', async (original) => {
  const actual = await original<typeof import('./playerPage/PlayerPage.tsx')>();
  return { ...actual, PlayerPage: breakable('player', actual.PlayerPage) };
});
vi.mock('./packPage/PackPage.tsx', async (original) => {
  const actual = await original<typeof import('./packPage/PackPage.tsx')>();
  return { ...actual, PackPage: breakable('pack', actual.PackPage) };
});
vi.mock('./SceneTime.tsx', async (original) => {
  const actual = await original<typeof import('./SceneTime.tsx')>();
  return { ...actual, SceneTime: breakable('scene', actual.SceneTime) };
});
vi.mock('./RulesForCampaign.tsx', async (original) => {
  const actual = await original<typeof import('./RulesForCampaign.tsx')>();
  return { ...actual, RulesForCampaign: breakable('rules', actual.RulesForCampaign) };
});
vi.mock('./LogView.tsx', async (original) => {
  const actual = await original<typeof import('./LogView.tsx')>();
  return { ...actual, LogView: breakable('log', actual.LogView) };
});
vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

beforeEach(() => {
  broken.clear();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/?new=player');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  // React says every caught fault in the console; these tests cause them on purpose.
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const button = (name: string) => screen.getByRole('button', { name });

describe('a tab’s guard', () => {
  const lantern = { broken: true };
  function Lantern() {
    if (lantern.broken) throw new Error('the lantern is broken');
    return <p>Lantern lit</p>;
  }
  beforeEach(() => {
    lantern.broken = true;
  });

  // Purpose: the first fault says so with Try again, and Try again draws the tab afresh once the fault has gone.
  it('says the page couldn’t open, and Try again opens it', async () => {
    const user = userEvent.setup();
    render(
      <TabGuard>
        <Lantern />
      </TabGuard>,
    );
    expect(screen.getByRole('alert').textContent).toBe('This page couldn’t open.');
    lantern.broken = false;
    await user.click(button('Try again'));
    expect(screen.getByText('Lantern lit')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  // Purpose: the same fault back after Try again offers Reload in its place, with the focus of the button that went, and
  // Reload keeps the person's place, then loads the app again.
  it('offers Reload when the fault comes back, and Reload keeps the place', async () => {
    const user = userEvent.setup();
    notePlace('user-sam', { kind: 'library' });
    let placeAtReload: string | null = null;
    const reload = vi.fn(() => {
      placeAtReload = sessionStorage.getItem('grimoire.placeOnReload');
    });
    render(
      <TabGuard reload={reload}>
        <Lantern />
      </TabGuard>,
    );
    await user.click(button('Try again'));
    expect(screen.getByRole('alert').textContent).toBe('This page still can’t open. The other pages work.');
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(document.activeElement).toBe(button('Reload'));
    await user.click(button('Reload'));
    expect(reload).toHaveBeenCalledTimes(1);
    expect(placeAtReload).toContain('"userId":"user-sam"');
  });

  // Purpose: a kept tab that is left and shown again draws afresh, and a fault still there starts at Try again.
  it('forgets the fault when the tab is shown again', async () => {
    const user = userEvent.setup();
    const tab = (shown: boolean) => (
      <TabGuard shown={shown}>
        <Lantern />
      </TabGuard>
    );
    const { rerender } = render(tab(true));
    await user.click(button('Try again'));
    expect(screen.getByRole('alert').textContent).toBe(TAB_FAULT_AGAIN);
    rerender(tab(false));
    rerender(tab(true));
    expect(screen.getByRole('alert').textContent).toBe(TAB_FAULT);
    lantern.broken = false;
    rerender(tab(false));
    expect(screen.queryByText('Lantern lit')).toBeNull();
    rerender(tab(true));
    expect(screen.getByText('Lantern lit')).toBeTruthy();
  });

  // Purpose: a fault long after a Try again that worked is a new one, so it starts with Try again, not with "still".
  it('starts with Try again for a later fault', () => {
    vi.useFakeTimers();
    const tab = () => (
      <TabGuard>
        <Lantern />
      </TabGuard>
    );
    const { rerender } = render(tab());
    lantern.broken = false;
    act(() => button('Try again').click());
    expect(screen.getByText('Lantern lit')).toBeTruthy();
    vi.advanceTimersByTime(60 * 1000);
    lantern.broken = true;
    rerender(tab());
    expect(screen.getByRole('alert').textContent).toBe(TAB_FAULT);
  });

  // Purpose: the top row's words stand while the tab is broken, and a fault in them too leaves the line alone.
  it('keeps the header, and does without it when it is broken too', () => {
    const { unmount } = render(
      <TabGuard header={<p>Day 14</p>}>
        <Lantern />
      </TabGuard>,
    );
    expect(screen.getByText('Day 14')).toBeTruthy();
    unmount();
    render(
      <TabGuard header={<Lantern />}>
        <Lantern />
      </TabGuard>,
    );
    expect(screen.getByRole('alert').textContent).toBe(TAB_FAULT);
  });
});

/** Brannoch's campaign, as the layout page's ?p1= makes it, opened by his player or by the GM. */
async function open(as: 'player' | 'gm') {
  const world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  await addP1Character(world, { gm, sam, fenPack: JSON.parse(fixture) as Record<string, Record<string, unknown>[]> });
  world.signInAs(as === 'gm' ? gm : sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  return user;
}

const vitals = () => screen.findByRole('region', { name: 'Vitals' });

describe('a player’s tabs', () => {
  // Purpose: a fault in one tab leaves the others at work, and the tab opens again once the fault has gone.
  it('a broken Pack leaves the Player tab at work, and opens when it is shown again', async () => {
    broken.add('pack');
    const user = await open('player');
    await vitals();
    await openTab(user, 'Pack');
    expect(await screen.findByText(TAB_FAULT)).toBeTruthy();
    await openTab(user, 'Player');
    expect(await vitals()).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    broken.clear();
    await openTab(user, 'Pack');
    await waitFor(() => expect(document.querySelector('.player__tab:not([hidden]) .pack-page')).toBeTruthy());
    expect(screen.queryByText(TAB_FAULT)).toBeNull();
  });

  // Purpose: the way to the person's other characters does not go with the broken page; an approved character's Edit is
  // a pop-up of that page, so it goes.
  it('a broken Player tab keeps Your characters under ⋯', async () => {
    broken.add('player');
    const user = await open('player');
    await screen.findByText(TAB_FAULT);
    await user.click(await screen.findByRole('button', { name: 'Character options' }));
    expect(await screen.findByText('Your characters')).toBeTruthy();
    expect(screen.queryByText('Edit')).toBeNull();
  });

  // Purpose: the Player tab and the Scene are guarded too, and the top row keeps its day while they are broken.
  it.each([
    ['player', 'Player'],
    ['scene', 'Scene'],
  ])('a broken %s tab shows the line under a top row that still says the day', async (part, tab) => {
    broken.add(part);
    const user = await open('player');
    await openTab(user, tab);
    const line = (await screen.findAllByText(TAB_FAULT)).find((el) => !el.closest('[hidden]'));
    expect(line).toBeTruthy();
    await waitFor(() => expect(document.querySelector('.top-row__words--date')?.textContent).toMatch(/^Day \d/));
  });

  // Purpose: a fault in the log stays in the log, and Close still closes it.
  it('a broken log closes, and the tab under it works', async () => {
    broken.add('log');
    const user = await open('player');
    await vitals();
    await openLog(user);
    expect(await screen.findByText(TAB_FAULT)).toBeTruthy();
    await user.click(button('Close'));
    expect(screen.queryByText(TAB_FAULT)).toBeNull();
    expect(await vitals()).toBeTruthy();
  });
});

describe('the GM’s sections', () => {
  // Purpose: a fault in the GM's Scene leaves Players at work, whose strip of time is a part of the Scene too, and the
  // day in the top row; back on the Scene, a fault that has gone is not remembered.
  it('a broken Scene leaves Players at work', async () => {
    broken.add('scene');
    const user = await open('gm');
    expect(await screen.findByText(TAB_FAULT)).toBeTruthy();
    await waitFor(() => expect(document.querySelector('.top-row__words--date')?.textContent).toMatch(/^Day \d/));
    await openTab(user, 'Players');
    expect(await screen.findByRole('heading', { name: 'Players and characters' })).toBeTruthy();
    expect(screen.queryByText(TAB_FAULT)).toBeNull();
    broken.clear();
    await openTab(user, 'Scene');
    await waitFor(() => expect(document.querySelector('.groups-layout')).toBeTruthy());
    expect(screen.queryByText(TAB_FAULT)).toBeNull();
  });

  // Purpose: Try again on a section that is still broken says the second line, and the section stays the one that shows.
  it('broken Rules say the second line after Try again', async () => {
    broken.add('rules');
    const user = await open('gm');
    await openTab(user, 'Rules');
    await screen.findByText(TAB_FAULT);
    await user.click(button('Try again'));
    expect(await screen.findByText(TAB_FAULT_AGAIN)).toBeTruthy();
    expect(await currentTab(user)).toMatch(/^Rules/);
  });
});
