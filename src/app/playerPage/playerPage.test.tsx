// @vitest-environment jsdom
// The Player tab's page (#1833; docs/specs/player-tab.md, PLT2), as a player and the GM use it. Its layout at each width is tests/layout/playerPage.spec.ts's. Invented names only (hard rule 2).
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../../core/files.ts';
import type { SceneState } from '../../modules/expedition/play.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN, P1_CHARACTER } from '../../testing/layoutP1Character.ts';
import { addAway, PAGE_MAP_TITLE, type AwayFlag } from '../../testing/layoutPlayerPage.ts';
import { addPlayersNotices } from '../../testing/layoutPlayersNotices.ts';
import { openTab } from '../../testing/playerTabs.ts';
import { Root } from '../App.tsx';
import { forgetCampaignSetting } from '../campaignSetting.ts';
import { newPageOn } from '../newPage.ts';
import { headerWords } from './PlayerPageHeader.tsx';

vi.mock('../services.ts', async () => {
  const { createAppRegistry } = await import('../commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let gm = '';
let sam = '';
const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;

/** A window this many pixels wide: matchMedia answers min-width and max-width queries for it. */
function setWidth(width: number) {
  window.matchMedia = ((query: string) => {
    const min = /min-width:\s*(\d+)px/.exec(query);
    const max = /max-width:\s*(\d+)px/.exec(query);
    const matches = !/max-height/.test(query) && (min !== null || max !== null) && (!min || width >= Number(min[1])) && (!max || width <= Number(max[1]));
    return { matches, media: query, addEventListener: () => undefined, removeEventListener: () => undefined };
  }) as unknown as typeof window.matchMedia;
}

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/?new=player');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  setWidth(1180);
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
  delete (window as { matchMedia?: unknown }).matchMedia;
});

async function setUp({ away, notices = false }: { away?: AwayFlag; notices?: boolean } = {}) {
  await addP1Character(world, { gm, sam, fenPack });
  const campaign = String(world.tables.campaigns[0]!.id);
  if (notices) await addPlayersNotices(world, { gm, campaign, flag: '1' });
  if (away) await addAway(world, { gm, campaign, flag: away });
}

async function asSam() {
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  await screen.findByRole('region', { name: 'Vitals' });
  await screen.findByRole('region', { name: 'Scores' });
  return user;
}

async function asGm() {
  world.signInAs(gm);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  await openTab(user, /^Players/);
  await user.click(await screen.findByRole('button', { name: `View ${P1_CHARACTER}’s sheet` }));
  await screen.findByRole('region', { name: 'Scores' });
  return user;
}

const page = () => document.querySelector('.player-page');

describe('the Player tab (#1833)', () => {
  // Purpose: the page opens with nothing in the address (#1850), and the Pack tab's switch is its own.
  it('opens with no switch in the address', async () => {
    window.history.replaceState(null, '', '/');
    expect(newPageOn('pack')).toBe(false);
    await setUp();
    await asSam();
    expect(page()).not.toBeNull();
    window.history.replaceState(null, '', '/?new=pack');
    expect(newPageOn('pack')).toBe(true);
  });

  // Purpose: the header says the session, the turn and the day, and no part of today's page is lost: the vitals, the
  // weapon, the rows, the light, Movement, Scores, Saves, the level, and the three tiles that hold what is intrinsic
  // (playerPageRight.test.tsx opens them).
  it('has the Scene’s header and every part of today’s page', async () => {
    await setUp({ away: '1' });
    await asSam();
    await waitFor(() => expect(document.querySelector('.scene-bar__session')?.textContent).toBe('Session 12, turn 148'));
    expect(document.querySelector('.scene-bar__date')?.textContent).toMatch(/^Day 14/);
    expect(screen.getByRole('img', { name: /, 13:00$/ })).toBeTruthy();
    for (const name of ['Vitals', 'Weapon in hand', 'Movement', 'Scores', 'Saves', 'Level']) {
      expect(page()!.contains(screen.getByRole('region', { name })), name).toBe(true);
    }
    for (const name of ['Character', 'Domain', 'Rules']) expect(page()!.contains(screen.getByRole('button', { name })), name).toBe(true);
    expect(page()!.querySelector('.player-tiles__light')?.textContent).toMatch(/Storm lantern/);
  });

  // Purpose (#1842): the app's own page gives the level tile its character, figures and pop-up; today's level block and
  // its party rows are gone from it.
  it('has the level tile in the level’s place, and Experience behind it', async () => {
    await setUp();
    const user = await asSam();
    const level = screen.getByRole('region', { name: 'Level' });
    expect(level.querySelector('.player-level')).toBeNull();
    await user.click(within(level).getByRole('button', { name: `${P1_CHARACTER}, Lantern Warden, level 3, 3,400 of 6,000 experience: open Experience` }));
    expect((await screen.findByRole('dialog', { name: 'Experience' })).textContent).toContain('3,400 of 6,000');
  });

  // Purpose: a tap on the map tile opens the Scene, not the map; back on the tab, each header place is filled once, by
  // the tab that shows (both tabs stay drawn).
  it('opens the Scene from the map tile, and keeps one header', async () => {
    await setUp({ away: '1' });
    const user = await asSam();
    await user.click(await screen.findByRole('button', { name: `${PAGE_MAP_TITLE}, the map: open the Scene` }));
    await waitFor(() => expect(page()!.closest('[hidden]')).not.toBeNull());
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(document.querySelectorAll('.top-row .scene-bar__session')).toHaveLength(1));
    expect(await screen.findByRole('button', { name: 'Scene options' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Character options' })).toBeNull();
    await openTab(user, 'Player');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Character options' })).toBeTruthy());
    expect(document.querySelectorAll('.top-row .scene-bar__session')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Scene options' })).toBeNull();
  });

  // Purpose: on a dungeon level the tile is the players' copy of that level, never the GM's file, and its tap is the Scene.
  it('draws the dungeon level the group stands on, and opens the Scene from it', async () => {
    await setUp({ away: 'level' });
    const user = await asSam();
    const tile = await screen.findByRole('button', { name: /the map: open the Scene$/ });
    const copy = String(world.tables.level_grid_views[0]!.asset_id);
    await waitFor(() => expect(tile.closest('.player-page__map')!.querySelector('img')?.getAttribute('src')).toContain(copy));
    await user.click(tile);
    await waitFor(() => expect(page()!.closest('[hidden]')).not.toBeNull());
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  // Purpose: when the picture can't load, the tile says so with Try again, and names no list of locations: this page has none
  // (the Scene's tile keeps that line: ui/mapParts.test.tsx).
  it.each(['1', 'level'] as const)('says the map’s picture couldn’t load, with no word of a list (%s)', async (away) => {
    await setUp({ away });
    const user = await asSam();
    const tile = await screen.findByRole('region', { name: 'The map' });
    await waitFor(() => expect(tile.querySelector('img')).not.toBeNull());
    fireEvent.error(tile.querySelector('img')!);
    expect(within(tile).getByRole('alert').textContent).toContain('The map’s picture couldn’t load.');
    expect(tile.textContent).not.toContain('list');
    await user.click(within(tile).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(tile.querySelector('img')).not.toBeNull());
  });

  // Purpose: with no map shared, or no expedition, no tile stands for one.
  it('draws no map tile where the Scene has none', async () => {
    await setUp({ away: 'nomap' });
    await asSam();
    await waitFor(() => expect(document.querySelector('.scene-bar__session')?.textContent).toContain('Session 12'));
    expect(screen.queryByRole('region', { name: 'The map' })).toBeNull();
  });

  // Purpose: what the Scene shows as a tile and the tab has no tile for is behind the banner, counted, and reads whole;
  // the tab's own notices stay one row of the same list. The phone has the banner too.
  it.each([1180, 375])('holds the notices behind the banner (%i px)', async (width) => {
    setWidth(width);
    await setUp({ notices: true });
    const user = await asSam();
    const banner = await screen.findByRole('button', { name: 'Notices, 1 new' });
    expect(document.querySelector('.notices-box, .notice-strip, .notice-tile')).toBeNull();
    await user.click(banner);
    const list = await screen.findByRole('dialog', { name: 'Notifications' });
    await user.click(within(list).getByRole('button', { name: /Mother Tallow/ }));
    expect((await screen.findByRole('dialog')).textContent).toContain('the manifest of the cog');
  });

  // Purpose: with nothing new the banner still answers, with today's words.
  it('says "Nothing new." from an empty banner', async () => {
    await setUp();
    const user = await asSam();
    await user.click(screen.getByRole('button', { name: 'Notices' }));
    expect((await screen.findByRole('dialog', { name: 'Notices' })).textContent).toContain('Nothing new.');
  });

});

describe('the GM’s view on the new page (99-G1, 99-H3)', () => {
  // Purpose: the band, the way back and the + stand there, the header reads the time, and the figures are the player's.
  it('has the band, the way back, the + and the player’s own figures', async () => {
    await setUp({ away: '1' });
    await asSam();
    const vitals = screen.getByRole('region', { name: 'Vitals' }).textContent;
    cleanup();
    const user = await asGm();
    expect(page()).not.toBeNull();
    expect(screen.getByRole('note').getAttribute('aria-label')).toMatch(/^Sam’s view of /);
    expect(screen.getByRole('region', { name: 'Vitals' }).textContent).toBe(vitals);
    expect(page()!.querySelector('.player-head')!.querySelector('.status-ring-add, [aria-label*="Add"], [aria-label*="add"]')).not.toBeNull();
    await waitFor(() => expect(document.querySelector('.scene-bar__session')?.textContent).toBe('Session 12, turn 148'));
    expect(screen.queryByRole('region', { name: 'The map' })).toBeNull();
    await user.click(screen.getByRole('button', { name: '‹ Players' }));
    await waitFor(() => expect(page()).toBeNull());
  });

  // Purpose: a phone's row in the view has no banner and no Reference, so ⋯ holds them.
  it('holds Notices, Messages and Reference under ⋯ on a phone', async () => {
    setWidth(375);
    await setUp();
    const user = await asGm();
    await user.click(await screen.findByRole('button', { name: 'Character options' }));
    const menu = await screen.findByRole('dialog', { name: 'More' });
    for (const row of [/^Messages/, /^Reference/]) expect(within(menu).getByRole('button', { name: row })).toBeTruthy();
    await user.click(within(menu).getByRole('button', { name: /^Notices/ }));
    expect(await screen.findByRole('dialog', { name: 'Notices' })).toBeTruthy();
  });

  // Purpose: the view's header follows the clock while it is open.
  it('reads the time again when the GM’s clock moves', async () => {
    await setUp({ away: '1' });
    await asGm();
    await waitFor(() => expect(document.querySelector('.scene-bar__session')?.textContent).toBe('Session 12, turn 148'));
    await act(async () => {
      const { runCommand } = await import('../../core/commands.ts');
      const { createAppRegistry } = await import('../commandRegistry.ts');
      const { advanceTime, loadScene } = await import('../../modules/expedition/play.ts');
      const campaignId = String(world.tables.campaigns[0]!.id);
      const clock = (await loadScene(world.db, campaignId))!.clock!;
      const done = await runCommand(createAppRegistry(), world.db, { id: gm, roles: { [campaignId]: 'gm' } }, advanceTime, { campaignId, clock, seconds: 600 });
      expect(done.ok).toBe(true);
    });
    await waitFor(() => expect(document.querySelector('.scene-bar__session')?.textContent).toBe('Session 12, turn 149'));
  });
});

describe('the header’s words', () => {
  const units = { minute: 60, turn: 600, hour: 3600, day: 86400 };
  const scene = (over: Partial<SceneState>): SceneState => ({ clock: { seconds: 86400 + 600 }, session: null, expedition: null, ...over }) as unknown as SceneState;

  // Purpose: before the first session nothing is said of one; a paused campaign says its last session and no turn.
  it('says no session before the first, and the last one while paused', () => {
    expect(headerWords(scene({}), null, units, null).session).toEqual({ session: null, turn: null });
    expect(headerWords(scene({ played: true, lastSession: 7 } as Partial<SceneState>), null, units, null).session).toEqual({ session: 'Session 7', turn: null });
  });

  // Purpose: the day is counted from 1, and stands alone until the campaign has a calendar and its start.
  it('says the day alone with no calendar', () => {
    expect(headerWords(scene({}), null, units, null).date).toEqual({ day: 'Day 2', date: null, season: null });
  });
});
