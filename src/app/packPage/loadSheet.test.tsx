// @vitest-environment jsdom
// Load's pop-up (#1885; docs/specs/pack-tab.md, PKT11; page 100, 100-P24, P25), on the app's own screens: what it says, what
// each row and tile opens, the minus and its Undo, and who only reads it. Its layout is tests/layout/loadSheet.spec.ts's;
// what makes a load is loadThings.test.ts's. Invented names only (hard rule 2).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { addPackPage, type PackPageFlag } from '../../testing/layoutPackPage.ts';
import { addPackState, SCORES_RULE } from '../../testing/layoutPackStates.ts';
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

const words = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const load = () => screen.getByRole('dialog', { name: 'Load' });
const list = () => within(load()).getByRole('list', { name: 'What you carry, heaviest first' });
const rows = () => within(list()).getAllByRole('listitem').map((r) => [words(r.querySelector('.thing-row__name')), Number(words(r.querySelector('.thing-row__weight')).replace(/\D/g, ''))] as const);
const rowOf = (name: string) => within(list()).getAllByRole('listitem').find((r) => words(r.querySelector('.thing-row__name')).startsWith(name))!;
const levels = () => within(within(load()).getByRole('list', { name: 'Levels' })).getAllByRole('listitem').map(words);
const movers = () => within(load()).getByRole('group', { name: 'What changes the limit' });
const qtyOf = (name: string) => world.tables.inventory_lines.find((l) => l.name === name)?.qty;

/** `view`: the GM's view of the character; `whose`: the GM's own "Whose pack". Ends with Load open. */
async function open({ flag = '1', as = 'player', change, shut = false }: { flag?: PackPageFlag; as?: 'player' | 'view' | 'whose'; change?: () => void; shut?: boolean } = {}) {
  const character = await addP1Character(world, { gm, sam, fenPack, head: flag === 'armour' ? 'armour' : 'four' });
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
    await user.click(within(await screen.findByRole('group', { name: 'Whose pack' })).getByRole('button', { name: P1_CHARACTER }));
  } else await openTab(user, 'Pack');
  const tile = await waitFor(() => {
    const found = document.querySelector<HTMLElement>('.pack-load');
    expect(found).not.toBeNull();
    return found!;
  });
  if (!shut) await user.click(tile);
  return user;
}

describe('Load’s pop-up (#1885)', () => {
  // Purpose: 100-P24. The load of the limit, each level's end and two speeds, and every thing by weight, adding up to it.
  it('says the load, the levels and every thing, which add up', async () => {
    await open();
    expect(words(load().querySelector('.load-head__figure'))).toBe('285 of 1,200 coins');
    expect(levels()).toEqual([
      'Light up to 450 , yours, Exploring 120 paces Combat 40 paces',
      'Laden up to 900 Exploring 80 paces Combat 27 paces',
      'Weighed down up to 1,200 Exploring 40 paces Combat 13 paces',
    ]);
    const said = rows();
    expect(said.reduce((sum, [, weight]) => sum + weight, 0)).toBe(285);
    expect(said.map(([, weight]) => weight)).toEqual(said.map(([, weight]) => weight).toSorted((a, b) => b - a));
    expect(said.slice(0, 2).map(([name]) => name)).toEqual(['Quilted coat', 'Purse']);
    expect(within(load()).queryByRole('group', { name: 'What changes the limit' })).toBeNull();
    expect(load().querySelector('.load-alert')).toBeNull();
  });

  // Purpose: pkb-26, 100-P25. Past the limit the app's words stand and never the pack's, which stand behind the book; no
  // level is theirs.
  it('says "Overburdened: Cannot move!" past the limit, and the pack’s words only in the rule', async () => {
    const user = await open({ flag: 'over' });
    expect(words(load().querySelector('.load-alert'))).toBe('Overburdened: Cannot move!');
    expect(words(load())).not.toContain("Can't move");
    expect(levels().some((l) => l.includes('yours'))).toBe(false);
    await user.click(within(load()).getByRole('button', { name: 'Encumbrance rule' }));
    const rule = await screen.findByRole('dialog', { name: 'Encumbrance' });
    expect(words(rule)).toContain('Over the limit: Can\'t move');
    expect(words(rule)).toContain('Fen rules p. 21');
  });

  // Purpose: a setting with no rule on the load has no book.
  it('has no book where the setting has no rule on the load', async () => {
    const drop = () => {
      for (const e of world.tables.library_entries) if (e.pack_entry_id === 'fen-rules') e.data = { ...(e.data as object), gmReference: [] };
    };
    await open({ change: drop });
    expect(within(load()).queryByRole('button', { name: 'Encumbrance rule' })).toBeNull();
  });

  // Purpose: a thing and a score that change the limit each have a tile with the figure; the tap opens the thing, and the rule.
  it('names what changes the limit, and opens the thing and the rule', async () => {
    const user = await open({ flag: 'limit' });
    const [gauntlets, muscle] = within(movers()).getAllByRole('button');
    expect(words(gauntlets)).toMatch(/^Gauntlets of the heron .*\+200$/);
    expect(words(muscle)).toBe('Muscle 16 +50');
    expect(words(load().querySelector('.load-head__figure'))).toMatch(/of 1,450 coins$/);
    await user.click(muscle!);
    const rule = await screen.findByRole('dialog', { name: 'Muscle' });
    expect(words(rule)).toContain('16 or more');
    expect(words(within(rule).getByRole('table').querySelector('.book-table__marked'))).toMatch(/^16 or more.*\+50 coins/);
    await user.keyboard('{Escape}');
    await user.click(within(movers()).getAllByRole('button')[0]!);
    expect(await screen.findByRole('dialog', { name: /Gauntlets of the heron/ })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Load' })).toBeNull();
  });

  // Purpose: a row opens its thing, also when the thing's bag is folded on the page behind; the purse opens the purse.
  it('opens a thing in a folded bag, and the purse', async () => {
    const user = await open({ shut: true });
    const fold = screen.getByRole('button', { name: /Backpack/, expanded: true });
    await user.click(fold);
    await user.click(document.querySelector<HTMLElement>('.pack-load')!);
    await user.click(within(rowOf('Coil of rope')).getByRole('button', { name: /^Coil of rope/ }));
    expect(await screen.findByRole('dialog', { name: /Coil of rope/ })).toBeTruthy();
    await user.keyboard('{Escape}');
    await user.click(document.querySelector<HTMLElement>('.pack-load')!);
    await user.click(within(rowOf('Purse')).getByRole('button'));
    expect(await screen.findByRole('dialog', { name: /coin$|^Purse/ })).toBeTruthy();
  });

  // Purpose: the minus drops one, the pop-up stays open, and Undo puts it back. The purse has no minus.
  it('drops one with Undo', async () => {
    const user = await open();
    expect(within(rowOf('Purse')).queryByRole('button', { name: /^Drop/ })).toBeNull();
    await user.click(within(rowOf('Dry rations')).getByRole('button', { name: 'Drop 1 Dry rations' }));
    await waitFor(() => expect(words(load().querySelector('.load-head__figure'))).toBe('280 of 1,200 coins'));
    expect(qtyOf('Dry rations')).toBe(2);
    expect(rows()).toContainEqual([expect.stringMatching(/^Dry rations/), 10]);
    const toast = document.querySelector<HTMLElement>('.toast')!;
    expect(words(toast)).toContain('Dropped Dry rations');
    await user.click(within(toast).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(words(load().querySelector('.load-head__figure'))).toBe('285 of 1,200 coins'));
    expect(qtyOf('Dry rations')).toBe(3);
  });

  // Purpose: the last of a thing goes with its row, comes back with Undo, and the keyboard stays in the pop-up.
  it('drops the only one, and keeps the focus in the pop-up', async () => {
    const user = await open();
    await user.click(within(rowOf('Coil of rope')).getByRole('button', { name: 'Drop Coil of rope' }));
    await waitFor(() => expect(rowOf('Coil of rope')).toBeUndefined());
    expect(load().contains(document.activeElement)).toBe(true);
    await user.click(within(document.querySelector<HTMLElement>('.toast')!).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(rowOf('Coil of rope')).toBeTruthy());
  });

  // Purpose: a drop that is refused, since someone else changed the thing meanwhile, says why over the pop-up and drops
  // nothing; the next tap, on what is there now, drops one.
  it('says why a drop was refused, and drops at the next tap', async () => {
    const setVersion = (version: number) => Object.assign(world.tables.inventory_lines.find((l) => l.name === 'Dry rations')!, { version });
    const user = await open({ change: () => setVersion(1) });
    setVersion(2);
    const minus = () => within(rowOf('Dry rations')).getByRole('button', { name: 'Drop 1 Dry rations' });
    await user.click(minus());
    await waitFor(() => expect(words(document.querySelector('.toast'))).toMatch(/changed/i));
    expect(qtyOf('Dry rations')).toBe(3);
    expect(load()).toBeTruthy();
    await waitFor(async () => {
      await user.click(minus());
      expect(qtyOf('Dry rations')).toBe(2);
    });
  });

  // Purpose: a score that moves the limit has the setting's own rule on scores, and its source, under its table.
  it('has the setting’s rule under a score’s table', async () => {
    const user = await open({ flag: 'limit', change: () => addPackState(world, 'scoreRule') });
    await user.click(within(movers()).getByRole('button', { name: /^Muscle 16/ }));
    const rule = await screen.findByRole('dialog', { name: 'Muscle' });
    const said = within(rule).getByText(SCORES_RULE);
    expect(within(rule).getByRole('table').compareDocumentPosition(said) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(words(rule)).toMatch(/Fen rules p\. 9$/);
  });

  // Purpose: a level whose speed has no figure keeps the pack's words, and with no figure at all there is no key.
  it('keeps the pack’s words for a speed with no figure', async () => {
    const wordsOnly = () => {
      for (const e of world.tables.library_entries) {
        if (e.pack_entry_id !== 'fen-rules') continue;
        const data = e.data as { encumbrance: { coin: { tiers: object[] } } };
        const tiers = data.encumbrance.coin.tiers.map((t) => ({ ...t, movement: 'At a crawl' }));
        e.data = { ...data, encumbrance: { ...data.encumbrance, coin: { ...data.encumbrance.coin, tiers } } };
      }
    };
    await open({ change: wordsOnly });
    expect(levels()[1]).toBe('Laden up to 900 At a crawl');
    expect(load().querySelector('.load-key')).toBeNull();
  });

  // Purpose: the minus of a bag that holds something opens the bag and drops nothing; an empty bag's drops it.
  it('opens a bag that holds something', async () => {
    const user = await open();
    expect(within(rowOf('Sack')).getByRole('button', { name: 'Drop Sack' })).toBeTruthy();
    await user.click(within(rowOf('Backpack')).getByRole('button', { name: 'Open Backpack: it holds something' }));
    expect(await screen.findByRole('dialog', { name: /Backpack/ })).toBeTruthy();
    expect(qtyOf('Backpack')).toBe(1);
    expect(world.tables.events.filter((e) => e.type === 'inventory.remove')).toEqual([]);
  });

  // Purpose: nothing carried, said in words.
  it('says when nothing weighs', async () => {
    await open({ flag: 'bare' });
    expect(words(load().querySelector('.load-head__figure'))).toBe('0 of 1,200 coins');
    expect(words(load())).toContain('Nothing yet');
  });

  // Purpose: by slots the words are slots, and a level with one figure has no combat speed.
  it('says slots', async () => {
    await open({ flag: 'slots' });
    expect(words(load().querySelector('.load-head__figure'))).toMatch(/of 10 slots$/);
    expect(words(load())).not.toContain('Combat');
    expect(rows().reduce((sum, [, n]) => sum + n, 0)).toBe(Number(words(load().querySelector('.load-head__figure b'))));
  });

  // Purpose: by armour worn the built pop-up stands.
  it('keeps the built pop-up by armour worn', async () => {
    await open({ flag: 'armour' });
    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Load' })).toBeNull();
  });

  // Purpose (hard rule 5): an unknown wand has a plain icon for its player and in the GM's view, and its true one from
  // "Whose pack". The GM drops as the GM.
  it('keeps the icon of an unknown wand plain, but from Whose pack', async () => {
    const icon = (name: string) => rowOf(name).querySelector('.thing-row__icon svg')!.innerHTML;
    await open({ flag: 'marks' });
    expect(icon('Pale stick')).not.toBe(icon('Wand of reeds'));
  });
  it('shows the GM the true icon from Whose pack, whose minus is logged as the GM’s', async () => {
    const icon = (name: string) => rowOf(name).querySelector('.thing-row__icon svg')!.innerHTML;
    const user = await open({ flag: 'marks', as: 'whose' });
    expect(icon('Pale stick')).toBe(icon('Wand of reeds'));
    await user.click(within(rowOf('Pale stick')).getByRole('button', { name: 'Drop Pale stick' }));
    await waitFor(() => expect(world.tables.events.filter((e) => e.type === 'inventory.remove').map((e) => e.actor_user_id)).toEqual([gm]));
  });
  it('keeps it plain in the GM’s view', async () => {
    const icon = (name: string) => rowOf(name).querySelector('.thing-row__icon svg')!.innerHTML;
    await open({ flag: 'marks', as: 'view' });
    expect(icon('Pale stick')).not.toBe(icon('Wand of reeds'));
  });
});

describe('Load, only read (#1885)', () => {
  // Purpose: from the full sheet's Movement the same pop-up has no minus, and a row opens nothing.
  it('has no minus and no row to tap from the full sheet’s Movement', async () => {
    window.history.replaceState(null, '', '/');
    const character = await addP1Character(world, { gm, sam, fenPack });
    addPackPage(world, character, 'limit');
    world.signInAs(sam);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
    await user.click(await screen.findByRole('button', { name: 'Menu' }));
    await user.click(await screen.findByRole('button', { name: 'Full character sheet' }));
    await user.click(await screen.findByRole('button', { name: /^Encumbrance:/ }));
    expect(words(load().querySelector('.load-alert'))).toBe('Overburdened: Cannot move!');
    expect(within(list()).queryAllByRole('button')).toEqual([]);
    expect(within(movers()).getAllByRole('button').map(words)).toEqual(['Muscle 16 +50']);
    expect(rows().length).toBeGreaterThan(5);
  });
});
