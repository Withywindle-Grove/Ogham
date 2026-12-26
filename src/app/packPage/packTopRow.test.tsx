// @vitest-environment jsdom
// The new Pack tab's top row and the GM's "Whose pack" (#1874; docs/specs/pack-tab.md, PKT4), on the app's own page: what
// each tile says and opens, the words past the limit, what follows an added thing, and what the GM sees and does there.
// Its layout is tests/layout/packTopRow.spec.ts's. Invented names only (hard rule 2).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { addPackPage, type PackPageFlag } from '../../testing/layoutPackPage.ts';
import { addP1Character, P1_CAMPAIGN, P1_CHARACTER } from '../../testing/layoutP1Character.ts';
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
let character = '';
const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/?new=pack');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

/** `view`: the GM's view of the character; `whose`: the GM's own "Whose pack". */
async function open({ flag = '1', as = 'player', change }: { flag?: PackPageFlag; as?: 'player' | 'view' | 'whose'; change?: () => void } = {}) {
  character = await addP1Character(world, { gm, sam, fenPack, head: flag === 'armour' ? 'armour' : 'four' });
  addPackPage(world, character, flag);
  change?.();
  world.signInAs(as === 'player' ? sam : gm);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  if (as !== 'player') await openTab(user, /^Players/);
  if (as === 'view') await user.click(await screen.findByRole('button', { name: `View ${P1_CHARACTER}’s sheet` }));
  if (as === 'whose') {
    await user.click(await screen.findByRole('button', { name: 'Inventory' }));
    await user.click(within(await whoseRow()).getByRole('button', { name: P1_CHARACTER }));
  } else await openTab(user, 'Pack');
  await waitFor(() => expect(top()).not.toBeNull());
  return user;
}
type User = Awaited<ReturnType<typeof open>>;

const top = () => document.querySelector<HTMLElement>('.pack-top')!;
const whoseRow = () => screen.findByRole('group', { name: 'Whose pack' });
const tile = (name: string | RegExp) => within(top()).getByRole('button', { name });
const names = () => within(top()).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent);
const words = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const toast = () => document.querySelector<HTMLElement>('.toast');
const icon = (name: string) => [...document.querySelectorAll('.pack-page .thing-row')].find((r) => words(r.querySelector('.thing-row__name')).startsWith(name))!.querySelector('.thing-row__icon svg')!.innerHTML;
const linesNamed = (name: string) => world.tables.inventory_lines.filter((l) => l.name === name);

/** Adds one from the lists; `lines`: how many lines of that name the pack then has. */
async function add(user: User, name: string, lines = 1) {
  await user.click(tile('Add item'));
  await user.type(await screen.findByLabelText('Search items'), name);
  await user.click(await screen.findByRole('button', { name: `Choose ${name}` }));
  await user.click(screen.getByRole('button', { name: `Add 1 ${name}` }));
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add item' })).toBeNull());
  expect(linesNamed(name)).toHaveLength(lines);
}

describe('the Pack tab’s top row (#1874)', () => {
  // Purpose: 100-P1. The portrait, Load, Purse, Stash, Equipment and Add item in one row, the largest coin first, and Add
  // item the page's one accent.
  it('says the load and the coin, with one accent', async () => {
    await open();
    expect(names()).toEqual([`${P1_CHARACTER}, open the Player tab`, 'Load: Light, 285 of 1,200, Laden at 450', 'Purse: 12 Gold, 30 Silver', 'Party Stash', 'Equipment', 'Add item']);
    expect([...document.querySelectorAll('.raised-tile--accent, .button-primary')].map(words)).toEqual(['Add item']);
  });

  // Purpose: pkb-26, pkb-34, 100-P29. Past the limit the app's words stand, not the pack's own word for it, and all is red.
  it('says Overburdened past the limit', async () => {
    await open({ flag: 'over' });
    const load = tile('Load: Overburdened, 1,535 of 1,200. Cannot move!');
    expect(load.className).toContain('pack-load--over');
    expect(words(load)).not.toContain('Can’t move');
  });

  // Purpose: a campaign that doesn't track the load has no Load tile, and one with nothing in the purse says "No coin".
  it('leaves Load out where the load is not tracked, and says "No coin"', async () => {
    await open({ flag: 'none', change: () => Object.assign(world.tables.purses.find((p) => p.actor_id === character)!, { coins: {} }) });
    expect(names()).toEqual([`${P1_CHARACTER}, open the Player tab`, 'Purse: No coin', 'Party Stash', 'Equipment', 'Add item']);
  });

  // Purpose: Purse opens the Purse (#1880); until its own ticket each other tile opens what today's page opens.
  it('opens the Purse, and today’s pop-ups from Load and Add item', async () => {
    const user = await open();
    for (const [name, dialog] of [[/^Load:/, /^Load|^Encumbrance|^Movement/], [/^Purse:/, 'Purse'], ['Add item', 'Add item']] as const) {
      await user.click(tile(name));
      await screen.findByRole('dialog', { name: dialog });
      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog', { name: dialog })).toBeNull());
    }
  });

  // Purpose (#1870): this page's purse offers its coin to the living alone.
  it('offers no coin to a dead character', async () => {
    const user = await open({
      change: () => {
        const own = world.tables.actors.find((a) => a.id === character)!;
        world.tables.actors.push({ ...own, id: 'actor-wren', name: 'Wren', status: 'active' }, { ...own, id: 'actor-osk', name: 'Osk', status: 'dead' });
      },
    });
    await user.click(tile(/^Purse:/));
    const purse = within(await screen.findByRole('dialog', { name: 'Purse' }));
    await user.type(purse.getAllByRole('textbox', { name: /^How many/ })[0]!, '1');
    await user.click(purse.getByRole('button', { name: 'Give' }));
    expect(await screen.findByRole('radio', { name: 'Wren' })).toBeTruthy();
    expect(screen.queryByRole('radio', { name: 'Osk' })).toBeNull();
  });

  // Purpose: 100-P2. Equipment opens Rules and Lists under the row; a second tap closes them; each opens its sheet.
  it('opens Rules and Lists under the row, and closes them', async () => {
    const user = await open();
    const equipment = tile('Equipment');
    expect(equipment.getAttribute('aria-expanded')).toBe('false');
    await user.click(equipment);
    expect(equipment.getAttribute('aria-expanded')).toBe('true');
    const group = within(screen.getByRole('group', { name: 'Equipment' }));
    await user.click(group.getByRole('button', { name: 'Rules' }));
    await screen.findByRole('dialog', { name: 'Equipment rules' });
    await user.keyboard('{Escape}');
    await user.click(group.getByRole('button', { name: 'Lists' }));
    await screen.findByRole('dialog', { name: 'Equipment lists' });
    await user.keyboard('{Escape}');
    await user.click(equipment);
    expect(screen.queryByRole('group', { name: 'Equipment' })).toBeNull();
  });

  // Purpose: the portrait opens the Player tab; Stash opens the Party Stash over this page, and its ✕ comes back to it.
  it('goes to the Player tab, and opens the stash over the page', async () => {
    const user = await open();
    await user.click(tile('Party Stash'));
    const stash = await screen.findByRole('dialog', { name: 'Party Stash' });
    expect(top()).not.toBeNull();
    await user.click(within(stash).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(tile(`${P1_CHARACTER}, open the Player tab`));
    await waitFor(() => expect(document.querySelector('.player__tab:not([hidden]) .pack-top')).toBeNull());
  });

  // Purpose: an added thing says so; when it changes the level, the line "is now Laden" stands under the row in the
  // warning colour.
  it('says what was added and the new level', async () => {
    const user = await open();
    await add(user, 'Bog-iron coat');
    await waitFor(() => expect(tile(/^Load: Laden, 685 of 1,200/)).toBeTruthy());
    const note = await screen.findByText(`${P1_CHARACTER} is now Laden`);
    expect(note.className).toContain('pack__banner--warn');
    expect(words(toast())).toContain('added Bog-iron coat');
  });

  // Purpose: more of a thing already carried has Undo on its toast, which takes the added one back off, and Load follows.
  it('takes an added one back off its stack with Undo', async () => {
    const user = await open();
    await add(user, 'Dry rations', 2);
    await add(user, 'Dry rations', 2);
    const stack = () => linesNamed('Dry rations').find((l) => l.source_entry_id === 'dry-rations')!.qty;
    await waitFor(() => expect(tile(/^Load: Light, 325 of/)).toBeTruthy());
    expect(stack()).toBe(2);
    await user.click(await within(toast()!).findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(tile(/^Load: Light, 305 of/)).toBeTruthy());
    expect(stack()).toBe(1);
  });
});

describe('the GM on the Pack page (#1874)', () => {
  const addWand = () =>
    world.tables.library_entries.push({ id: 'entry-reed-wand', pack_id: 'pack-p1-fen', kind: 'item', pack_entry_id: 'reed-wand', name: 'Reed wand', data: { id: 'reed-wand', name: 'Reed wand', category: 'wand', weightCoin: 1, charges: { initial: '2d4' } } });

  // Purpose: 100-G1. The GM's view says whose it is, has the way back and the same row; what the GM adds there is logged as
  // the GM's, and no question on charges follows it (pg32-3).
  it('says whose view it is, and logs the GM’s acts as the GM’s', async () => {
    const user = await open({ as: 'view', change: addWand });
    expect(words(screen.getByRole('note'))).toMatch(/^Sam’s view of Brannoch Fenward ?What you do here is logged as yours\.$/);
    expect(screen.getByRole('button', { name: /Players$/ })).toBeTruthy();
    expect(names()).toContain('Purse: 12 Gold, 30 Silver');
    await add(user, 'Reed wand');
    expect(world.tables.events.filter((e) => e.type === 'inventory.add').map((e) => e.actor_user_id)).toEqual([gm]);
    await waitFor(() => expect(icon('Reed wand')).toBeTruthy());
    expect(screen.queryByRole('dialog', { name: 'Charges of Reed wand' })).toBeNull();
  });

  // Purpose (hard rule 5): "Whose pack" opens this page with the truth of an unknown thing, where the player's own and the
  // GM's view draw a plain one (packPage.test.tsx); the row's Party Stash opens the stash over it, and closing that goes back to the same character.
  it('opens this page from Whose pack, with the true icon of an unknown wand', async () => {
    const user = await open({ as: 'whose', flag: 'marks' });
    expect(icon('Pale stick')).toBe(icon('Wand of reeds'));
    const pressed = async (name: string) => within(await whoseRow()).getByRole('button', { name }).getAttribute('aria-pressed');
    await user.click(within(await whoseRow()).getByRole('button', { name: 'Party Stash' }));
    const stash = await screen.findByRole('dialog', { name: 'Party Stash' });
    expect(await pressed('Party Stash')).toBe('true');
    await user.click(within(stash).getByRole('button', { name: 'Close' }));
    expect(await pressed(P1_CHARACTER)).toBe('true');
    expect(top()).not.toBeNull();
  });

  // Purpose: from "Whose pack" the charges of a thing the GM hands out are asked for at once.
  it('asks for the charges of a wand the GM adds from Whose pack', async () => {
    const user = await open({ as: 'whose', change: addWand });
    await add(user, 'Reed wand');
    expect(await screen.findByRole('dialog', { name: 'Charges of Reed wand' })).toBeTruthy();
  });

  // Purpose: from "Whose pack" the portrait opens the GM's view of the character.
  it('opens the character from the portrait', async () => {
    const user = await open({ as: 'whose' });
    await user.click(tile(`${P1_CHARACTER}, open the Player tab`));
    expect(words(await screen.findByRole('note'))).toContain('view of Brannoch Fenward');
  });

  // Purpose: by armour worn, the GM's treasure switch stands on Load's pop-up from "Whose pack", and works; a player's
  // and the GM's view's have none (pg32-3).
  it('switches the treasure from Whose pack only', async () => {
    const user = await open({ as: 'whose', flag: 'armour' });
    expect(tile(/^Load: Carrying treasure/)).toBeTruthy();
    await user.click(tile(/^Load:/));
    await user.click(await screen.findByRole('button', { name: 'Switch off' }));
    await waitFor(() => expect(top().querySelector('.pack-load')!.getAttribute('aria-label')).toMatch(/^Load: (?!Carrying treasure)/));
  });
  it.each(['player', 'view'] as const)('has no treasure switch: %s', async (as) => {
    const user = await open({ as, flag: 'armour' });
    await user.click(tile(/^Load:/));
    await screen.findByRole('dialog');
    expect(screen.queryByRole('button', { name: /^Switch (on|off)$/ })).toBeNull();
  });
});
