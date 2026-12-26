// @vitest-environment jsdom
// The light's own pop-up gains Refill and Use a charge (LSC-2, #1322; lsc-3, answered as drawn; page 91, frame 91-R5,
// approved 2026-12-17). Against the shared P1-like character (Brannoch, the storm lantern lit; `lituse`: the lantern
// pinned with 2 charges; `lituseonly`: the same with no oil). Invented names only.
// The pop-up is the Player tab's one for a thing (PLT3; 99-P21): Give and Drop stand at its foot. Purposes:
//   A holder with refills sees "Refill (3 left)" as the pop-up's one row, above Give and Drop.
//   A tap on Refill closes the pop-up and refills the light (logged), with no toast (the log keeps the Undo).
//   A lit light with charges shows "Use a charge (2 left)" next, after Refill.
//   A tap on Use a charge closes the pop-up and uses one charge, with a toast with Undo (nothing on screen shows the
//   count once the pop-up shuts); the log's Undo gives it back too.
//   With only charges (no oil), only Use a charge shows; with neither, no row shows, and Give and Drop stay.
//   The rows' counts are words: no embers in a row.
//   The tile has no Refill or Use of its own (LSC-3, #1325, removed them): these rows are their one place.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../scripts/fixtures/m5b-creation.fixture.json?raw';
import type { CurrentUser } from '../../core/commands.ts';
import { forgetFileLinks } from '../../core/files.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { undoNewestFromLog } from '../../testing/logUndo.ts';
import { addP1Character, P1_CAMPAIGN, type P1Head } from '../../testing/layoutP1Character.ts';
import { Root } from '../App.tsx';
import { forgetCampaignSetting } from '../campaignSetting.ts';

vi.mock('../services.ts', async () => {
  const { createAppRegistry } = await import('../commandRegistry.ts');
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

const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;

async function brannoch(head?: P1Head, before?: () => void) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  await addP1Character(world, { gm, sam, fenPack, ...(head ? { head } : {}) });
  before?.();
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  await screen.findByRole('region', { name: 'Vitals' });
  const campaign = String(world.tables.campaigns[0]!.id);
  return { user, campaign, me: { id: sam, roles: { [campaign]: 'player' } } as CurrentUser };
}

/** The light's tile, beside the level (la-5, 79-11). */
const tile = () => within(document.querySelector<HTMLElement>('.player-tiles__light')!);

/** Opens the light's own pop-up from its name in the tile. */
async function openPopup(user: ReturnType<typeof userEvent.setup>) {
  const name = await waitFor(() => tile().getByRole('button', { name: 'Storm lantern' }));
  await user.click(name);
  return screen.findByRole('dialog', { name: 'Storm lantern' });
}

/** The pop-up's rows by their words, then what stands at its foot, in order. */
const quickRows = (dialog: HTMLElement) => {
  const rows = [...dialog.querySelectorAll('.list-row--icon .list-row__title')];
  const foot = within(dialog).getAllByRole('button', { name: /^(Give|Drop) Storm lantern$/ });
  // The rows stand above the foot.
  for (const row of rows) expect(row.compareDocumentPosition(foot[0]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  return [...rows, ...foot].map((t) => t.textContent);
};

const lantern = () => world.tables.inventory_lines.find((l) => l.id === 'line-p1-lantern')!;

describe('the light’s own pop-up: Refill and Use a charge first (LSC-2, 91-R5)', () => {
  it('shows Refill with the refills left first, above Give and Drop, for a holder with refills', async () => {
    const { user } = await brannoch();
    const dialog = await openPopup(user);
    expect(quickRows(dialog)).toEqual(['Refill (3 left)', 'Give', 'Drop']);
    // Its icon.
    expect(dialog.querySelectorAll('.list-row--icon .list-row__icon svg')).toHaveLength(1);
  });

  // Purpose: a tap on Refill closes the pop-up and refills the light (logged), with no toast: the log keeps the Undo.
  it('refills from the pop-up: it closes, the light is refilled and logged, and no toast shows', async () => {
    const { user } = await brannoch();
    const dialog = await openPopup(user);
    await user.click(within(dialog).getByRole('button', { name: /^Refill \(3 left\)/ }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Storm lantern' })).toBeNull());
    await waitFor(() => expect(world.tables.events.some((e) => e.type === 'light.refill')).toBe(true));
    expect(screen.queryByText(/^Refilled Storm lantern/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  it('shows Use a charge with the charges left after Refill, for a lit light with charges', async () => {
    const { user } = await brannoch('lituse');
    const dialog = await openPopup(user);
    expect(quickRows(dialog)).toEqual(['Refill (3 left)', 'Use a charge (2 left)', 'Give', 'Drop']);
  });

  // Purpose: a tap on Use a charge closes the pop-up and uses one charge; the pop-up is gone and the tile shows no count,
  // so the use keeps its toast with Undo (review of #1337, Important 2), and the toast's Undo and the log's Undo each
  // give the charge back.
  it('uses a charge from the pop-up: it closes, one charge goes, and the toast has Undo, as the log has', async () => {
    const { user, campaign, me } = await brannoch('lituse');
    let dialog = await openPopup(user);
    await user.click(within(dialog).getByRole('button', { name: /^Use a charge \(2 left\)/ }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Storm lantern' })).toBeNull());
    await waitFor(() => expect(lantern().charges_left).toBe(1));
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(lantern().charges_left).toBe(2));
    // The log's door, on a second use: the same state.
    dialog = await openPopup(user);
    await user.click(within(dialog).getByRole('button', { name: /^Use a charge \(2 left\)/ }));
    await waitFor(() => expect(lantern().charges_left).toBe(1));
    expect((await undoNewestFromLog(world, me, campaign, 'inventory.useCharge')).ok).toBe(true);
    await waitFor(() => expect(lantern().charges_left).toBe(2));
  });

  it('shows only Use a charge for a lit light with charges and no refills', async () => {
    const { user } = await brannoch('lituseonly');
    const dialog = await openPopup(user);
    expect(quickRows(dialog)).toEqual(['Use a charge (2 left)', 'Give', 'Drop']);
  });

  it('shows no row, and Give and Drop, for a lit light with neither refills nor charges', async () => {
    const { user } = await brannoch(undefined, () => {
      world.tables.inventory_lines.splice(
        world.tables.inventory_lines.findIndex((l) => l.id === 'line-p1-oil'),
        1,
      );
    });
    const dialog = await openPopup(user);
    expect(quickRows(dialog)).toEqual(['Give', 'Drop']);
  });

  it('gives the rows’ counts in words, with no embers, and the tile has no Refill or Use of its own (LSC-3, #1325)', async () => {
    const { user } = await brannoch('lituse');
    const dialog = await openPopup(user);
    expect(dialog.querySelectorAll('.list-row--icon')).toHaveLength(2);
    expect(dialog.querySelector('.list-row--icon .embers')).toBeNull();
    // The tile's own buttons went with LSC-3 (lsc-3, lsc-4): these rows are their one place.
    expect(tile().queryByRole('button', { name: 'Refill' })).toBeNull();
    expect(tile().queryByRole('button', { name: 'Use a charge of Storm lantern' })).toBeNull();
  });
});
