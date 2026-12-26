// @vitest-environment jsdom
// An item's pop-up from the Player tab, beside the Pack tab's sheet of the same item (rows C2 and C3 of
// docs/plans/test-feedback-2026-11-19.md; tfh-1 to tfh-6; page 99, 99-P18 to P21). Against the shared P1-like character
// (Brannoch: the reed spear in hand, the eel knife pinned, the storm lantern lit). What the pop-up shows and does is
// itemPopUpPage.test.tsx's. Invented names only. Purposes:
//   A weapon in hand shows the Pin star (tfh-4); a tap pins it, logged; pinned while in hand, it stays on the page when it
//   is put away (tfh-4's second half; nit 3).
//   A lit lantern's pop-up says what it does now (its light left), with the star, and no pack facts.
//   On the Pack tab an item's sheet is unchanged: its details, its Attack row, Drop set apart.
//   A thing waiting for the GM keeps its full sheet on the Player tab, out of the Pack's dress.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { openTab } from '../../testing/playerTabs.ts';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../../core/files.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN } from '../../testing/layoutP1Character.ts';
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

async function brannoch(before?: () => void) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  await addP1Character(world, { gm, sam, fenPack });
  before?.();
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  await screen.findByRole('region', { name: 'Vitals' });
  return { user };
}

const PACK_FACTS = /\b(Slot|Hands|Value|Weight|Takes)\b/;

describe('an item’s pop-up from the Player tab (C2: tfh-1 to tfh-5)', () => {
  // Purpose (page 92 part 2, 92-6): the star is an on/off control, so its pin is logged and has no toast; the weapon,
  // pinned while in hand, stays on the page as a pinned row when it is put away.
  it('shows the star on a weapon in hand, and a tap pins it, logged, with no toast', async () => {
    const { user } = await brannoch();
    const spear = () => world.tables.inventory_lines.find((l) => l.id === 'line-p1-spear');
    const openIt = async () => {
      await user.click(within(await screen.findByRole('region', { name: 'Weapon in hand' })).getByRole('button', { name: /^Reed spear/ }));
      return within(await screen.findByRole('dialog', { name: 'Reed spear' }));
    };
    const star = (await openIt()).getByRole('button', { name: 'Pin to top' });
    expect(star.getAttribute('aria-pressed')).toBe('false');
    await user.click(star);
    await waitFor(() => expect(spear()).toMatchObject({ pinned: true }));
    expect(world.tables.events.some((e) => e.type === 'inventory.pin')).toBe(true);
    expect(screen.queryByText('Reed spear pinned to the top')).toBeNull();
    if (screen.queryByRole('dialog', { name: 'Reed spear' })) await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Reed spear' })).toBeNull());
    const again = await openIt();
    expect(again.getByRole('button', { name: 'Unpin' })).toBeTruthy();
    await user.click(again.getByRole('button', { name: 'Put away Reed spear' }));
    await waitFor(() => expect(spear()).toMatchObject({ equipped: false, pinned: true }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Weapon in hand' })).toBeNull());
    expect(within(screen.getByRole('region', { name: 'Pinned' })).getByRole('button', { name: /^Reed spear/ })).toBeTruthy();
  });

  // Purpose: the burning light's pop-up says the time left and has the star, and none of the Pack's facts.
  it('opens a lit lantern’s pop-up with its light left, the star, and no pack facts', async () => {
    const { user } = await brannoch();
    const light = await waitFor(() => within(document.querySelector<HTMLElement>('.player-tiles__light')!).getByRole('button', { name: 'Storm lantern' }));
    await user.click(light);
    const dialog = await screen.findByRole('dialog', { name: 'Storm lantern' });
    expect(dialog.textContent).toMatch(/Lit, \d+ turns? left/);
    expect(within(dialog).getByRole('button', { name: 'Pin to top' })).toBeTruthy();
    expect(dialog.textContent).not.toMatch(PACK_FACTS);
  });

  it('leaves the Pack tab’s item sheet as it was', async () => {
    const { user } = await brannoch();
    await openTab(user, 'Pack');
    await screen.findByRole('heading', { name: /’s pack$/ });
    // The pinned knife in the Pack tab's At hand, and the spear in "Worn and in hand": each opens the item's sheet with
    // its details and Drop set apart, not the Player tab's pop-up.
    const atHand = within(await screen.findByRole('region', { name: 'At hand' }));
    await user.click(atHand.getByRole('button', { name: /^Eel knife/ }));
    const knife = await screen.findByRole('dialog', { name: 'Eel knife' });
    expect(knife.querySelector('.at-hand-popup, .thing-popup__foot')).toBeNull();
    // The sheet's facts line (85-B1, since the review of PR 1053) holds its Weight; the Player tab's pop-up has none.
    expect(knife.querySelector('.pack__facts')?.textContent).toMatch(/^Weight /);
    // Its Drop in the leaving fill (LR-7, #1028; 85-B1).
    expect(within(within(knife).getByRole('group', { name: 'Out of the pack' })).getByRole('button', { name: 'Drop' })).toBeTruthy();
    await user.click(within(knife).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Eel knife' })).toBeNull());
    await user.click(within(screen.getByRole('region', { name: 'Worn and in hand' })).getByRole('button', { name: /^Reed spear/ }));
    const spear = await screen.findByRole('dialog', { name: 'Reed spear' });
    expect(spear.querySelector('.at-hand-popup, .thing-popup__foot')).toBeNull();
    // Hide from At hand left the Pack tab's sheet (F-071).
    expect(within(spear).queryByRole('button', { name: 'Hide from At hand' })).toBeNull();
    // In hand on the Pack tab it still has no star (06, Item sheet): only the Player tab's pop-up gives it one.
    expect(within(spear).queryByRole('button', { name: /^(Pin to top|Unpin)$/ })).toBeNull();
  });

  // Purpose (K29's review, finding 1): the Pack tab's dress stops at the Pack tab. On the Player tab the full sheet of a
  // thing waiting for the GM keeps its grey panel and its 20 px rows (pq-1, as built): it is not marked as the dressed
  // thing's sheet, and no part of it sits in the Pack's dress.
  it('keeps the Player tab’s full sheet of a thing waiting for the GM out of the Pack’s dress', async () => {
    const { user } = await brannoch(() => {
      Object.assign(world.tables.inventory_lines.find((l) => l.id === 'line-p1-knife')!, { approval: 'pending' });
    });
    await user.click(await within(await screen.findByRole('region', { name: 'Pinned' })).findByRole('button', { name: /^Eel knife/ }));
    const knife = await screen.findByRole('dialog', { name: 'Eel knife' });
    expect(knife.querySelector('.at-hand-popup, .thing-popup__foot')).toBeNull();
    const panel = knife.querySelector('.pack__sheet')!;
    expect(panel).not.toBeNull();
    expect(panel.classList.contains('pack__sheet--thing')).toBe(false);
    expect(knife.closest('.pack-dress')).toBeNull();
  });
});
