// @vitest-environment jsdom
// The Purse (#1880; docs/specs/pack-tab.md, PKT8; page 100, 100-P14, P15), opened from the app's own Player tab, as a
// player and the GM use it. Its look at each width is tests/layout/pursePopUp.spec.ts's. Invented names only. In plain
// words:
//   1. A tile for each coin of the setting: how many, its worth in the next coin, its icon in its metal's colour.
//   2. Spend, Give and Gain do one act each on the typed coins, with a toast and its Undo.
//   3. Nothing typed, not a number, or more than there is: the words, and nothing changes.
//   4. Give offers the Party Stash first, then the living who have a purse.
//   5. The GM's three buttons act on that character's purse, as the GM.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import type { NamedCarrier } from '../modules/inventory/inventory.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN, P1_CHARACTER } from '../testing/layoutP1Character.ts';
import { addPurse, type PurseFlag } from '../testing/layoutPurse.ts';
import { openTab } from '../testing/playerTabs.ts';
import { newestUndo } from '../testing/toasts.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { PursePopUp } from './PursePopUp.tsx';
import { AtOnce } from './tapShown.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let gm = '';
let sam = '';
let brannoch = '';
const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/?new=player');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

const purse = () => screen.findByRole('dialog', { name: 'Purse' });
const press = async (user: ReturnType<typeof userEvent.setup>, name: string) => user.click(within(screen.getByRole('dialog')).getByRole('button', { name }));
const box = (coin: string) => screen.getByRole('textbox', { name: `How many ${coin}` });
const coinsOf = (id: string) => world.tables.purses.find((p) => p.actor_id === id)!.coins as Record<string, number>;
const stashCoins = () => world.tables.purses.find((p) => p.location_id !== null)?.coins as Record<string, number> | undefined;
const toast = (words: string) => waitFor(() => expect(screen.getAllByRole('status').map((s) => s.textContent).join('|')).toContain(words));

async function open(flag: PurseFlag = '1', as: 'sam' | 'gm' = 'sam') {
  brannoch = await addP1Character(world, { gm, sam, fenPack, head: 'four' });
  addPurse(world, { actor: brannoch, flag });
  world.signInAs(as === 'gm' ? gm : sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  if (as === 'gm') {
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: `View ${P1_CHARACTER}’s sheet` }));
  }
  await user.click(await screen.findByRole('button', { name: 'Domain' }));
  await user.click(screen.getByRole('button', { name: 'Purse' }));
  await purse();
  return user;
}

const tiles = () => [...document.querySelectorAll('.coin-box')].map((t) => [t.querySelector('.coin-box__count')!.textContent, t.querySelector('.coin-box__note')!.textContent, /icon--(\w+)/.exec(t.querySelector('.coin-box__icon')!.className)?.[1] ?? null]);

describe('the coins', () => {
  // Purpose 1: every coin of the setting has a tile, a coin of which there is none too, with its worth and its metal; no
  // title and no "What for" is drawn.
  it('shows a tile for each coin the setting has', async () => {
    await open('four');
    expect(tiles()).toEqual([['2 moons', '4 crowns each', 'pale'], ['12 crowns', '12 herons each', 'gold'], ['30 herons', '8 bits each', 'silver'], ['0 bits', '', 'copper']]);
    expect(within(await purse()).queryByRole('heading')).toBeNull();
    expect(within(await purse()).getAllByRole('textbox')).toHaveLength(4);
  });

  // Purpose 1: a pack that names no metal gives no colour, never one worked out from the worth.
  it('gives a coin with no metal no colour', async () => {
    await open('plain');
    expect(tiles().map((t) => t[2])).toEqual([null, null, null]);
  });

  // Purpose 1: long counts have commas, and coin held under a key the setting no longer lists still has its tile.
  it('shows long counts, and a coin the setting dropped', async () => {
    await open('messy');
    expect(tiles().map((t) => t[0])).toEqual(['12,480 moon-silver crowns of the Old Causeway', '999,999,999 heron marks', '0 reed-bits', '999 lantern tokens', '7 chit']);
  });

  // Purpose 1: a setting with one coin has one tile, and the three buttons.
  it('shows one coin', async () => {
    await open('one');
    expect(tiles()).toEqual([['999 herons', '', 'silver']]);
  });

  // Purpose 1: a setting that names no coin, and a purse with none, says so and has no button that could do nothing.
  it('says when the setting names no coin', () => {
    const carrier = { campaignId: 'c1', actorId: 'a1', locationId: null, ownerUserId: sam, name: 'Brannoch', kind: 'pc' } as NamedCarrier;
    render(<PursePopUp db={world.db} user={{ id: sam, roles: { c1: 'player' } }} carrier={carrier} recipients={[]} denominations={[]} coins={{}} gm={false} onClose={vi.fn()} onChanged={vi.fn()} />);
    expect(screen.getByText('This setting names no coin.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Spend|Give|Gain/ })).toBeNull();
  });
});

describe('the player’s three buttons', () => {
  // Purpose 2: two coins typed and one tap spends both, as purse.spend with no words on what for; Undo puts both back.
  it('Spend takes two coins at once, and Undo brings them back', async () => {
    const user = await open();
    await user.type(box('crowns'), '2');
    await user.type(box('herons'), '5');
    await press(user, 'Spend');
    await toast('Brannoch Fenward spent 2 crowns, 5 herons');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(coinsOf(brannoch)).toEqual({ crown: 10, heron: 25 });
    expect(world.tables.events.filter((e) => e.type === 'purse.spend')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: /Undo/ }));
    await waitFor(() => expect(coinsOf(brannoch)).toEqual({ crown: 12, heron: 30 }));
  });

  // Purpose 2: Gain counts at once and may be more than there is; Undo takes it back.
  it('Gain adds a coin of which there was none', async () => {
    const user = await open();
    await user.type(box('bits'), '999');
    await press(user, 'Gain');
    await toast('Brannoch Fenward gained 999 bits');
    expect(coinsOf(brannoch)).toEqual({ crown: 12, heron: 30, bit: 999 });
    await user.click(screen.getByRole('button', { name: /Undo/ }));
    await waitFor(() => expect(coinsOf(brannoch).bit ?? 0).toBe(0));
  });

  // Purpose 4: Give takes the purse's place with the amount as its title; the Party Stash is the first row and is offered
  // once; then the characters and the hireling; no animal, no dead, not the giver.
  it('Give offers the Party Stash first, then who has a purse', async () => {
    const user = await open();
    await user.type(box('herons'), '1');
    await press(user, 'Give');
    const sheet = within(await screen.findByRole('dialog', { name: 'Give 1 heron' }));
    expect(screen.queryByRole('dialog', { name: 'Purse' })).toBeNull();
    expect(sheet.getAllByRole('radio').map((r) => r.querySelector('.person-row__name')!.textContent)).toEqual(['Party Stash', 'Ash', 'Wren', 'Tam']);
    expect(sheet.queryByRole('button', { name: /Send to/ })).toBeNull();
  });

  // Purpose 2, 4: coin given to the stash and to a character moves whole, each with its own words and Undo; the next Give
  // has the last one chosen.
  it('Give moves the coin to the stash, and to a character', async () => {
    const user = await open();
    await user.type(box('herons'), '10');
    await press(user, 'Give');
    await user.click(screen.getAllByRole('radio')[0]!);
    await press(user, 'Give');
    await toast('Brannoch Fenward put 10 herons in the stash');
    expect([coinsOf(brannoch).heron, stashCoins()?.heron]).toEqual([20, 10]);
    await user.click(screen.getByRole('button', { name: 'Purse' }));
    await user.type(await screen.findByRole('textbox', { name: 'How many herons' }), '20');
    await press(user, 'Give');
    expect(screen.getAllByRole('radio')[0]!.getAttribute('aria-checked')).toBe('true');
    await user.click(screen.getByRole('radio', { name: 'Wren' }));
    await press(user, 'Give');
    await toast('Brannoch Fenward gave Wren 20 herons');
    expect([coinsOf(brannoch).heron ?? 0, coinsOf('actor-wren').heron]).toEqual([0, 20]);
    // The newest give's Undo; the first one's stands behind it (std-49).
    await user.click(newestUndo());
    await waitFor(() => expect(coinsOf(brannoch).heron).toBe(20));
    expect(stashCoins()?.heron).toBe(10);
  });

  // Purpose 3: with nobody chosen, Give says so and gives nothing; ✕ goes back to the page, not to the purse.
  it('Give with nobody chosen gives nothing, and closing goes back to the page', async () => {
    const user = await open();
    await user.type(box('herons'), '5');
    await press(user, 'Give');
    await press(user, 'Give');
    expect((await screen.findByText('Choose who gets it.')).textContent).toBeTruthy();
    await user.keyboard('{Escape}');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(coinsOf(brannoch)).toEqual({ crown: 12, heron: 30 });
  });
});

describe('what can’t be done (the built words)', () => {
  // Purpose 3: nothing typed, a 0, and what is no whole number are refused by all three buttons, and nothing is sent.
  it.each(['Spend', 'Give', 'Gain'])('%s says how many to say, and changes nothing', async (button) => {
    const user = await open();
    const events = world.tables.events.length;
    for (const typed of ['', '0', '1.5', 'ten']) {
      await user.clear(box('herons'));
      if (typed) await user.type(box('herons'), typed);
      expect(screen.queryByRole('alert')).toBeNull();
      await press(user, button);
      expect(screen.getByRole('alert').textContent).toBe('Say how many: a whole number, 1 or more.');
    }
    expect(screen.getByRole('dialog', { name: 'Purse' })).toBeTruthy();
    expect(world.tables.events).toHaveLength(events);
  });

  // Purpose 3: with two coins typed, one of them one too many, Spend and Give name what there is of that one, mark its box
  // alone, and move neither.
  it.each(['Spend', 'Give'])('%s refuses more than there is, and moves neither coin', async (button) => {
    const user = await open();
    await user.type(box('crowns'), '12');
    await user.type(box('herons'), '31');
    await press(user, button);
    expect(screen.getByRole('alert').textContent).toBe('Brannoch Fenward has 30 herons.');
    expect([box('crowns'), box('herons')].map((b) => b.getAttribute('aria-invalid'))).toEqual([null, 'true']);
    expect(coinsOf(brannoch)).toEqual({ crown: 12, heron: 30 });
    await user.clear(box('herons'));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  // Purpose 3: what only the database knows (a purse's cap) is said in the same place, and the pop-up stays open.
  it('Gain past what a purse holds is refused in words', async () => {
    const user = await open('one');
    await user.type(box('herons'), '999999999');
    await press(user, 'Gain');
    expect((await screen.findByRole('alert')).textContent).toBe("Brannoch Fenward can't hold more than 999,999,999 herons.");
    expect(coinsOf(brannoch)).toEqual({ heron: 999 });
  });

  // Purpose 3 (#1870, #1880): the player of a dead character who taps Gain reads why, not that they may not.
  it('Gain for a dead character says that the character is dead', async () => {
    const user = await open('one');
    world.tables.actors.find((a) => a.id === brannoch)!.status = 'dead';
    await user.type(box('herons'), '5');
    await press(user, 'Gain');
    expect((await screen.findByRole('alert')).textContent).toBe("Brannoch Fenward is dead and can't carry anything.");
    expect(coinsOf(brannoch)).toEqual({ heron: 999 });
  });

  // Purpose 3: coin that another device spent meanwhile: Give's refusal brings the boxes back with the words.
  it('Give refused by the database comes back to the boxes', async () => {
    const user = await open();
    await user.type(box('herons'), '30');
    await press(user, 'Give');
    world.tables.purses.find((p) => p.actor_id === brannoch)!.coins = { heron: 4 };
    await user.click(screen.getByRole('radio', { name: 'Wren' }));
    await press(user, 'Give');
    expect((await screen.findByRole('alert')).textContent).toBe('Brannoch Fenward has 4 herons.');
    expect((box('herons') as HTMLInputElement).value).toBe('30');
  });
});

describe('the GM on a character’s purse', () => {
  // Purpose 5: Spend is purse.remove, Gain purse.add and Give purse.give, each on this character's purse, said as the GM's
  // own act, with Undo.
  it('Spend, Gain and Give act on that character’s purse', async () => {
    const user = await open('1', 'gm');
    const again = async (coin: string, n: string, button: string) => {
      if (!screen.queryByRole('dialog', { name: 'Purse' })) await user.click(screen.getByRole('button', { name: 'Purse' }));
      await purse();
      await user.type(box(coin), n);
      await press(user, button);
    };
    await again('herons', '10', 'Spend');
    await toast('You took 10 herons from Brannoch Fenward');
    await again('bits', '40', 'Gain');
    await toast('You gave Brannoch Fenward 40 bits');
    await again('crowns', '2', 'Give');
    await user.click(screen.getByRole('radio', { name: 'Wren' }));
    await press(user, 'Give');
    await toast('You moved 2 crowns from Brannoch Fenward to Wren');
    expect(coinsOf(brannoch)).toEqual({ crown: 10, heron: 20, bit: 40 });
    expect(coinsOf('actor-wren')).toEqual({ crown: 2 });
    const types = new Set(world.tables.events.map((e) => e.type));
    expect(['purse.remove', 'purse.add', 'purse.give', 'purse.spend'].map((t) => types.has(t))).toEqual([true, true, true, false]);
    // The Give's Undo; the two before it stand behind (std-49).
    await user.click(newestUndo());
    await waitFor(() => expect(coinsOf(brannoch).crown).toBe(12));
  });
});

describe('where taps are shown at once (the Pack tab)', () => {
  // Purpose 2: a spend and a give shut the pop-up with their toast before any answer comes; a gain waits for its answer.
  it.each([['Spend', 'Brannoch spent 5 herons'], ['Give', 'Brannoch put 5 herons in the stash']])('%s shuts at the tap', async (button, words) => {
    brannoch = await addP1Character(world, { gm, sam, fenPack, head: 'four' });
    const campaignId = String(world.tables.actors.find((a) => a.id === brannoch)!.campaign_id);
    const carrier = { campaignId, actorId: brannoch, locationId: null, ownerUserId: sam, name: 'Brannoch', kind: 'pc' } as NamedCarrier;
    const stash = { campaignId, actorId: null, locationId: 'location-stash', ownerUserId: null, name: 'Party Stash' } as NamedCarrier;
    vi.spyOn(world.db, 'rpc').mockImplementation((() => new Promise(() => undefined)) as never);
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(
      <ToastHost>
        <AtOnce.Provider value={{ db: world.db, campaignId }}>
          <PursePopUp db={world.db} user={{ id: sam, roles: { [campaignId]: 'player' } }} carrier={carrier} recipients={[stash]} denominations={[{ key: 'heron', label: 'herons', valueInBase: 1 }]} coins={{ heron: 30 }} gm={false} onClose={onClose} onChanged={() => undefined} />
        </AtOnce.Provider>
      </ToastHost>,
    );
    await user.type(box('herons'), '5');
    await press(user, button);
    if (button === 'Give') {
      await user.click(screen.getByRole('radio', { name: 'Party Stash' }));
      await press(user, 'Give');
    }
    expect(onClose).toHaveBeenCalledTimes(1);
    await toast(words);
  });
});
