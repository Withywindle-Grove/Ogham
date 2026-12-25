// @vitest-environment jsdom
// The new Player tab's right (#1837; page 99, 99-P3 to P7, P32, P33), on the app's own page, as a player and the GM use
// it. Its layout at each width is tests/layout/playerPageRight.spec.ts's. Invented names only (hard rule 2).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../../core/files.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN, P1_CHARACTER, type P1Head } from '../../testing/layoutP1Character.ts';
import { addPinned, PAGE_GM_RULE, PAGE_RULE, type PinnedFlag } from '../../testing/layoutPlayerPage.ts';
import { openTab } from '../../testing/playerTabs.ts';
import { Root } from '../App.tsx';
import { forgetCampaignSetting } from '../campaignSetting.ts';

vi.mock('../services.ts', async () => {
  const { createAppRegistry } = await import('../commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let gm = '';
let sam = '';
let brannoch = '';
const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/?new=player');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  // A landscape tablet.
  window.matchMedia = ((query: string) => {
    const matches = /min-width/.test(query) && !/max-|not all/.test(query);
    return { matches, media: query, addEventListener: () => undefined, removeEventListener: () => undefined };
  }) as unknown as typeof window.matchMedia;
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
  delete (window as { matchMedia?: unknown }).matchMedia;
});

async function open({ head = 'four', pinned, as = 'sam' }: { head?: P1Head; pinned?: PinnedFlag; as?: 'sam' | 'gm' } = {}) {
  brannoch = await addP1Character(world, { gm, sam, fenPack, head });
  if (pinned) addPinned(world, { actor: brannoch, flag: pinned });
  world.signInAs(as === 'gm' ? gm : sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  if (as === 'gm') {
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: `View ${P1_CHARACTER}’s sheet` }));
  }
  await screen.findByRole('button', { name: 'Character' });
  return user;
}

const tile = (name: string) => screen.getByRole('button', { name });
const FIRST_NAME = 'Brannoch';

describe('what is pinned at the right (99-P4)', () => {
  // Purpose: the star line and the tiles stand in the player's order, with each kind's words; what belongs at the left
  // and what the GM keeps is not among them, nor anywhere on the page.
  it('shows the star line, then each pin with its words', async () => {
    await open({ head: 'skills', pinned: '1' });
    const line = await screen.findByRole('heading', { name: 'Pinned' });
    const tiles = line.nextElementSibling!;
    expect(within(tiles as HTMLElement).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Climb, 35%', 'Hark, 17%', 'Oath of light', 'Languages, Reedish, Common', PAGE_RULE]);
    expect(document.body.textContent).not.toContain(PAGE_GM_RULE);
  });

  // Purpose: with nothing pinned there is no line and no empty box, only the three tiles (99-P3).
  it('shows no star line with nothing pinned', async () => {
    await open();
    expect(screen.queryByRole('heading', { name: 'Pinned' })).toBeNull();
    expect(document.querySelector('.pinned-tiles')).toBeNull();
  });

  // Purpose: a tap opens the thing itself: a skill's and an ability's own pop-up, a rule's page, and the Details sheet
  // for a detail with no entry of its own.
  it('opens each pinned thing', async () => {
    const user = await open({ head: 'skills', pinned: '1' });
    for (const [name, dialog] of [['Climb, 35%', 'Climb'], ['Oath of light', 'Oath of light'], ['Languages, Reedish, Common', 'Details'], [PAGE_RULE, 'Reference']] as const) {
      await user.click(await screen.findByRole('button', { name }));
      const sheet = await screen.findByRole('dialog', { name: dialog });
      if (dialog === 'Reference') expect(within(sheet).getByRole('heading', { name: PAGE_RULE })).toBeTruthy();
      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    }
  });
});

describe('Character, Domain and Rules (99-P4 to P7)', () => {
  // Purpose: one group is open at a time, its three tiles under the row; a second tap closes it.
  it('opens one group at a time, and closes it on a second tap', async () => {
    const user = await open();
    const small = () => ['Skills', 'Abilities', 'Details', 'Purse', 'Retinue', 'Strongholds', 'Notes', 'Reference', 'Magic'].filter((name) => screen.queryByRole('button', { name }) !== null);
    expect(small()).toEqual([]);
    await user.click(tile('Character'));
    expect(small()).toEqual(['Skills', 'Abilities', 'Details']);
    expect(tile('Character').getAttribute('aria-expanded')).toBe('true');
    await user.click(tile('Domain'));
    expect(small()).toEqual(['Purse', 'Retinue', 'Strongholds']);
    await user.click(tile('Rules'));
    expect(small()).toEqual(['Notes', 'Reference', 'Magic']);
    expect(tile('Character').getAttribute('aria-expanded')).toBe('false');
    await user.click(tile('Rules'));
    expect(small()).toEqual([]);
  });

  // Purpose: no part of today's page is lost: the skills, the abilities with their Use and the sheet's other rows, the
  // details with their entries, each behind its tile until its own ticket.
  it('opens today’s skills, abilities and details', async () => {
    const user = await open();
    await user.click(tile('Character'));
    await user.click(tile('Skills'));
    expect(within(await screen.findByRole('dialog', { name: 'Skills' })).getByRole('button', { name: /^Hark/ })).toBeTruthy();
    await user.keyboard('{Escape}');
    await user.click(tile('Abilities'));
    const abilities = await screen.findByRole('dialog', { name: 'Abilities' });
    expect(within(abilities).getByRole('button', { name: 'Use Steady flame' })).toBeTruthy();
    await user.click(within(abilities).getByRole('button', { name: /^Notes/ }));
    expect(await screen.findByRole('dialog', { name: 'Notes' })).toBeTruthy();
    await user.keyboard('{Escape}');
    await user.keyboard('{Escape}');
    await user.click(tile('Details'));
    const details = await screen.findByRole('dialog', { name: 'Details' });
    expect(within(details).getByRole('region', { name: 'Languages' })).toBeTruthy();
    await user.click(within(details).getByRole('button', { name: 'Class: Lantern Warden. Open' }));
    expect(await screen.findByRole('dialog', { name: 'Lantern Warden' })).toBeTruthy();
  });

  // Purpose (hard rule 10; 99-P32, 99-P33): a tile with nothing behind it looks unavailable, is never `disabled`, and its
  // tap says why in the centred pop-up.
  it.each([
    ['Domain', 'Retinue', 'Not built yet.'],
    ['Domain', 'Strongholds', 'Not built yet.'],
    ['Rules', 'Magic', `${FIRST_NAME} Fenward has no magic.`],
    ['Rules', 'Reference', 'This setting has no rules marked for it.'],
  ])('%s, %s says why it does not open', async (group, name, why) => {
    const user = await open();
    await user.click(tile(group));
    expect(tile(name).getAttribute('aria-disabled')).toBe('true');
    expect(tile(name).hasAttribute('disabled')).toBe(false);
    await user.click(tile(name));
    expect((await screen.findByRole('dialog', { name })).textContent).toContain(why);
  });

  // Purpose: a tile with something behind it is not marked unavailable: Magic opens the Magic tab for a caster, and
  // Reference the setting's marked rules, never one the GM keeps.
  it('opens the Magic tab, and the rules a pack marks', async () => {
    const user = await open({ head: 'spells', pinned: '1' });
    await user.click(tile('Rules'));
    expect(tile('Reference').hasAttribute('aria-disabled')).toBe(false);
    await user.click(tile('Reference'));
    const reference = await screen.findByRole('dialog', { name: 'Reference' });
    expect(within(reference).getByRole('button', { name: PAGE_RULE })).toBeTruthy();
    expect(reference.textContent).not.toContain(PAGE_GM_RULE);
    await user.keyboard('{Escape}');
    await user.click(tile('Magic'));
    await waitFor(() => expect(document.querySelector('.player-page')!.closest('[hidden]')).not.toBeNull());
  });

  // Purpose: the Purse tile opens the Pack's own sheet on the coin as it is now, and Notes the player's own page.
  it('opens the purse and the player’s notes', async () => {
    const user = await open();
    world.tables.purses.find((p) => p.actor_id === brannoch)!.coins = { gp: 999 };
    await user.click(tile('Domain'));
    await user.click(tile('Purse'));
    expect((await screen.findByRole('dialog', { name: /coin/i })).textContent).toContain('999');
    await user.keyboard('{Escape}');
    await user.click(tile('Rules'));
    await user.click(tile('Notes'));
    expect(await screen.findByRole('dialog', { name: 'Notes' })).toBeTruthy();
  });

  // Purpose (#1870): the purse offers its coin to the living alone; the dead stand in no Give list of this page.
  it('offers no coin to a dead character', async () => {
    const user = await open();
    const own = world.tables.actors.find((a) => a.id === brannoch)!;
    world.tables.actors.push({ ...own, id: 'actor-wren', name: 'Wren', status: 'active' }, { ...own, id: 'actor-osk', name: 'Osk', status: 'dead' });
    world.tables.purses.find((p) => p.actor_id === brannoch)!.coins = { gp: 9 };
    await user.click(tile('Domain'));
    await user.click(tile('Purse'));
    await user.click(await screen.findByRole('button', { name: 'Give to' }));
    const list = await screen.findByRole('radiogroup', { name: 'Give to' });
    expect(within(list).getByRole('radio', { name: 'Wren' })).toBeTruthy();
    expect(within(list).queryByRole('radio', { name: 'Osk' })).toBeNull();
  });

  // Purpose: with no answer (offline) the purse's pop-up says so, and what to do.
  it('says when the purse can’t be read', async () => {
    const user = await open();
    await user.click(tile('Domain'));
    const from = world.db.from.bind(world.db);
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      if (table === 'actors') throw new Error('no answer');
      return from(table as never);
    }) as never);
    await user.click(tile('Purse'));
    expect((await screen.findByRole('alert')).textContent).toBe('Couldn’t load the purse. Check your connection and try again.');
  });
});

describe('the GM’s view of the right (99-G1)', () => {
  // Purpose (hard rule 5; pg32-3): the GM reads the player's own page: the same pins, and no section he keeps.
  it('shows the player’s pins and none of the GM’s own sections', async () => {
    await open({ head: 'skills', pinned: '1', as: 'gm' });
    expect(await screen.findByRole('button', { name: PAGE_RULE })).toBeTruthy();
    expect(screen.queryByText(PAGE_GM_RULE)).toBeNull();
  });
});
