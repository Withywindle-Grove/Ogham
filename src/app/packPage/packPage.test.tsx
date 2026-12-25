// @vitest-environment jsdom
// The new Pack tab (#1873; docs/specs/pack-tab.md, PKT4), as a player uses it on the app's own page: what stands in each
// place, what a row and a bag's head say, the star, the fold, the pop-ups, and its states. Its layout is
// tests/layout/packPage.spec.ts's. Invented names only (hard rule 2).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { runCommand } from '../../core/commands.ts';
import { addItem } from '../../modules/inventory/inventory.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { addPackPage, type PackPageFlag } from '../../testing/layoutPackPage.ts';
import { addP1Character, P1_CAMPAIGN, P1_CHARACTER, type P1Head } from '../../testing/layoutP1Character.ts';
import { openTab } from '../../testing/playerTabs.ts';
import { Root } from '../App.tsx';
import { forgetCampaignSetting } from '../campaignSetting.ts';
import { createAppRegistry } from '../commandRegistry.ts';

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

async function open({ flag = '1', head = 'four', change, as = 'player' }: { flag?: PackPageFlag | null; head?: P1Head; change?: () => void | Promise<void>; as?: 'player' | 'gm' } = {}) {
  character = await addP1Character(world, { gm, sam, fenPack, head });
  if (flag) addPackPage(world, character, flag);
  await change?.();
  world.signInAs(as === 'gm' ? gm : sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  if (as === 'gm') {
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: `View ${P1_CHARACTER}’s sheet` }));
  }
  await openTab(user, 'Pack');
  return user;
}
const drawn = () => waitFor(() => expect(document.querySelector('.pack-page')).not.toBeNull());
async function openPage(how: Parameters<typeof open>[0] = {}) {
  const user = await open(how);
  await drawn();
  return user;
}

const words = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const place = (name: string) => within(document.querySelector<HTMLElement>('.pack-page')!).getByRole('region', { name });
const heads = () => [...document.querySelectorAll('.pack-page__column')].map((column) => [...column.querySelectorAll('.pack-place__head')].map(words));
const rows = (name: string) => [...place(name).querySelectorAll('.thing-row__open')].map(words);
const row = (name: string) => [...document.querySelectorAll<HTMLElement>('.pack-page .thing-row')].find((r) => words(r.querySelector('.thing-row__name')).startsWith(name))!;
const tap = (name: string) => row(name).querySelector<HTMLElement>('.thing-row__open')!;
const icon = (name: string) => row(name).querySelector('.thing-row__icon svg')!.innerHTML;
const lineOf = (id: string) => world.tables.inventory_lines.find((l) => l.id === id)!;

describe('the new Pack tab (#1873)', () => {
  // Purpose: 100-P1. Worn, in hand and loose at the left, a box for each bag at the right; each head and row says what
  // the frame says, the place, the light that burns, the charges and the weight.
  it('draws the places in two columns, with their weights', async () => {
    await openPage();
    await waitFor(() => expect(rows('Worn and in hand')).toContain('Storm lantern In hand, lit weight 20'));
    expect(heads()).toEqual([
      ['Worn and in handweight 148', 'Carried looseweight 12'],
      ['Backpack holds 58 of 380', 'Belt pouch holds 0 of 45', 'Sack holds 0 of 220'],
    ]);
    expect(rows('Worn and in hand')).toEqual(['Quilted coat Worn weight 100', 'Reed spear In hand weight 28', 'Storm lantern In hand, lit weight 20']);
    expect(rows('Carried loose')).toEqual(['Eel knife weight 8', 'River pearls ×6', 'Wand of reeds 3 charges left weight 4']);
    expect(rows('Backpack')).toEqual(['Coil of rope weight 27', 'Dry rations ×3 weight 15', 'Moss draught ×2 weight 6', 'Waterskin weight 10']);
    expect(rows('Belt pouch')).toEqual(['Chalk', 'Tinderbox']);
    expect(rows('Sack')).toEqual([]);
  });

  // Purpose: 100-P3. A bag past its most says the true figure and is marked; one within it is not; a quiver counts things.
  it('marks a bag past its most, and counts a quiver’s things', async () => {
    await openPage({ flag: 'long' });
    expect(heads()[1]).toEqual(['Backpack holds 430 of 380', 'Belt pouch holds 0 of 45', 'Quiver holds 18 of 24', 'Sack holds 0 of 220']);
    expect([...document.querySelectorAll('.pack-place__meta--over')].map(words)).toEqual(['holds 430 of 380']);
    expect(rows('Worn and in hand')[0]).toBe('Long-hafted reed spear of the outer marsh In hand, both hands weight 60');
    expect(rows('Carried loose')).toContain('Rushlights ×999');
  });

  // Purpose: 100-P4. An empty pack keeps its two places, says so in each, and draws no second column.
  it('says "Nothing yet" in the two places of an empty pack', async () => {
    await openPage({ flag: null, head: 'packless' });
    expect(document.querySelectorAll('.pack-page__column')).toHaveLength(1);
    expect([words(place('Worn and in hand')), words(place('Carried loose'))]).toEqual(['Worn and in handNothing yet', 'Carried looseNothing yet']);
  });

  // Purpose: a campaign that doesn't track the load shows no weight anywhere; one that counts slots shows slots.
  it.each([
    ['none', ['Worn and in hand', 'Carried loose'], ['Backpack', 'Belt pouch', 'Sack'], 'Coil of rope'],
    ['slots', ['Worn and in handslots 3', 'Carried looseslots 2'], ['Backpack holds 7 of 8', 'Belt pouch holds 0 of 1', 'Sack holds 0 of 4'], 'Coil of rope slots 1'],
  ] as const)('follows the way the load is tracked: %s', async (flag, left, right, rope) => {
    await openPage({ flag });
    expect(heads()).toEqual([left, right]);
    expect(rows('Backpack')[0]).toBe(rope);
  });

  // Purpose: what else a row says: the arrows in use, a condition, a thing that waits for the GM (no weight, no star; its pop-up has Cancel);
  // a tiny thing keeps its place; what is not carried is a place of its own, last at the left, and says so.
  it('says what is in use, what waits, what is on a thing, and what is not carried', async () => {
    const user = await openPage({ flag: 'marks' });
    expect(rows('Quiver')).toEqual(['Bone arrows ×4 weight 4', 'Reed arrows ×18 In use weight 18']);
    expect(rows('Carried loose').slice(0, 3)).toEqual(['Copper kettle Dented weight 15', 'Eel knife weight 8', 'Eel-bone charm Waits for the GM']);
    expect(within(row('Eel-bone charm')).getAllByRole('button')).toHaveLength(1);
    expect(rows('Belt pouch')).toContain('Chalk');
    expect(heads()[0]!.at(-1)).toBe('Animalnot carried');
    expect(heads()[1]!.at(-1)).toBe('Sack weight 5');
    await user.click(tap('Eel-bone charm'));
    expect(within(await screen.findByRole('dialog', { name: 'Eel-bone charm' })).getByRole('button', { name: 'Cancel it' })).toBeTruthy();
  });

  // Purpose (hard rule 5): a player's row never tells by its icon that an unknown stick is a wand; a known wand's does.
  it('draws an unknown wand as any other thing', async () => {
    await openPage({ flag: 'marks' });
    expect(icon('Pale stick')).toBe(icon('Copper kettle'));
    expect(icon('Wand of reeds')).not.toBe(icon('Copper kettle'));
  });

  // Purpose: one tap on the star pins, a second unpins, and the pop-up stays shut.
  it('pins with one tap on the star', async () => {
    const user = await openPage();
    await user.click(screen.getByRole('button', { name: 'Pin Coil of rope' }));
    const star = await screen.findByRole('button', { name: 'Unpin Coil of rope' });
    expect([lineOf('line-pack-rope').pinned, star.getAttribute('aria-pressed')]).toEqual([true, 'true']);
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(star);
    await screen.findByRole('button', { name: 'Pin Coil of rope' });
    expect(lineOf('line-pack-rope').pinned).toBe(false);
  });

  // Purpose: a bag folds and opens again; the fold is kept on this device, for this bag alone.
  it('folds a bag and keeps the fold on the device', async () => {
    const user = await openPage();
    const fold = () => screen.getByRole('button', { name: 'What is in Backpack' });
    expect(fold().getAttribute('aria-expanded')).toBe('true');
    await user.click(fold());
    expect([rows('Backpack'), rows('Belt pouch').length, words(place('Backpack'))]).toEqual([[], 2, 'Backpack holds 58 of 380']);
    cleanup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
    await openTab(user, 'Pack');
    await drawn();
    expect(fold().getAttribute('aria-expanded')).toBe('false');
    await user.click(fold());
    expect(rows('Backpack')).toHaveLength(4);
  });

  // Purpose: a row opens today's pop-up; the rest of a bag's head opens the bag's own, whose things are the same rows; a
  // thing opened from there closes back to the bag.
  it('opens the thing’s pop-up from a row, and the bag’s from its head', async () => {
    const user = await openPage();
    await user.click(tap('Waterskin'));
    expect(within(await screen.findByRole('dialog', { name: 'Waterskin' })).getByRole('button', { name: /^Drop/ })).toBeTruthy();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(screen.getByRole('button', { name: /^Backpack holds/ }));
    const bag = await screen.findByRole('dialog', { name: 'Backpack' });
    expect([...bag.querySelectorAll('.thing-row__name')].map(words)).toEqual(['Coil of rope', 'Dry rations ×3', 'Moss draught ×2', 'Waterskin']);
    await user.click(within(bag).getByRole('button', { name: /^Coil of rope/ }));
    await screen.findByRole('dialog', { name: 'Coil of rope' });
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Coil of rope' })).toBeNull());
    expect(screen.getByRole('dialog', { name: 'Backpack' })).toBeTruthy();
  });

  // Purpose: what is new has its tag and stands first in its place, and the find card stands above the page until Got it.
  it('shows what is new, under the find card', async () => {
    const user = await openPage({
      change: async () => {
        world.signInAs(gm);
        const campaignId = String(world.tables.campaigns.find((c) => c.name === P1_CAMPAIGN)!.id);
        const carrier = { campaignId, actorId: character, locationId: null, ownerUserId: sam, archived: false };
        const item = { name: 'Zinc bell', category: 'gear', weightCoin: 3, slots: 1, stack: 1, perUnits: 1, details: {}, sourcePackId: null, sourceEntryId: null };
        const done = await runCommand(createAppRegistry(), world.db, { id: gm, roles: { [campaignId]: 'gm' } }, addItem, { carrier, item, qty: 1, howGot: 'given' } as never);
        if (!done.ok) throw new Error(done.message);
      },
    });
    await waitFor(() => expect(rows('Carried loose')[0]).toBe('Zinc bell New weight 3'));
    const card = document.querySelector('.find-card')!;
    expect(card.compareDocumentPosition(document.querySelector('.pack-page')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /^Got it/ }));
    await waitFor(() => expect(rows('Carried loose').at(-1)).toBe('Zinc bell weight 3'));
  });

  // Purpose (#1870): a thing is offered to the living alone; the dead do not stand in its Give sheet.
  it('offers no thing to a dead character', async () => {
    const user = await openPage({
      change: () => {
        const own = world.tables.actors.find((a) => a.id === character)!;
        world.tables.actors.push({ ...own, id: 'actor-wren', name: 'Wren', status: 'active' }, { ...own, id: 'actor-osk', name: 'Osk', status: 'dead' });
      },
    });
    await user.click(tap('Eel knife'));
    await user.click(await screen.findByRole('button', { name: /^Give to/ }));
    const who = await screen.findByRole('dialog', { name: /^Give / });
    expect(within(who).getByText('Wren')).toBeTruthy();
    expect(within(who).queryByText('Osk')).toBeNull();
  });

  // Purpose: this page's ⋯ holds Messages, so ≡ has no second row for it.
  it('has Messages under ⋯ alone', async () => {
    const user = await openPage();
    await user.click(screen.getByRole('button', { name: 'Character options' }));
    expect(await screen.findByRole('button', { name: /^Messages/ })).toBeTruthy();
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Menu' }));
    expect(within(await screen.findByRole('navigation', { name: 'Menu' })).queryByRole('button', { name: /^Messages/ })).toBeNull();
  });

  // Purpose: the GM's view of a character is the same page, with the player's face of an unknown thing.
  it('is the same page in the GM’s view', async () => {
    await openPage({ flag: 'marks', as: 'gm' });
    expect(rows('Quiver')).toEqual(['Bone arrows ×4 weight 4', 'Reed arrows ×18 In use weight 18']);
    expect(icon('Pale stick')).toBe(icon('Copper kettle'));
  });

  // Purpose: while the pack opens and when it can't be read, the words are today's.
  it('keeps the words of a pack that opens and of one that cannot', async () => {
    await open({ as: 'gm', change: () => world.failTable('inventory_lines', 'Failed to fetch') });
    expect(await screen.findByText('Couldn’t open the pack. Check your connection and try again.')).toBeTruthy();
    expect(document.querySelector('.pack-page')).toBeNull();
  });

  // Purpose: without the switch, today's page opens.
  it('stands beside today’s page until the switch goes', async () => {
    window.history.replaceState(null, '', '/');
    await open();
    expect(await screen.findByRole('button', { name: /^Add item/ })).toBeTruthy();
    expect(document.querySelector('.pack-page')).toBeNull();
  });
});
