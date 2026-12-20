// @vitest-environment jsdom
// A container's things as the Pack tab's rows on its sheet (LR-7b, #1263; spec 10a, "a container's sheet"; mockup 85,
// frame 85-B2, approved 2026-12-10). Invented rules and names only (hard rule 2). Purposes, in plain words:
//   1. On the container's sheet each thing in it is the tab's own row: the pin star, the name, the weight and the ›.
//   2. A tap on a thing opens the thing's own sheet; closing it comes back to the container's sheet, still open.
//   3. The pin star on the sheet's row pins the thing at once, with Undo in the toast, as on the tab.
//   4. A folded box's sheet (opened from its ›) does the same: its things open their sheets though the box draws none.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openTab } from '../testing/playerTabs.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
type User = ReturnType<typeof userEvent.setup>;

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  localStorage.removeItem('grimoire.packOpen');
  localStorage.removeItem('grimoire.packSort');
  localStorage.removeItem('grimoire.lastPlace');
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const idOf = (name: string) => `line-${name.toLowerCase().replace(/\W+/g, '-')}`;

/** Wren in coin mode, carrying a sack with a hand drum and a bundle of reeds in it, and a kettle loose. */
function fenWorld() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('wren@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { settings: { encumbrance: { mode: 'coin' } } });
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  world.tables.library_entries.push({
    id: 'entry-fen-rules',
    pack_id: 'pack-fen',
    kind: 'rulesSet',
    pack_entry_id: 'fen-rules',
    name: 'Fen rules',
    data: { id: 'fen-rules', name: 'Fen rules', encumbrance: { mode: 'coin', coin: { maxLoadCoin: 1000, tiers: [{ label: 'Light', max: 400, movement: '40 ft' }, { label: 'Laden', max: 1000, movement: '20 ft' }], overMax: 'Stuck in the mud' } } },
  });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, priority: 1 });
  const lines: { name: string; weight: number; extra?: Record<string, unknown> }[] = [
    { name: 'Sack', weight: 1, extra: { item_data: { container: { capacityCoin: 400 } } } },
    { name: 'Hand drum', weight: 20, extra: { container_line_id: idOf('Sack') } },
    { name: 'Bundle of reeds', weight: 5, extra: { container_line_id: idOf('Sack') } },
    { name: 'Copper kettle', weight: 30 },
  ];
  for (const [i, l] of lines.entries()) {
    world.tables.inventory_lines.push({
      id: idOf(l.name),
      campaign_id: campaign,
      actor_id: wren,
      location_id: null,
      library_entry_id: null,
      name: l.name,
      category: 'gear',
      weight_coin: l.weight,
      slots: null,
      stack: 1,
      qty: 1,
      container_line_id: null,
      equipped: false,
      how_got: 'found',
      cost: '',
      notes: '',
      item_data: {},
      source_pack_id: null,
      source_entry_id: null,
      charges_left: null,
      charges_hidden: false,
      charges_used: 0,
      spent_shown: false,
      last_roll: null,
      pinned: false,
      at_hand_hidden: false,
      approval: 'approved',
      per_units: 1,
      version: 1,
      created_at: `2026-10-23T10:00:0${i}Z`,
      ...l.extra,
    });
  }
  world.signInAs(sam);
}

async function openSackSheet(): Promise<{ user: User; sheet: HTMLElement }> {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Pack');
  expect(await screen.findByRole('heading', { name: 'Wren’s pack' })).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Open Sack' }));
  return { user, sheet: await screen.findByRole('dialog', { name: 'Sack' }) };
}

describe("a container's things as the tab's rows on its sheet (LR-7b, 85-B2)", () => {
  it('draws each thing as the tab row: the pin star, the name, the weight and the ›', async () => {
    fenWorld();
    const { sheet } = await openSackSheet();
    const inIt = within(sheet).getByRole('group', { name: 'In it, 2 things' });
    expect(within(inIt).getByRole('button', { name: 'Pin Hand drum' }).getAttribute('aria-pressed')).toBe('false');
    expect(within(inIt).getByRole('button', { name: 'Pin Bundle of reeds' })).toBeTruthy();
    const drum = within(inIt).getByRole('button', { name: /^Hand drum/ });
    // Its weight as the tab's own row in the box says it.
    const box = screen.getAllByRole('region', { name: 'Sack' }).find((r) => r.tagName === 'SECTION')!;
    const boxRow = within(box).getByRole('button', { name: /^Hand drum/ });
    expect(drum.querySelector('.pack__weight')?.textContent).toBe(boxRow.querySelector('.pack__weight')?.textContent);
    expect(drum.querySelector('.pack__weight')?.textContent).toMatch(/^20\b/);
    expect(drum.querySelector('.pack__chevron')).not.toBeNull();
    // The rows are the tab's own (ItemRow), not the plain list rows the sheet drew before.
    expect(inIt.querySelectorAll('.pack__item')).toHaveLength(2);
    expect(inIt.querySelectorAll('.list-row')).toHaveLength(0);
  });

  it("opens a thing's sheet on a tap, and closing it comes back to the container's sheet", async () => {
    fenWorld();
    const { user, sheet } = await openSackSheet();
    await user.click(within(within(sheet).getByRole('group', { name: 'In it, 2 things' })).getByRole('button', { name: /^Hand drum/ }));
    const drum = await screen.findByRole('dialog', { name: 'Hand drum' });
    // One sheet for the drum, not a second one from the box's own row.
    expect(screen.getAllByRole('dialog', { name: 'Hand drum' })).toHaveLength(1);
    await user.click(within(drum).getByRole('button', { name: /Close/ }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Hand drum' })).toBeNull());
    expect(screen.getByRole('dialog', { name: 'Sack' })).toBeTruthy();
    // Closing the container's sheet then closes it: nothing is left open.
    await user.click(within(screen.getByRole('dialog', { name: 'Sack' })).getByRole('button', { name: /Close/ }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  // Purpose (page 92 part 2, 92-6): the row's star is an on/off control: a tap pins at once with no toast, and a second
  // tap unpins.
  it("pins a thing from the sheet's row at once with no toast, and a second tap unpins", async () => {
    fenWorld();
    const { user, sheet } = await openSackSheet();
    await user.click(within(sheet).getByRole('button', { name: 'Pin Hand drum' }));
    await waitFor(() => expect(world.tables.inventory_lines.find((l) => l.name === 'Hand drum')!.pinned).toBe(true));
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    await user.click(await within(sheet).findByRole('button', { name: 'Unpin Hand drum' }));
    await waitFor(() => expect(world.tables.inventory_lines.find((l) => l.name === 'Hand drum')!.pinned).toBe(false));
  });

  it("opens a thing's sheet from a folded box's sheet, and comes back to it", async () => {
    fenWorld();
    localStorage.setItem('grimoire.packOpen', JSON.stringify({ [`box:${idOf('Sack')}`]: false }));
    const { user, sheet } = await openSackSheet();
    await user.click(within(sheet).getByRole('button', { name: /^Bundle of reeds/ }));
    const reeds = await screen.findByRole('dialog', { name: 'Bundle of reeds' });
    await user.click(within(reeds).getByRole('button', { name: /Close/ }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Bundle of reeds' })).toBeNull());
    expect(screen.getByRole('dialog', { name: 'Sack' })).toBeTruthy();
  });
});
