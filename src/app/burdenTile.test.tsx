// @vitest-environment jsdom
// The burden tile (FX2-5, #746; fx2-15, fx2-17; page 72, frames 72-A1, A2, A2b and P1), rendered on the shared P1-like
// character (src/testing/layoutP1Character.ts). Invented packs and words only (hard rule 2). Purposes, in plain words:
//   1. The Player tab's Load tile says the level by the homebrew pack's name, "Burdened, 412 of 800"; its tap opens the
//      Pack (ptb-25), whose pop-up, "Encumbrance" where no pack gives a word, names each level and says where the names
//      came from.
//   2. With the setting's own word and names ("Load"; Fleet, Laden, Weighed down, Staggering) the tile and the pop-up take
//      them, and no "Level names" line shows.
//   3. Messy: 999 coins past the level of 800 reads "Overloaded".
//   4. The Pack tab and the full sheet read the same words, and the full sheet has the heading beside Movement (B19). The
//      Pack tab's pop-up is titled "Encumbrance" and says which pack the levels' names came from.
import { cleanup, render, screen, within } from '@testing-library/react';
import { openTab } from '../testing/playerTabs.ts';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import type { CurrentUser } from '../core/commands.ts';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { P1_BORROWED_LEVELS, P1_OWN_LEVELS } from '../testing/layoutP1Burden.ts';
import { addP1Character, P1_CAMPAIGN, type P1Head } from '../testing/layoutP1Character.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { CharacterSheet } from './CharacterSheet.tsx';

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

async function playerTab(head: P1Head) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const brannoch = await addP1Character(world, { gm, sam, fenPack: JSON.parse(fixture) as Record<string, Record<string, unknown>[]>, head });
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  await screen.findByRole('button', { name: /^Load: / });
  return { user, gm, sam, brannoch };
}

/** The Player tab's Load tile, whose tap opens the Pack (ptb-25). */
const loadTile = () => screen.getByRole('button', { name: /^Load: / });

/** From the Load tile to the Pack, and there the levels' pop-up, titled with the burden's word. */
async function levelsFromPack(user: ReturnType<typeof userEvent.setup>, title: string) {
  await user.click(loadTile());
  await user.click(await screen.findByRole('button', { name: /^Load and movement: .*Open the levels$/ }));
  return screen.findByRole('dialog', { name: title });
}

/** The pop-up's table rows, each row's cells. */
const rowsOf = (dialog: HTMLElement, title: string) =>
  [...within(dialog).getByRole('region', { name: title }).querySelectorAll('tbody tr')].map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent?.replace(/, yours$/, '')));

describe('the burden tile (FX2-5)', () => {
  // Purpose 1.
  it('says the level by another pack’s name on the Load tile, and the Pack’s pop-up names them all, saying which pack', async () => {
    const { user } = await playerTab('burdennames');
    expect(loadTile().getAttribute('aria-label')).toMatch(/^Load: Burdened, 412 of 800/);
    const dialog = await levelsFromPack(user, 'Encumbrance');
    expect(rowsOf(dialog, 'Encumbrance by weight').map((row) => row[0])).toEqual(P1_BORROWED_LEVELS);
    expect(within(dialog).getByText('Level names').closest('p')!.textContent).toBe('Level names from your Reed Marches homebrew pack.');
  });

  // Purpose 2.
  it("takes the setting's own heading and names, with no Level names line", async () => {
    const { user } = await playerTab('burdenown');
    expect(loadTile().getAttribute('aria-label')).toMatch(/^Load: Weighed down, 412 of 800/);
    const dialog = await levelsFromPack(user, 'Load');
    expect(rowsOf(dialog, 'Load by weight').map((row) => row[0])).toEqual(P1_OWN_LEVELS);
    expect(within(dialog).queryByText('Level names')).toBeNull();
  });

  // Purpose 3.
  it('reads 999 past the level of 800 as Overloaded', async () => {
    await playerTab('burden999');
    expect(loadTile().getAttribute('aria-label')).toMatch(/^Load: Overloaded, 999 of 1,600/);
  });

  // Purpose 4, the Pack tab.
  it('reads the same words on the Pack tab', async () => {
    const { user } = await playerTab('burdennames');
    await openTab(user, 'Pack');
    // The Pack's Load and movement tile (LR-6, 85-A1) reads the same level and figures; its pop-up keeps the heading.
    const tile = await screen.findByRole('button', { name: /^Load and movement: Burdened, (.+, )?412 of 800 coins’ weight(, .+)?\. Open the levels$/ });
    await user.click(tile);
    const dialog = screen.getByRole('dialog', { name: 'Encumbrance' });
    expect(within(dialog).getByText('Level names').closest('p')!.textContent).toBe('Level names from your Reed Marches homebrew pack.');
  });

  // Purpose 4, the full sheet (B19).
  it("has the heading beside Movement on the full sheet, and the tile's same name", async () => {
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    const brannoch = await addP1Character(world, { gm, sam, fenPack: JSON.parse(fixture) as Record<string, Record<string, unknown>[]>, head: 'burdennames' });
    const campaign = String(world.tables.campaigns.find((c) => c.name === P1_CAMPAIGN)!.id);
    world.signInAs(gm);
    const asGm: CurrentUser = { id: gm, roles: { [campaign]: 'gm' } };
    render(<CharacterSheet db={world.db} user={asGm} characterId={brannoch} />);
    const movement = await screen.findByRole('region', { name: 'Movement' }, { timeout: 4000 });
    expect(await within(movement).findByRole('button', { name: /^Encumbrance: Burdened, speed 60, 412 of 800 coins’ weight\. Open the levels$/ })).toBeTruthy();
    expect(within(movement).getAllByRole('heading').map((h) => h.textContent)).toEqual(['Movement', 'Encumbrance']);
  });

  // Purpose 5 (review of PR 1381, finding 2; FB-11): on the Player tab, when the Pack tab's slice answers last, its coin
  // still joins the Load tile as it comes, with no tap and no other tab opened.
  it("adds the purse's coin to the Load tile when the Pack tab's slice answers after the rest", async () => {
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    const brannoch = await addP1Character(world, { gm, sam, fenPack: JSON.parse(fixture) as Record<string, Record<string, unknown>[]>, head: 'burdennames' });
    // The purse rows are made on the first read; then Brannoch's holds 100 coin of an invented kind.
    world.signInAs(gm);
    await world.db.from('purses' as never).select('*');
    world.tables.purses.find((p) => p.actor_id === brannoch)!.coins = { bit: 100 };
    world.signInAs(sam);
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => PromiseLike<unknown>;
    let release: () => void = () => undefined;
    const gate = new Promise<void>((done) => (release = done));
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
      const real = rpc(name, args) as PromiseLike<unknown> & { setHeader?: (k: string, v: string) => unknown };
      if (name !== 'pack_for_players') return real;
      const builder = {
        setHeader: (key: string, value: string) => (real.setHeader?.(key, value), builder),
        abortSignal: () => builder,
        then: (done: (v: unknown) => unknown, fail?: (r: unknown) => unknown) => gate.then(() => real).then(done, fail),
      };
      return builder;
    }) as never);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
    expect(await screen.findByRole('button', { name: /^Load: .*412 of 800/ })).toBeTruthy();
    release();
    expect(await screen.findByRole('button', { name: /^Load: .*512 of 800/ })).toBeTruthy();
  });
});
