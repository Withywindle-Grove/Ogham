// @vitest-environment jsdom
// The light's own pop-up gains Refill and Use a charge (#1322, LSC-2; lsc-3's R5; spec light-speed-charge, "The light's
// own pop-up"; page 91, frame 91-R5, approved 2026-12-17). Against the shared P1-like character (Brannoch: the storm
// lantern lit, three flasks of lamp oil; `lituse`, the lantern pinned with 2 charges; `lituseonly`, it with no oil).
// Invented names only.
// Purposes:
//   A tap on the lit light's name opens its pop-up with "Refill (3 left)" first, above Give to and Drop, when the holder
//   has refills; a tap refills, closes the pop-up and gives a toast with Undo, as the tile's Refill did.
//   A lit light with charges shows "Use a charge (2 left)" next, after Refill; a tap spends one, closes the pop-up and
//   gives a toast with Undo, as the tile's Use did (`LitLightUse`).
//   With charges and no refills only Use a charge shows; with neither (the lantern put out) the pop-up is as built.
//   The rows' counts are words, as drawn: no embers in them.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../../core/files.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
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

/** Brannoch on the Player tab, the light's pop-up opened from its name in the light's tile. */
async function lightPopup(head: P1Head) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  await addP1Character(world, { gm, sam, fenPack, head });
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  await screen.findByRole('region', { name: 'Vitals' });
  const name = await waitFor(() => within(document.querySelector<HTMLElement>('.player-tiles__light')!).getByRole('button', { name: 'Storm lantern' }));
  await user.click(name);
  const dialog = await screen.findByRole('dialog', { name: 'Storm lantern' });
  return { user, dialog };
}

/** The pop-up's quick rows, by their words, in order. */
const quickRows = (dialog: HTMLElement) => [...dialog.querySelectorAll('.at-hand-popup .list-row--icon .list-row__title')].map((t) => t.textContent);
const oilLeft = () => world.tables.inventory_lines.find((l) => l.id === 'line-p1-oil')?.qty;

describe('the light’s own pop-up: Refill and Use a charge first (LSC-2, 91-R5)', () => {
  it('puts Refill with its count first, above Give to and Drop, for a lit light with refills', async () => {
    const { dialog } = await lightPopup('four');
    expect(quickRows(dialog)).toEqual(['Refill (3 left)', 'Give to', 'Drop']);
  });

  it('refills from the row: the pop-up closes, one flask is used and the toast has Undo', async () => {
    const { user, dialog } = await lightPopup('four');
    await user.click(within(dialog).getByRole('button', { name: 'Refill (3 left)' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Storm lantern' })).toBeNull());
    await waitFor(() => expect(oilLeft()).toBe(2));
    expect(await screen.findByText('Refilled Storm lantern, 2 left')).toBeTruthy();
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(oilLeft()).toBe(3));
  });

  it('puts Use a charge with its count after Refill for a lit light with charges', async () => {
    const { dialog } = await lightPopup('lituse');
    expect(quickRows(dialog)).toEqual(['Refill (3 left)', 'Use a charge (2 left)', 'Give to', 'Drop']);
  });

  it('spends a charge from the row: the pop-up closes, one charge is used and the toast has Undo', async () => {
    const { user, dialog } = await lightPopup('lituse');
    const charges = () => world.tables.inventory_lines.find((l) => l.name === 'Storm lantern')?.charges_left;
    await user.click(within(dialog).getByRole('button', { name: 'Use a charge (2 left)' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Storm lantern' })).toBeNull());
    await waitFor(() => expect(charges()).toBe(1));
    expect(await screen.findByText('Used a charge of Storm lantern.')).toBeTruthy();
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(charges()).toBe(2));
  });

  it('shows only Use a charge for a lit light with charges and no refills', async () => {
    const { dialog } = await lightPopup('lituseonly');
    expect(quickRows(dialog)).toEqual(['Use a charge (2 left)', 'Give to', 'Drop']);
  });

  it('leaves the pop-up as built for a light put out with no charges', async () => {
    const { dialog } = await lightPopup('unlit');
    expect(quickRows(dialog)).toEqual(['Give to', 'Drop']);
  });

  it('says the rows’ counts in words, with no embers', async () => {
    const { dialog } = await lightPopup('lituse');
    const rows = dialog.querySelector('.at-hand-popup [role="list"], .at-hand-popup ul') ?? dialog;
    expect(rows.querySelector('[class*="ember"]')).toBeNull();
    expect(within(dialog).getByRole('button', { name: 'Refill (3 left)' })).toBeTruthy();
  });
});
