// @vitest-environment jsdom
// A read of what a character carries that fails on the Player screen off the store (the GM's view as the player), by
// delta review 1 of PR 1009, nit 1 (cs-22). Against P1's Brannoch, on the stand-in database. Invented names only.
//   Purposes:
//   1. When the lines can't be read before the screen opens, it shows its error line with Try again, and Try again
//      opens it once they can be read.
//   2. When the first read of the lines fails after the screen has opened (its other reads came in first), a toast
//      says so with the words of the GM's piece ("Couldn't read what Brannoch Fenward carries. …"), and the screen
//      stays open.
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../core/files.ts';
import { carriesUnreadWords } from '../modules/expedition/personHolds.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN, P1_CHARACTER } from '../testing/layoutP1Character.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let gm: string;
let sam: string;

const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;

beforeEach(async () => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  await addP1Character(world, { gm, sam, fenPack, head: 'four' });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** The GM on the Players tab, at the View button of Brannoch's sheet. */
async function atView() {
  world.signInAs(gm);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  await openTab(user, /^Players/);
  const view = await screen.findByRole('button', { name: `View ${P1_CHARACTER}’s sheet` });
  return { user, view };
}

describe('a failed read of the lines on the Player screen (cs-22)', () => {
  it('before the screen opens: the error line with Try again, which opens it once the lines can be read', async () => {
    const { user, view } = await atView();
    world.failTable('inventory_lines', 'offline');
    await user.click(view);
    const again = await screen.findByRole('button', { name: 'Try again' });
    expect(screen.queryByRole('region', { name: 'Vitals' })).toBeNull();
    world.failTable('inventory_lines', null);
    await user.click(again);
    expect(await screen.findByRole('region', { name: 'Vitals' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  it.fails('after the screen opens: the first read failing says so in a toast, and the screen stays open', async () => {
    const { user, view } = await atView();
    // The one read of the lines (`loadCarriedLines`) is held until the screen has opened, then fails.
    const held: ((answer: { data: null; error: { message: string } }) => void)[] = [];
    const stand = world.db as unknown as { from: (table: string) => { select: (columns: string) => unknown } };
    const from = stand.from.bind(stand);
    vi.spyOn(stand, 'from').mockImplementation((table: string) => {
      const query = from(table);
      if (table !== 'inventory_lines') return query;
      const select = query.select.bind(query);
      query.select = (columns: string) =>
        columns === 'source_entry_id, name, item_data, approval' ? { eq: () => new Promise((answer) => held.push(answer)) } : select(columns);
      return query;
    });
    await user.click(view);
    expect(await screen.findByRole('region', { name: 'Vitals' })).toBeTruthy();
    await waitFor(() => expect(held.length).toBeGreaterThan(0));
    for (const answer of held) answer({ data: null, error: { message: 'offline' } });
    expect(await screen.findByText(carriesUnreadWords(P1_CHARACTER))).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Vitals' })).toBeTruthy();
  });
});
